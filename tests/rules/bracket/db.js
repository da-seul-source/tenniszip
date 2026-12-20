// 테니스 대진 — Firestore 읽기/쓰기 도우미 (Firebase JS SDK v11 이상, 모듈 방식)
// 앱(index.html)과 규칙 테스트가 같은 함수를 쓴다. 구조 설명은 docs/DATA_MODEL.md.
import {
  collection, collectionGroup, doc, getDoc, getDocs, query, where,
  writeBatch, runTransaction, serverTimestamp, deleteField,
} from 'firebase/firestore';

export const ROLE_LABEL = { host: '주최자', co: '공동 운영자', player: '참가자', viewer: '관전자' };

// 추측할 수 없는 긴 무작위 코드 (기본 22자, 약 128비트)
export function newCode(len = 22) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const buf = new Uint32Array(len);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (n) => abc[n % abc.length]).join('');
}

const P = {
  bracket: (b) => `brackets/${b}`,
  member: (b, u) => `brackets/${b}/members/${u}`,
  links: (b) => `brackets/${b}/private/links`,
  staffLinks: (b) => `brackets/${b}/private/staffLinks`,
  guest: (b, u) => `brackets/${b}/guests/${u}`,
  player: (b, p) => `brackets/${b}/players/${p}`,
  match: (b, m) => `brackets/${b}/matches/${m}`,
  history: (b, m, v) => `brackets/${b}/matches/${m}/history/${v}`,
  invite: (c) => `bracketInvites/${c}`,
};
export const paths = P;

/**
 * 새 대진 만들기. 한 배치로 대진·주최자 멤버·링크 코드·초대 조회 문서·선수·경기를 만든다.
 * @param db Firestore
 * @param me { uid, displayName, photoURL? }
 * @param input { id?, title, date, start, end, location, status?, settings, rounds?, players: [{id,name,gender,...}], matches: [{id, round, court, ...}] }
 */
export async function createBracket(db, me, input) {
  const b = input.id || doc(collection(db, 'brackets')).id;
  const t = serverTimestamp();
  const codes = { player: newCode(), viewer: newCode(), public: newCode() };
  const batch = writeBatch(db);

  batch.set(doc(db, P.bracket(b)), {
    title: input.title, date: input.date, start: input.start || '', end: input.end || '',
    location: input.location || '', status: input.status || 'live',
    ownerUid: me.uid, settings: input.settings || {}, rounds: input.rounds || [],
    createdAt: t, updatedAt: t, updatedBy: me.uid, deletedAt: null,
  });
  batch.set(doc(db, P.member(b, me.uid)), {
    uid: me.uid, role: 'host', displayName: me.displayName || '', photoURL: me.photoURL || null,
    joinedAt: t, coAt: null, playerId: null, viaCode: null,
  });
  batch.set(doc(db, P.links(b)), {
    player: { code: codes.player, active: true, expiresAt: null },
    viewer: { code: codes.viewer, active: true, expiresAt: null },
    public: { code: codes.public, enabled: false },
  });
  for (const role of ['player', 'viewer']) {
    batch.set(doc(db, P.invite(codes[role])), {
      bracketId: b, role, title: input.title, date: input.date, createdAt: t,
    });
  }
  for (const p of input.players || []) {
    const { id, ...rest } = p;
    batch.set(doc(db, P.player(b, id)), { linkedUid: null, ...rest });
  }
  for (const m of input.matches || []) {
    const { id, ...rest } = m;
    batch.set(doc(db, P.match(b, id)), {
      scoreA: null, scoreB: null, version: 0, updatedBy: null, updatedAt: null, ...rest,
    });
  }
  await batch.commit();
  return { bracketId: b, codes };
}

/** /join/<code> 화면: 대진 이름·날짜·초대 역할 */
export async function lookupInvite(db, code) {
  const s = await getDoc(doc(db, P.invite(code)));
  return s.exists() ? s.data() : null;
}

/** 초대 코드로 참여. 이미 멤버면 역할을 바꾸지 않고 그대로 들어간다. */
export async function joinWithCode(db, me, code) {
  const inv = await lookupInvite(db, code);
  if (!inv) throw new Error('없는 초대 코드예요');
  const ref = doc(db, P.member(inv.bracketId, me.uid));
  // 멤버가 아니면 읽기가 거절되므로, 실패는 "아직 멤버 아님"으로 본다.
  let existing = null;
  try { const s = await getDoc(ref); existing = s.exists() ? s.data() : null; } catch { existing = null; }
  if (existing) return { bracketId: inv.bracketId, role: existing.role, already: true };
  const batch = writeBatch(db);
  batch.set(ref, {
    uid: me.uid, role: inv.role, displayName: me.displayName || '', photoURL: me.photoURL || null,
    joinedAt: serverTimestamp(), coAt: inv.role === 'co' ? serverTimestamp() : null, playerId: null, viaCode: code,
  });
  await batch.commit();
  return { bracketId: inv.bracketId, role: inv.role, already: false };
}

/** 내 대진 목록 (멤버십 collectionGroup) */
export async function listMyMemberships(db, uid) {
  const s = await getDocs(query(collectionGroup(db, 'members'), where('uid', '==', uid)));
  return s.docs.map((d) => ({ bracketId: d.ref.parent.parent.id, ...d.data() }));
}

/** "이게 나예요": 선수 명단의 이름과 내 계정 연결. 이전에 연결한 선수가 있으면 같이 푼다. */
export async function linkMyPlayer(db, uid, bracketId, playerId) {
  const meRef = doc(db, P.member(bracketId, uid));
  const cur = (await getDoc(meRef)).data();
  const batch = writeBatch(db);
  if (cur.playerId && cur.playerId !== playerId) {
    batch.update(doc(db, P.player(bracketId, cur.playerId)), { linkedUid: null });
  }
  if (playerId) batch.update(doc(db, P.player(bracketId, playerId)), { linkedUid: uid });
  batch.update(meRef, { playerId: playerId || null });
  await batch.commit();
}

/**
 * 점수 저장. 내가 본 version 과 서버 version 이 다르면 ConflictError.
 * 저장할 때 version+1 과 수정 기록(history/{version})을 같이 남긴다.
 * scoreA, scoreB 를 둘 다 null 로 주면 점수 지우기.
 */
export class ConflictError extends Error {
  constructor(latest) { super('다른 사람이 먼저 수정했어요'); this.latest = latest; }
}
export async function saveScore(db, uid, bracketId, matchId, seenVersion, scoreA, scoreB) {
  const ref = doc(db, P.match(bracketId, matchId));
  return runTransaction(db, async (tx) => {
    const s = await tx.get(ref);
    const cur = s.data();
    if (cur.version !== seenVersion) throw new ConflictError(cur);
    const v = cur.version + 1;
    const at = serverTimestamp();
    tx.update(ref, { scoreA, scoreB, version: v, updatedBy: uid, updatedAt: at });
    tx.set(doc(db, P.history(bracketId, matchId, String(v))), {
      scoreA, scoreB, prevA: cur.scoreA ?? null, prevB: cur.scoreB ?? null, by: uid, at,
    });
    return v;
  });
}

/** 운영진: 다른 멤버 역할 바꾸기 (co / player / viewer) */
export async function setRole(db, bracketId, memberUid, role) {
  const batch = writeBatch(db);
  batch.update(doc(db, P.member(bracketId, memberUid)),
    role === 'co' ? { role, coAt: serverTimestamp() } : { role });
  await batch.commit();
}

/** 주최자 넘기기: 상대는 주최자, 나는 공동 운영자 */
export async function transferHost(db, myUid, bracketId, toUid) {
  const batch = writeBatch(db);
  const t = serverTimestamp();
  batch.update(doc(db, P.member(bracketId, toUid)), { role: 'host' });
  batch.update(doc(db, P.member(bracketId, myUid)), { role: 'co', coAt: t });
  batch.update(doc(db, P.bracket(bracketId)), { ownerUid: toUid, updatedAt: t, updatedBy: myUid });
  await batch.commit();
}

/** 초대 링크 재발급: 새 코드로 바꾸고 이전 조회 문서는 지운다 */
export async function regenerateCode(db, bracketId, role) {
  const linksRef = doc(db, P.links(bracketId));
  const links = (await getDoc(linksRef)).data();
  const b = (await getDoc(doc(db, P.bracket(bracketId)))).data();
  const code = newCode();
  const batch = writeBatch(db);
  if (role === 'public') {
    batch.update(linksRef, { 'public.code': code });
  } else {
    batch.update(linksRef, { [`${role}.code`]: code, [`${role}.active`]: true });
    batch.delete(doc(db, P.invite(links[role].code)));
    batch.set(doc(db, P.invite(code)), {
      bracketId, role, title: b.title, date: b.date, createdAt: serverTimestamp(),
    });
  }
  await batch.commit();
  return code;
}

/** 초대 중지/다시 켜기, 만료일 */
export async function setInviteActive(db, bracketId, role, active, expiresAt = null) {
  const batch = writeBatch(db);
  batch.update(doc(db, P.links(bracketId)), { [`${role}.active`]: active, [`${role}.expiresAt`]: expiresAt });
  await batch.commit();
}

/** 공개 보기 링크 켜기/끄기 */
export async function setPublicView(db, bracketId, enabled) {
  const batch = writeBatch(db);
  batch.update(doc(db, P.links(bracketId)), { 'public.enabled': enabled });
  await batch.commit();
}

/**
 * 공개 보기 링크(/view/<대진id>/<공개코드>)로 들어온 게스트.
 * 앱은 먼저 signInAnonymously(auth) 를 한 뒤 이 함수를 부른다.
 */
export async function openPublicView(db, anonUid, bracketId, code) {
  const batch = writeBatch(db);
  batch.set(doc(db, P.guest(bracketId, anonUid)), { code, createdAt: serverTimestamp() });
  await batch.commit();
}

/** 대진 삭제(휴지통). 30일 뒤 완전 삭제는 README 참고 */
export async function softDeleteBracket(db, myUid, bracketId) {
  const batch = writeBatch(db);
  batch.update(doc(db, P.bracket(bracketId)), {
    deletedAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: myUid,
  });
  await batch.commit();
}

export { deleteField };

/** 운영자 초대 링크 만들기(또는 재발급). 운영진만. 코드는 운영진만 읽는 private/staffLinks 에 둔다. */
export async function makeCoInvite(db, bracketId) {
  const ref = doc(db, P.staffLinks(bracketId));
  const cur = await getDoc(ref);
  const b = (await getDoc(doc(db, P.bracket(bracketId)))).data();
  const code = newCode();
  const batch = writeBatch(db);
  batch.set(ref, { co: { code, active: true, expiresAt: null } });
  if (cur.exists()) batch.delete(doc(db, P.invite(cur.data().co.code)));
  batch.set(doc(db, P.invite(code)), { bracketId, role: 'co', title: b.title, date: b.date, createdAt: serverTimestamp() });
  await batch.commit();
  return code;
}
