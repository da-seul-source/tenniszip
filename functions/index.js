/* tenniszip 서버 (Firebase Functions). 올리는 법은 functions/README.md */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { makeGcal, GcalError } = require("./gcal.js");

/* 프로젝트마다 다른 값. 운영 서버는 구글 심사가 끝난 뒤에 올린다 */
const SITES = {
  "tenniszip-dev": {
    origin: "https://dev.tenniszip.com",
    clientId: "282377372652-2mmscqkerln6jhn2la8r7p5h3ip00lao.apps.googleusercontent.com"
  },
  "tennis-cal-96495": {
    origin: "https://tenniszip.com",
    clientId: "820729296126-o71vc6bg42df6hfel70jsn17kjmiu8m1.apps.googleusercontent.com"
  }
};
const SITE = SITES[process.env.GCLOUD_PROJECT] || null;
const GCAL_CLIENT_SECRET = defineSecret("GCAL_CLIENT_SECRET");

initializeApp();
// 요금이 튀지 않게 동시에 뜨는 서버 수를 묶어 둔다
setGlobalOptions({ region: "asia-northeast3", maxInstances: 3, memory: "256MiB", timeoutSeconds: 30 });

const doc = uid => getFirestore().doc("gcalTokens/" + uid);
const tokens = {
  get: async uid => { const s = await doc(uid).get(); return s.exists ? s.data() : null; },
  set: (uid, d) => doc(uid).set(d),
  /* only: 이 열쇠일 때만 지운다 */
  del: (uid, only) => getFirestore().runTransaction(async tx => {
    const s = await tx.get(doc(uid));
    if (s.exists && (!only || s.data().refresh === only)) tx.delete(doc(uid));
  })
};

function call(name) {
  return onCall({ secrets: [GCAL_CLIENT_SECRET], cors: SITE ? [SITE.origin] : false }, async req => {
    if (!req.auth) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
    if (!SITE) throw new HttpsError("internal", "이 프로젝트에는 아직 설정이 없어요.");
    const ids = (req.auth.token.firebase && req.auth.token.firebase.identities) || {};
    const g = makeGcal({
      clientId: SITE.clientId, clientSecret: GCAL_CLIENT_SECRET.value().trim(), redirectUri: SITE.origin + "/cal/gcal.html",
      tokens, fetch, now: Date.now
    });
    try {
      return await g[name]({ uid: req.auth.uid, googleSub: (ids["google.com"] || [])[0], code: req.data && req.data.code });
    } catch (e) {
      if (e instanceof GcalError) throw new HttpsError(e.code, e.message);
      throw e;
    }
  });
}
exports.gcalConnect = call("connect");
exports.gcalToken = call("token");
exports.gcalDisconnect = call("disconnect");
