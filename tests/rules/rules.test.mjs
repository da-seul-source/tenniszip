import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { readFileSync } from "fs";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, collection, query, where, getDocs, arrayUnion, arrayRemove, deleteField } from "firebase/firestore";
const env = await initializeTestEnvironment({ projectId: "demo-tz", firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8089 } });
const db = u => (u ? env.authenticatedContext(u) : env.unauthenticatedContext()).firestore();
let pass = 0, fail = 0;
async function t(name, p) { try { await p; pass++; console.log("ok  ", name); } catch (e) { fail++; console.log("FAIL", name, e.message); } }
const A = db("A"), B = db("B"), C = db("C"), N = db(null);
const ev = { date: "2026-12-28", place: "내곡", participants: [{ id: "p1", name: "김하늘", uid: "A" }, { id: "p2", name: "박민준" }], hosts: ["김하늘"], paid: [] };
const now = Date.now();
// 대진표 '내 대진' 목록 (users/{uid}/brackets)
await t("A: 내 대진 목록에 적기", assertSucceeds(setDoc(doc(A, "users/A/brackets/bk1"), { at: 1 })));
await t("A: 내 대진 목록에 다른 칸 불가", assertFails(setDoc(doc(A, "users/A/brackets/bk2"), { at: 1, role: "host" })));
await t("B: 남의 대진 목록 못 봄", assertFails(getDocs(collection(B, "users/A/brackets"))));
await t("A: 내 대진 목록 보기", assertSucceeds(getDocs(collection(A, "users/A/brackets"))));
// 1. 만들기
await t("A: 개인 일정 만들기", assertSucceeds(setDoc(doc(A, "users/A/events/e1"), ev)));
{ const b = writeBatch(A); b.set(doc(A, "courts/e1"), { ...ev, owner: "A", members: ["A"] }); b.delete(doc(A, "users/A/events/e1")); b.set(doc(A, "users/A/notes/e1"), { memo: "m" }); b.set(doc(A, "invites/abcdefghijkl1234"), { cid: "e1", by: "A", exp: now + 3 * 3600e3, p: { place: "내곡" } });
  await t("A: 공유 시작(배치: 코트+삭제+메모+링크)", assertSucceeds(b.commit())); }
await t("A: owner 가 남이면 못 만듦", assertFails(setDoc(doc(A, "courts/e2"), { ...ev, owner: "B", members: ["B"] })));
await t("A: members 에 남 끼워 만들기 불가", assertFails(setDoc(doc(A, "courts/e3"), { ...ev, owner: "A", members: ["A", "B"] })));
await t("B: 6시간짜리 링크 불가", assertFails(setDoc(doc(A, "invites/zzzzzzzzzzzz9999"), { cid: "e1", by: "A", exp: now + 6 * 3600e3 })));
await t("C: 참석자 아닌 일정에 링크 못 만듦", assertFails(setDoc(doc(C, "invites/cccccccccccc0000"), { cid: "e1", by: "C", exp: now + 3600e3 })));
// 2. 미리보기
await t("비로그인: 링크 코드로 미리보기 get", assertSucceeds(getDoc(doc(N, "invites/abcdefghijkl1234"))));
await t("비로그인: 링크 목록 불가", assertFails(getDocs(collection(N, "invites"))));
await t("B: 참석 전에는 일정 못 읽음", assertFails(getDoc(doc(B, "courts/e1"))));
// 3. 들어오기
await t("B: 틀린 코드로는 못 들어옴", assertFails(updateDoc(doc(B, "courts/e1"), { members: arrayUnion("B"), joinCode: "nope00000000xxxx" })));
await t("B: 들어오면서 다른 칸 고치기 불가", assertFails(updateDoc(doc(B, "courts/e1"), { members: arrayUnion("B"), joinCode: "abcdefghijkl1234", place: "해킹" })));
await t("B: 남(C)까지 끼워 넣기 불가", assertFails(updateDoc(doc(B, "courts/e1"), { members: ["A", "B", "C"], joinCode: "abcdefghijkl1234" })));
await t("B: 맞는 코드로 들어오기", assertSucceeds(updateDoc(doc(B, "courts/e1"), { members: arrayUnion("B"), joinCode: "abcdefghijkl1234" })));
await t("B: 이제 읽기 가능", assertSucceeds(getDoc(doc(B, "courts/e1"))));
await t("B: 내 공유 일정 목록 쿼리", assertSucceeds(getDocs(query(collection(B, "courts"), where("members", "array-contains", "B")))));
await t("B: 남의 목록 쿼리 불가", assertFails(getDocs(query(collection(B, "courts"), where("members", "array-contains", "A")))));
await t("B: 참석자 목록 고치기(연결)", assertSucceeds(updateDoc(doc(B, "courts/e1"), { participants: [{ id: "p1", name: "김하늘", uid: "A" }, { id: "p2", name: "박민준", uid: "B" }] })));
await t("B: 정산 보냄 표시", assertSucceeds(updateDoc(doc(B, "courts/e1"), { sent: arrayUnion("박민준") })));
await t("B: 주최자 바꾸기 불가", assertFails(updateDoc(doc(B, "courts/e1"), { owner: "B" })));
await t("B: 삭제 불가", assertFails(deleteDoc(doc(B, "courts/e1"))));
await t("B: A 를 members 에서 빼기 불가", assertFails(updateDoc(doc(B, "courts/e1"), { members: arrayRemove("A") })));
await t("B: A 의 메모 못 읽음", assertFails(getDoc(doc(B, "users/A/notes/e1"))));
// 만료 링크
await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), "invites/oldoldoldold0000"), { cid: "e1", by: "A", exp: now - 1000 }); });
await t("C: 만료 링크로는 못 들어옴", assertFails(updateDoc(doc(C, "courts/e1"), { members: arrayUnion("C"), joinCode: "oldoldoldold0000" })));
await t("C: 유효 링크로 들어오기", assertSucceeds(updateDoc(doc(C, "courts/e1"), { members: arrayUnion("C"), joinCode: "abcdefghijkl1234" })));
await t("C: 스스로 나가기", assertSucceeds(updateDoc(doc(C, "courts/e1"), { members: arrayRemove("C"), participants: [], "unames.C": deleteField() })));
await t("C: 나간 뒤 못 읽음", assertFails(getDoc(doc(C, "courts/e1"))));
await t("C: 다시 들어오기", assertSucceeds(updateDoc(doc(C, "courts/e1"), { members: arrayUnion("C"), joinCode: "abcdefghijkl1234" })));
await t("A(주최자): C 빼기", assertSucceeds(updateDoc(doc(A, "courts/e1"), { members: arrayRemove("C"), "unames.C": deleteField() })));
await t("A: 주최자가 자기를 빼면(주최자 없음) 불가", assertFails(updateDoc(doc(A, "courts/e1"), { members: arrayRemove("A") })));
await t("A: 없는 사람에게 주최자 넘기기 불가", assertFails(updateDoc(doc(A, "courts/e1"), { owner: "C", members: arrayRemove("A") })));
await t("A: B 에게 넘기고 나가기", assertSucceeds(updateDoc(doc(A, "courts/e1"), { owner: "B", members: arrayRemove("A"), "unames.A": deleteField() })));
await t("A: 나간 뒤 못 지움", assertFails(deleteDoc(doc(A, "courts/e1"))));
await t("B(새 주최자): 모두에게서 삭제", assertSucceeds(deleteDoc(doc(B, "courts/e1"))));
// 기존 규칙 그대로
await t("A: 내 일정 쓰기", assertSucceeds(setDoc(doc(A, "users/A/events/x"), { date: "2026-01-01" })));
await t("B: 남의 일정 못 읽음", assertFails(getDoc(doc(B, "users/A/events/x"))));
await t("A: 내 프로필", assertSucceeds(setDoc(doc(A, "users/A"), { name: "a" })));
console.log(`\n${pass} ok, ${fail} fail`);
await env.cleanup(); process.exit(fail ? 1 : 0);
