/* functions/gcal.js: 가짜 구글·가짜 보관함으로 열쇠 다루기를 확인한다 */
const test = require("node:test"), assert = require("node:assert");
const { makeGcal, SCOPES } = require("../../functions/gcal.js");
const idt = sub => "h." + Buffer.from(JSON.stringify({ sub })).toString("base64url") + ".s";
const full = { access_token: "A1", expires_in: 3599, refresh_token: "R1", id_token: idt("g1"), scope: "openid " + SCOPES.join(" ") };
function setup(reply, saved) {
  const box = new Map(saved ? [["u1", { refresh: saved }]] : []), sent = [];
  const g = makeGcal({
    clientId: "cid", clientSecret: "sec", redirectUri: "https://x/cal/gcal.html", now: () => 1,
    tokens: { get: async u => box.get(u) || null, set: async (u, d) => { box.set(u, d); }, del: async (u, only) => { if (!only || (box.get(u) || {}).refresh === only) box.delete(u); } },
    fetch: async (url, o) => {
      sent.push([url, Object.fromEntries(new URLSearchParams(o.body))]);
      const [status, body] = typeof reply === "function" ? reply(box) : reply;
      if (!status) throw new Error("net");
      return new Response(JSON.stringify(body), { status });
    }
  });
  return { g, box, sent };
}
const code = c => e => e.code === c;
const C = { uid: "u1", googleSub: "g1", code: "c" };

test("연결: 열쇠를 보관하고 브라우저에는 1시간짜리만", async () => {
  const { g, box, sent } = setup([200, full]);
  assert.deepEqual(await g.connect(C), { token: "A1", sec: 3599 });
  assert.equal(box.get("u1").refresh, "R1");
  assert.equal(sent[0][1].redirect_uri, "https://x/cal/gcal.html");
  assert.equal(sent[0][1].grant_type, "authorization_code");
});
test("연결: 다른 구글 계정이면 거절, 보관 안 함", async () => {
  const { g, box } = setup([200, full]);
  await assert.rejects(g.connect({ ...C, googleSub: "g2" }), code("permission-denied"));
  await assert.rejects(g.connect({ ...C, googleSub: undefined }), code("permission-denied"));
  assert.equal(box.size, 0);
});
test("연결: 권한을 하나만 체크하면 거절", async () => {
  const { g, box } = setup([200, { ...full, scope: SCOPES[0] }]);
  await assert.rejects(g.connect(C), code("permission-denied"));
  assert.equal(box.size, 0);
});
test("연결: 코드가 없거나 이상하면 구글에 안 보냄", async () => {
  const { g, sent } = setup([200, full]);
  for (const c of [undefined, "", { a: 1 }, "x".repeat(3000)]) await assert.rejects(g.connect({ ...C, code: c }), code("invalid-argument"));
  assert.equal(sent.length, 0);
});
test("새로 받기", async () => {
  const { g, sent } = setup([200, { access_token: "A2", expires_in: 3599 }], "R1");
  assert.equal((await g.token({ uid: "u1" })).token, "A2");
  assert.equal(sent[0][1].refresh_token, "R1");
});
test("새로 받기: 연결한 적 없으면 다시 연결", async () => {
  const { g, sent } = setup([200, {}]);
  await assert.rejects(g.token({ uid: "u1" }), code("failed-precondition"));
  assert.equal(sent.length, 0);
});
test("새로 받기: 구글에서 끊었으면 열쇠를 지우고 다시 연결", async () => {
  const { g, box } = setup([400, { error: "invalid_grant" }], "R1");
  await assert.rejects(g.token({ uid: "u1" }), code("failed-precondition"));
  assert.equal(box.size, 0);
});
test("새로 받기: 그사이 다시 연결한 새 열쇠는 안 지움", async () => {
  const { g, box } = setup(b => { b.set("u1", { refresh: "R2" }); return [400, { error: "invalid_grant" }]; }, "R1");
  await assert.rejects(g.token({ uid: "u1" }), code("failed-precondition"));
  assert.equal(box.get("u1").refresh, "R2");
});
test("새로 받기: 구글이 잠깐 아프거나 설정이 틀려도 열쇠는 그대로", async () => {
  for (const [r, c] of [[[503, {}], "unavailable"], [[429, {}], "unavailable"], [[0], "unavailable"], [[401, { error: "invalid_client" }], "internal"]]) {
    const { g, box } = setup(r, "R1");
    await assert.rejects(g.token({ uid: "u1" }), code(c));
    assert.equal(box.get("u1").refresh, "R1");
  }
});
test("끊기: 우리 쪽도 구글 쪽도. 구글이 실패해도 우리 쪽은 지움", async () => {
  for (const r of [[200, {}], [0]]) {
    const { g, box, sent } = setup(r, "R1");
    assert.deepEqual(await g.disconnect({ uid: "u1" }), { ok: true });
    assert.equal(box.size, 0);
    assert.equal(sent[0][0], "https://oauth2.googleapis.com/revoke");
  }
  assert.deepEqual(await setup([200, {}]).g.disconnect({ uid: "u1" }), { ok: true });
});
