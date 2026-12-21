// 대진표 보안 규칙 테스트 (예전 tennis-bracket 저장소에서 옮겨 옴). 초대 코드는 bracketInvites
// 규칙 테스트: npm test (Firestore 에뮬레이터가 필요해요. Java 11 이상)
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  collection, writeBatch, serverTimestamp, Timestamp, terminate,
} from 'firebase/firestore';
import * as dbx from './db.js';

const PROJECT = 'demo-tennis-bracket';
const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');

let env;
const apps = [];

// 사용자마다 따로 SDK 인스턴스를 만든다. provider: 'google.com' | 'anonymous' | null(비로그인)
function client(uid, provider = 'google.com') {
  const app = initializeApp({ projectId: PROJECT }, `${uid || 'nobody'}-${provider}-${apps.length}`);
  apps.push(app);
  const db = getFirestore(app);
  const opts = uid
    ? { mockUserToken: { sub: uid, user_id: uid, firebase: { sign_in_provider: provider } } }
    : {};
  connectFirestoreEmulator(db, HOST, Number(PORT), opts);
  return db;
}

const who = (uid) => ({ uid, displayName: uid });

const PLAYERS = [
  { id: 'p1', name: '다슬', gender: 'F', ntrp: 3.0 },
  { id: 'p2', name: '효기', gender: 'M', ntrp: 3.5 },
  { id: 'p3', name: '명규', gender: 'M', ntrp: 2.5 },
  { id: 'p4', name: '히딘', gender: 'F', ntrp: 2.0 },
];
const MATCHES = [
  { id: 'm1', round: 1, court: 1, courtName: '1', type: 'XD', t0: 1155, t1: 1180, sideA: ['p1', 'p2'], sideB: ['p3', 'p4'] },
  { id: 'm2', round: 2, court: 1, courtName: '1', type: 'XD', t0: 1180, t1: 1205, sideA: ['p1', 'p3'], sideB: ['p2', 'p4'] },
];

// 주최자 host, 공동 운영자 co, 참가자 pl/pl2, 관전자 vw, 외부인 out
let D; // { host, co, pl, pl2, vw, out, anon, nobody }
let B; // bracketId
let C; // codes

async function setup() {
  D = {
    host: client('host'), co: client('co'), pl: client('pl'), pl2: client('pl2'),
    vw: client('vw'), out: client('out'), anon: client('anon1', 'anonymous'), nobody: client(null),
  };
  const r = await dbx.createBracket(D.host, who('host'), {
    title: '목요 정모', date: '2026-12-03', start: '19:00', end: '22:00',
    settings: { sport: 'double', courts: 1, games: 2 }, players: PLAYERS, matches: MATCHES,
  });
  B = r.bracketId; C = r.codes;
  await dbx.joinWithCode(D.co, who('co'), C.player);
  await dbx.setRole(D.host, B, 'co', 'co');
  await dbx.joinWithCode(D.pl, who('pl'), C.player);
  await dbx.joinWithCode(D.pl2, who('pl2'), C.player);
  await dbx.joinWithCode(D.vw, who('vw'), C.viewer);
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8'), host: HOST, port: Number(PORT) },
  });
});
after(async () => {
  for (const a of apps) { try { await terminate(getFirestore(a)); await deleteApp(a); } catch {} }
  await env.cleanup();
});
beforeEach(async () => {
  for (const a of apps.splice(0)) { try { await terminate(getFirestore(a)); await deleteApp(a); } catch {} }
  await env.clearFirestore();
  await setup();
});

const m1 = (db) => doc(db, `brackets/${B}/matches/m1`);
const score = (db, uid, v, a, b) => dbx.saveScore(db, uid, B, 'm1', v, a, b);

describe('대진 만들기 · 읽기', () => {
  test('로그인한 사람은 대진을 만들고 주최자가 된다', async () => {
    const s = await getDoc(doc(D.host, `brackets/${B}/members/host`));
    assert.equal(s.data().role, 'host');
  });
  test('다른 사람을 주인으로 적어 대진을 만들 수 없다', async () => {
    const b = writeBatch(D.out);
    b.set(doc(D.out, 'brackets/x1'), { title: 't', date: '2026-01-01', status: 'live', ownerUid: 'host', settings: {}, deletedAt: null });
    b.set(doc(D.out, 'brackets/x1/members/out'), { uid: 'out', role: 'host', displayName: 'o', joinedAt: serverTimestamp(), coAt: null, playerId: null, viaCode: null });
    await assertFails(b.commit());
  });
  test('익명 로그인은 대진을 만들 수 없다', async () => {
    await assertFails(dbx.createBracket(D.anon, who('anon1'), { title: 't', date: '2026-01-01', settings: {} }));
  });
  test('멤버는 네 역할 모두 대진·경기·선수를 읽는다', async () => {
    for (const k of ['host', 'co', 'pl', 'vw']) {
      await assertSucceeds(getDoc(doc(D[k], `brackets/${B}`)));
      await assertSucceeds(getDocs(collection(D[k], `brackets/${B}/matches`)));
      await assertSucceeds(getDocs(collection(D[k], `brackets/${B}/players`)));
      await assertSucceeds(getDocs(collection(D[k], `brackets/${B}/members`)));
    }
  });
  test('비멤버·비로그인은 아무것도 못 읽는다', async () => {
    for (const k of ['out', 'nobody', 'anon']) {
      await assertFails(getDoc(doc(D[k], `brackets/${B}`)));
      await assertFails(getDocs(collection(D[k], `brackets/${B}/matches`)));
    }
  });
  test('캘린더 일정 연결(src): 본인 멤버 문서에만, 64자 이하로 넣고 뺀다', async () => {
    for (const k of ['host', 'pl', 'vw']) await assertSucceeds(updateDoc(doc(D[k], `brackets/${B}/members/${k}`), { src: 'tc:Abc_12-3' }));
    await assertSucceeds(updateDoc(doc(D.pl, `brackets/${B}/members/pl`), { src: null }));
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}/members/pl2`), { src: 'tc:x' }));
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}/members/pl`), { src: 'x'.repeat(65) }));
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}/members/pl`), { src: 'tc:x', role: 'co' }));
  });
  test('대진 목록 전체 조회는 막혀 있다', async () => {
    await assertFails(getDocs(collection(D.host, 'brackets')));
  });
  test('내 대진 목록: 내 멤버십만 collectionGroup 으로 읽는다', async () => {
    const mine = await dbx.listMyMemberships(D.pl, 'pl');
    assert.deepEqual(mine.map((m) => [m.bracketId, m.role]), [[B, 'player']]);
  });
});

describe('초대 · 참여', () => {
  test('초대 코드를 열면 대진 이름·날짜·역할이 보인다', async () => {
    const inv = await dbx.lookupInvite(D.out, C.viewer);
    assert.equal(inv.title, '목요 정모');
    assert.equal(inv.role, 'viewer');
  });
  test('초대 목록 전체 조회는 막혀 있다', async () => {
    await assertFails(getDocs(collection(D.out, 'bracketInvites')));
  });
  test('참가자 링크로 들어오면 참가자, 관전자 링크면 관전자', async () => {
    assert.equal((await getDoc(doc(D.pl, `brackets/${B}/members/pl`))).data().role, 'player');
    assert.equal((await getDoc(doc(D.vw, `brackets/${B}/members/vw`))).data().role, 'viewer');
  });
  test('이미 멤버가 다른 링크를 열어도 역할은 그대로다', async () => {
    const r = await dbx.joinWithCode(D.pl, who('pl'), C.viewer);
    assert.equal(r.already, true);
    assert.equal((await getDoc(doc(D.pl, `brackets/${B}/members/pl`))).data().role, 'player');
  });
  test('코드 없이, 틀린 코드로, 또는 다른 역할로 바꿔서 참여할 수 없다', async () => {
    const base = { uid: 'out', displayName: 'o', joinedAt: serverTimestamp(), coAt: null, playerId: null };
    const ref = doc(D.out, `brackets/${B}/members/out`);
    await assertFails(setDoc(ref, { ...base, role: 'player', viaCode: 'WRONGWRONGWRONGWRONG' }));
    await assertFails(setDoc(ref, { ...base, role: 'player', viaCode: C.viewer })); // 관전자 코드로 참가자
    await assertFails(setDoc(ref, { ...base, role: 'co', viaCode: C.player }));     // 링크로 공동 운영자
    await assertFails(setDoc(ref, { ...base, role: 'host', viaCode: C.player }));
  });
  test('익명 로그인(게스트)은 초대 코드로 참여할 수 없다', async () => {
    await assertFails(dbx.joinWithCode(D.anon, who('anon1'), C.player));
  });
  test('재발급하면 이전 코드는 바로 못 쓰고, 이미 들어온 멤버는 그대로다', async () => {
    const fresh = await dbx.regenerateCode(D.co, B, 'player');
    assert.equal(await dbx.lookupInvite(D.out, C.player), null);
    // 조회 문서가 없어도 옛 코드로 직접 멤버 문서를 쓰면 규칙이 막는다
    await assertFails(setDoc(doc(D.out, `brackets/${B}/members/out`), {
      uid: 'out', role: 'player', displayName: 'o', joinedAt: serverTimestamp(), coAt: null, playerId: null, viaCode: C.player,
    }));
    await assertSucceeds(getDoc(doc(D.pl, `brackets/${B}`)));
    await assertSucceeds(dbx.joinWithCode(D.out, who('out'), fresh));
  });
  test('초대 중지하면 참여할 수 없다', async () => {
    await dbx.setInviteActive(D.host, B, 'player', false);
    await assertFails(dbx.joinWithCode(D.out, who('out'), C.player));
  });
  test('만료일이 지난 링크로는 참여할 수 없다', async () => {
    await dbx.setInviteActive(D.host, B, 'player', true, Timestamp.fromMillis(Date.now() - 60_000));
    await assertFails(dbx.joinWithCode(D.out, who('out'), C.player));
  });
  test('멤버는 관전자까지 누구나 링크 코드를 읽어 공유할 수 있다. 외부인은 못 읽는다', async () => {
    for (const k of ['host', 'co', 'pl', 'vw']) await assertSucceeds(getDoc(doc(D[k], `brackets/${B}/private/links`)));
    await assertFails(getDoc(doc(D.out, `brackets/${B}/private/links`)));
  });
  test('운영자 초대 링크: 운영진만 만들고 읽는다. 그 링크로 들어오면 운영자', async () => {
    await assertFails(dbx.makeCoInvite(D.pl, B));
    const code = await dbx.makeCoInvite(D.host, B);
    for (const k of ['host', 'co']) await assertSucceeds(getDoc(doc(D[k], `brackets/${B}/private/staffLinks`)));
    for (const k of ['pl', 'vw', 'out']) await assertFails(getDoc(doc(D[k], `brackets/${B}/private/staffLinks`)));
    await assertSucceeds(dbx.joinWithCode(D.out, who('out'), code));
    const m = (await getDoc(doc(D.out, `brackets/${B}/members/out`))).data();
    assert.equal(m.role, 'co'); assert.ok(m.coAt);
  });
  test('운영자 링크도 재발급하면 이전 코드는 못 쓴다. 운영자 코드로 주최자는 못 된다', async () => {
    const old = await dbx.makeCoInvite(D.co, B);
    await dbx.makeCoInvite(D.host, B);
    await assertFails(setDoc(doc(D.out, `brackets/${B}/members/out`), {
      uid: 'out', role: 'co', displayName: 'o', joinedAt: serverTimestamp(), coAt: serverTimestamp(), playerId: null, viaCode: old,
    }));
    const fresh = (await getDoc(doc(D.host, `brackets/${B}/private/staffLinks`))).data().co.code;
    await assertFails(setDoc(doc(D.out, `brackets/${B}/members/out`), {
      uid: 'out', role: 'host', displayName: 'o', joinedAt: serverTimestamp(), coAt: null, playerId: null, viaCode: fresh,
    }));
  });
  test('재발급·중지·공개 보기는 운영진만', async () => {
    await assertFails(dbx.regenerateCode(D.pl, B, 'player'));
    await assertFails(dbx.setInviteActive(D.pl, B, 'viewer', false));
    await assertFails(dbx.setPublicView(D.pl, B, true));
    await assertSucceeds(dbx.setPublicView(D.co, B, true));
  });
});

describe('오래된 대진 정리', () => {
  test('주최자는 지운 대진도 하위 문서를 읽고 모두 지울 수 있다. 다른 사람은 못 한다', async () => {
    await score(D.pl, 'pl', 0, 6, 3);
    await assertFails(deleteDoc(doc(D.co, `brackets/${B}`)));
    await assertSucceeds(updateDoc(doc(D.host, `brackets/${B}`), { deletedAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'host' }));
    await assertSucceeds(getDoc(doc(D.host, `brackets/${B}/private/links`)));
    await assertSucceeds(getDocs(collection(D.host, `brackets/${B}/matches/m1/history`)));
    await assertFails(getDocs(collection(D.pl, `brackets/${B}/matches/m1/history`)));
    for (const h of (await getDocs(collection(D.host, `brackets/${B}/matches/m1/history`))).docs) await assertSucceeds(deleteDoc(h.ref));
    for (const m of (await getDocs(collection(D.host, `brackets/${B}/matches`))).docs) await assertSucceeds(deleteDoc(m.ref));
    for (const p of (await getDocs(collection(D.host, `brackets/${B}/players`))).docs) await assertSucceeds(deleteDoc(p.ref));
    await assertSucceeds(deleteDoc(doc(D.host, `brackets/${B}/private/links`)));
    for (const k of ['co', 'pl', 'pl2', 'vw']) await assertSucceeds(deleteDoc(doc(D.host, `brackets/${B}/members/${k}`)));
    await assertSucceeds(deleteDoc(doc(D.host, `brackets/${B}`)));
    await assertSucceeds(deleteDoc(doc(D.host, `brackets/${B}/members/host`)));
  });
});

describe('점수', () => {
  test('참가자는 모든 경기 점수를 넣고, 마지막 수정자·시각·기록이 남는다', async () => {
    const v = await score(D.pl, 'pl', 0, 6, 4);
    assert.equal(v, 1);
    const m = (await getDoc(m1(D.host))).data();
    assert.equal(m.updatedBy, 'pl');
    assert.ok(m.updatedAt);
    const h = (await getDoc(doc(D.host, `brackets/${B}/matches/m1/history/1`))).data();
    assert.deepEqual([h.scoreA, h.scoreB, h.prevA, h.by], [6, 4, null, 'pl']);
  });
  test('관전자·외부인은 점수를 넣을 수 없다', async () => {
    await assertFails(score(D.vw, 'vw', 0, 6, 4));
    await assertFails(score(D.out, 'out', 0, 6, 4));
  });
  test('같은 버전을 보고 두 사람이 저장하면 나중 사람은 거절된다', async () => {
    await score(D.pl, 'pl', 0, 6, 4);
    await assert.rejects(score(D.pl2, 'pl2', 0, 4, 6), dbx.ConflictError);
    // 앱을 거치지 않고 직접 써도 막힌다
    const b = writeBatch(D.pl2);
    b.update(m1(D.pl2), { scoreA: 4, scoreB: 6, version: 1, updatedBy: 'pl2', updatedAt: serverTimestamp() });
    b.set(doc(D.pl2, `brackets/${B}/matches/m1/history/1`), { scoreA: 4, scoreB: 6, prevA: null, prevB: null, by: 'pl2', at: serverTimestamp() });
    await assertFails(b.commit());
  });
  test('수정 기록 없이, 버전을 안 올리고, 남의 이름으로는 저장할 수 없다', async () => {
    await assertFails(updateDoc(m1(D.pl), { scoreA: 6, scoreB: 4, version: 1, updatedBy: 'pl', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(m1(D.pl), { scoreA: 6, scoreB: 4, updatedBy: 'pl', updatedAt: serverTimestamp() }));
    const b = writeBatch(D.pl);
    b.update(m1(D.pl), { scoreA: 6, scoreB: 4, version: 1, updatedBy: 'pl2', updatedAt: serverTimestamp() });
    b.set(doc(D.pl, `brackets/${B}/matches/m1/history/1`), { scoreA: 6, scoreB: 4, prevA: null, prevB: null, by: 'pl', at: serverTimestamp() });
    await assertFails(b.commit());
  });
  test('수정 기록은 고치거나 지울 수 없다 (참가자)', async () => {
    await score(D.pl, 'pl', 0, 6, 4);
    const h = doc(D.pl, `brackets/${B}/matches/m1/history/1`);
    await assertFails(updateDoc(h, { scoreA: 0 }));
    await assertFails(deleteDoc(h));
  });
  test('참가자는 점수만 바꿀 수 있고 대진 편성은 못 바꾼다', async () => {
    await assertFails(updateDoc(m1(D.pl), { sideA: ['p3', 'p4'] }));
    await assertFails(setDoc(doc(D.pl, `brackets/${B}/matches/m9`), { ...MATCHES[0], version: 0, scoreA: null, scoreB: null }));
    await assertFails(deleteDoc(m1(D.pl)));
  });
  test('점수 지우기: 참가자는 마지막으로 입력한 사람이 본인일 때만', async () => {
    await score(D.pl, 'pl', 0, 6, 4);
    await assertFails(score(D.pl2, 'pl2', 1, null, null));
    await assertSucceeds(score(D.pl, 'pl', 1, null, null));
  });
  test('운영진은 누가 넣은 점수든 지울 수 있다', async () => {
    await score(D.pl, 'pl', 0, 6, 4);
    await assertSucceeds(score(D.co, 'co', 1, null, null));
  });
  test('종료된 대진은 운영진만 점수를 고친다', async () => {
    await updateDoc(doc(D.host, `brackets/${B}`), { status: 'done' });
    await assertFails(score(D.pl, 'pl', 0, 6, 4));
    await assertSucceeds(score(D.co, 'co', 0, 6, 4));
  });
  test('점수 범위 밖 값은 거절된다', async () => {
    await assertFails(score(D.pl, 'pl', 0, -1, 4));
    await assertFails(score(D.pl, 'pl', 0, 100, 4));
  });
});

describe('대진 설정 · 선수 · 일정', () => {
  test('운영진은 설정을 바꾸고, 참가자·관전자는 못 바꾼다', async () => {
    await assertSucceeds(updateDoc(doc(D.co, `brackets/${B}`), { title: '금요 정모' }));
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}`), { title: 'x' }));
    await assertFails(updateDoc(doc(D.vw, `brackets/${B}`), { title: 'x' }));
  });
  test('다시 섞기: 운영진은 경기를 지우고 새로 만든다', async () => {
    await assertSucceeds(deleteDoc(m1(D.co)));
    await assertSucceeds(setDoc(doc(D.co, `brackets/${B}/matches/m3`), { ...MATCHES[0], scoreA: null, scoreB: null, version: 0 }));
  });
  test('선수 명단: 운영진만 추가·수정·삭제', async () => {
    await assertSucceeds(setDoc(doc(D.co, `brackets/${B}/players/p5`), { name: '지훈', gender: 'M', linkedUid: null }));
    await assertFails(setDoc(doc(D.pl, `brackets/${B}/players/p6`), { name: '수아', gender: 'F', linkedUid: null }));
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}/players/p1`), { name: '바꿈' }));
  });
  test('"이게 나예요": 참가자는 빈 선수에 본인만 연결한다', async () => {
    await assertSucceeds(dbx.linkMyPlayer(D.pl, 'pl', B, 'p2'));
    await assertFails(dbx.linkMyPlayer(D.pl2, 'pl2', B, 'p2')); // 이미 연결된 선수
    await assertSucceeds(dbx.linkMyPlayer(D.pl, 'pl', B, 'p3')); // 다른 선수로 바꾸면 이전 연결은 풀린다
    assert.equal((await getDoc(doc(D.pl, `brackets/${B}/players/p2`))).data().linkedUid, null);
  });
  test('관전자는 선수와 계정을 연결할 수 없다', async () => {
    await assertFails(dbx.linkMyPlayer(D.vw, 'vw', B, 'p1'));
  });
  test('다른 사람 계정으로 연결할 수 없다', async () => {
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}/players/p1`), { linkedUid: 'pl2' }));
  });
  test('운영진은 잘못된 연결을 해제할 수 있다', async () => {
    await dbx.linkMyPlayer(D.pl, 'pl', B, 'p2');
    await assertSucceeds(updateDoc(doc(D.co, `brackets/${B}/players/p2`), { linkedUid: null }));
    await assertSucceeds(updateDoc(doc(D.co, `brackets/${B}/members/pl`), { playerId: null }));
  });
});

describe('멤버 관리', () => {
  test('운영진은 참가자↔관전자를 바꾸고 공동 운영자를 지정·해제한다', async () => {
    await assertSucceeds(dbx.setRole(D.co, B, 'vw', 'player'));
    await assertSucceeds(dbx.setRole(D.co, B, 'pl', 'co'));
    await assertSucceeds(dbx.setRole(D.co, B, 'pl', 'player'));
  });
  test('참가자·관전자는 역할을 바꿀 수 없다 (본인 포함)', async () => {
    await assertFails(dbx.setRole(D.pl, B, 'vw', 'player'));
    await assertFails(updateDoc(doc(D.pl, `brackets/${B}/members/pl`), { role: 'co' }));
    await assertFails(updateDoc(doc(D.vw, `brackets/${B}/members/vw`), { role: 'player' }));
  });
  test('누구도 주최자를 강등하거나 내보낼 수 없다', async () => {
    await assertFails(dbx.setRole(D.co, B, 'host', 'player'));
    await assertFails(deleteDoc(doc(D.co, `brackets/${B}/members/host`)));
  });
  test('공동 운영자는 주최자 자리를 가져갈 수 없다', async () => {
    await assertFails(dbx.transferHost(D.co, 'co', B, 'co'));
    await assertFails(updateDoc(doc(D.co, `brackets/${B}`), { ownerUid: 'co' }));
  });
  test('주최자 넘기기: 상대는 주최자, 이전 주최자는 공동 운영자', async () => {
    await assertSucceeds(dbx.transferHost(D.host, 'host', B, 'pl'));
    assert.equal((await getDoc(doc(D.pl, `brackets/${B}/members/pl`))).data().role, 'host');
    assert.equal((await getDoc(doc(D.pl, `brackets/${B}/members/host`))).data().role, 'co');
    assert.equal((await getDoc(doc(D.pl, `brackets/${B}`))).data().ownerUid, 'pl');
  });
  test('탈퇴: 주최자 말고는 누구나, 주최자는 못 한다', async () => {
    for (const k of ['co', 'pl', 'vw']) await assertSucceeds(deleteDoc(doc(D[k], `brackets/${B}/members/${k}`)));
    await assertFails(deleteDoc(doc(D.host, `brackets/${B}/members/host`)));
  });
  test('탈퇴해도 입력한 점수는 남는다', async () => {
    await score(D.pl, 'pl', 0, 6, 4);
    await deleteDoc(doc(D.pl, `brackets/${B}/members/pl`));
    assert.equal((await getDoc(m1(D.host))).data().scoreA, 6);
    await assertFails(getDoc(doc(D.pl, `brackets/${B}`)));
  });
  test('내보내기: 운영진은 참가자·관전자·다른 공동 운영자를 내보낸다. 참가자는 못 한다', async () => {
    await assertFails(deleteDoc(doc(D.pl, `brackets/${B}/members/vw`)));
    await assertSucceeds(deleteDoc(doc(D.co, `brackets/${B}/members/vw`)));
    await assertSucceeds(deleteDoc(doc(D.host, `brackets/${B}/members/co`)));
  });
  test('자동 승계: 주최자 멤버 문서가 없어지면 공동 운영자가 이어받는다', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`brackets/${B}/members/host`).delete();
    });
    const b = writeBatch(D.co);
    b.update(doc(D.co, `brackets/${B}/members/co`), { role: 'host' });
    b.update(doc(D.co, `brackets/${B}`), { ownerUid: 'co', updatedAt: serverTimestamp(), updatedBy: 'co' });
    await assertSucceeds(b.commit());
  });
  test('주최자가 있는데 자동 승계를 흉내 낼 수 없다', async () => {
    const b = writeBatch(D.co);
    b.update(doc(D.co, `brackets/${B}/members/co`), { role: 'host' });
    b.update(doc(D.co, `brackets/${B}`), { ownerUid: 'co', updatedAt: serverTimestamp(), updatedBy: 'co' });
    await assertFails(b.commit());
  });
});

describe('공개 보기 링크', () => {
  const guestRead = (db) => getDoc(doc(db, `brackets/${B}`));
  test('기본은 꺼짐: 게스트는 통행증을 못 만들고 못 읽는다', async () => {
    await assertFails(dbx.openPublicView(D.anon, 'anon1', B, C.public));
    await assertFails(guestRead(D.anon));
  });
  test('켜면 로그인 없이(익명) 일정·결과·선수를 읽는다. 멤버 목록·링크 코드는 못 본다', async () => {
    await dbx.setPublicView(D.host, B, true);
    await assertSucceeds(dbx.openPublicView(D.anon, 'anon1', B, C.public));
    await assertSucceeds(guestRead(D.anon));
    await assertSucceeds(getDocs(collection(D.anon, `brackets/${B}/matches`)));
    await assertSucceeds(getDocs(collection(D.anon, `brackets/${B}/players`)));
    await assertFails(getDocs(collection(D.anon, `brackets/${B}/members`)));
    await assertFails(getDoc(doc(D.anon, `brackets/${B}/private/links`)));
  });
  test('게스트는 점수를 넣을 수 없다', async () => {
    await dbx.setPublicView(D.host, B, true);
    await dbx.openPublicView(D.anon, 'anon1', B, C.public);
    await assertFails(score(D.anon, 'anon1', 0, 6, 4));
  });
  test('틀린 공개 코드로는 통행증을 못 만든다', async () => {
    await dbx.setPublicView(D.host, B, true);
    await assertFails(dbx.openPublicView(D.anon, 'anon1', B, C.player));
  });
  test('끄면 즉시 막히고, 재발급하면 이전 링크도 즉시 막힌다', async () => {
    await dbx.setPublicView(D.host, B, true);
    await dbx.openPublicView(D.anon, 'anon1', B, C.public);
    await dbx.setPublicView(D.host, B, false);
    await assertFails(guestRead(D.anon));
    await dbx.setPublicView(D.host, B, true);
    await assertSucceeds(guestRead(D.anon));
    await dbx.regenerateCode(D.co, B, 'public');
    await assertFails(guestRead(D.anon));
  });
});

describe('대진 삭제', () => {
  test('주최자만 휴지통으로 보낼 수 있다', async () => {
    await assertFails(dbx.softDeleteBracket(D.co, 'co', B));
    await assertSucceeds(dbx.softDeleteBracket(D.host, 'host', B));
  });
  test('삭제 표시된 대진은 멤버 목록에서 사라지고(읽기 불가) 주최자만 본다', async () => {
    await dbx.softDeleteBracket(D.host, 'host', B);
    await assertFails(getDoc(doc(D.pl, `brackets/${B}`)));
    await assertFails(getDoc(doc(D.co, `brackets/${B}`)));
    await assertSucceeds(getDoc(doc(D.host, `brackets/${B}`)));
    await assertFails(score(D.pl, 'pl', 0, 6, 4));
  });
  test('주최자는 휴지통의 대진을 되살릴 수 있다', async () => {
    await dbx.softDeleteBracket(D.host, 'host', B);
    await assertSucceeds(updateDoc(doc(D.host, `brackets/${B}`), { deletedAt: null }));
    await assertSucceeds(getDoc(doc(D.pl, `brackets/${B}`)));
  });
  test('완전 삭제는 주최자만', async () => {
    await assertFails(deleteDoc(doc(D.co, `brackets/${B}`)));
    await assertSucceeds(deleteDoc(doc(D.host, `brackets/${B}`)));
  });
});

describe('사용자', () => {
  test('사용자 문서는 본인만 읽고 쓴다', async () => {
    await assertSucceeds(setDoc(doc(D.pl, 'users/pl'), { displayName: 'pl', email: 'pl@example.com' }));
    await assertFails(getDoc(doc(D.pl2, 'users/pl')));
    await assertFails(setDoc(doc(D.pl2, 'users/pl'), { displayName: 'x' }));
  });
  test('그 밖의 컬렉션은 막혀 있다', async () => {
    await assertFails(setDoc(doc(D.host, 'anything/x'), { a: 1 }));
  });
});
