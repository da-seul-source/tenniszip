/* 구글 캘린더 연결 유지: 실제 일 처리 (Firebase 에 안 묶여 있어서 tests/functions 에서 바로 확인한다)
   오래 쓰는 열쇠(refresh token)는 gcalTokens/{uid} 에만 둔다. firestore.rules 가 이 문서를 아무에게도 열지 않아서
   서버만 읽고 쓴다. 브라우저에는 1시간짜리 열쇠만 준다. 열쇠는 로그에 절대 남기지 않는다. */
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const SCOPES = ["https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.calendarlist.readonly"];

/* code: 앱(errors 상태 이름), message: 화면에 보일 말 */
class GcalError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const again = () => new GcalError("unavailable", "구글이 잠깐 응답하지 않아요. 조금 뒤에 다시 해 주세요.");
const reconnect = () => new GcalError("failed-precondition", "구글 캘린더를 다시 연결해 주세요.");

/* 구글에서 바로 받은 id_token 이라 서명은 다시 확인하지 않고 내용만 읽는다 */
function idTokenSub(t) {
  try { return JSON.parse(Buffer.from(String(t).split(".")[1], "base64url").toString("utf8")).sub || ""; } catch (e) { return ""; }
}

/* deps: { clientId, clientSecret, redirectUri, tokens: { get, set, del }, fetch, now } */
function makeGcal(deps) {
  async function google(params) {
    let r;
    try {
      r = await deps.fetch(TOKEN_URL, {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(Object.assign({ client_id: deps.clientId, client_secret: deps.clientSecret }, params)).toString()
      });
    } catch (e) { throw again(); }
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    if (j.error === "invalid_grant") { const e = reconnect(); e.revoked = true; throw e; }
    if (r.status >= 500 || r.status === 429) throw again();
    console.error("gcal: google token error", r.status, j.error);   // invalid_client 등 설정 문제
    throw new GcalError("internal", "구글 연결 설정에 문제가 있어요.");
  }
  async function revoke(token) {
    try {
      await deps.fetch(REVOKE_URL, {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }).toString()
      });
    } catch (e) {}   // 구글 쪽 해제는 못 해도 우리 쪽 열쇠는 지운다
  }
  return {
    /* 구글 동의 화면에서 받은 1회용 코드 → 열쇠로 바꿔 보관 */
    async connect({ uid, googleSub, code }) {
      if (typeof code !== "string" || !code || code.length > 2048) throw new GcalError("invalid-argument", "연결 정보가 없어요.");
      const j = await google({ grant_type: "authorization_code", code, redirect_uri: deps.redirectUri });
      if (!googleSub || idTokenSub(j.id_token) !== googleSub) {
        throw new GcalError("permission-denied", "로그인한 계정과 다른 구글 계정을 골랐어요. 같은 계정을 골라 주세요.");
      }
      const got = String(j.scope || "").split(" ");
      if (!SCOPES.every(s => got.includes(s))) throw new GcalError("permission-denied", "캘린더 권한 두 개를 모두 체크해 주세요.");
      if (!j.refresh_token) throw reconnect();
      await deps.tokens.set(uid, { refresh: j.refresh_token, at: deps.now() });
      return { token: j.access_token, sec: j.expires_in };
    },
    /* 새 1시간짜리 열쇠 */
    async token({ uid }) {
      const d = await deps.tokens.get(uid);
      if (!d || !d.refresh) throw reconnect();
      try {
        const j = await google({ grant_type: "refresh_token", refresh_token: d.refresh });
        return { token: j.access_token, sec: j.expires_in };
      } catch (e) {
        if (e.revoked) await deps.tokens.del(uid, d.refresh);   // 그사이 다시 연결했으면 새 열쇠는 그대로 둔다
        throw e;
      }
    },
    /* 연결 끊기·탈퇴: 보관한 열쇠를 지우고 구글에서도 해제 */
    async disconnect({ uid }) {
      const d = await deps.tokens.get(uid);
      if (!d) return { ok: true };
      await deps.tokens.del(uid);
      if (d.refresh) await revoke(d.refresh);
      return { ok: true };
    }
  };
}
module.exports = { makeGcal, GcalError, SCOPES };
