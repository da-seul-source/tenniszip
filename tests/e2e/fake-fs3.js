const store = new Map(); const subs = [];
const J = x => JSON.parse(JSON.stringify(x));
try { JSON.parse(localStorage.getItem('__store') || '[]').forEach(([k, v]) => store.set(k, v)); } catch (e) {}
function save() { localStorage.setItem('__store', JSON.stringify([...store])); }
export function initializeFirestore() { return {}; } export function getFirestore() { return {}; }
export function persistentLocalCache() {} export function persistentMultipleTabManager() {}
export function collection(db, ...p) { return { col: p.join('/') }; }
export function doc(a, ...p) { if (a && a.col) return { path: a.col + '/' + p.join('/') }; return { path: p.join('/') }; }
const OPS = { "==": (a, b) => a === b, "<": (a, b) => a !== undefined && a < b, ">=": (a, b) => a !== undefined && a >= b, "array-contains": (a, b) => Array.isArray(a) && a.includes(b) };
const READS = window.__reads = [];   // 서버에서 읽은 것 (어디서, 몇 건). 켜 둔 채 바뀐 것은 안 센다
const META = { hasPendingWrites: false, fromCache: false };
function colSnap(col, ws) { const pre = col + '/'; return { metadata: META, docs: [...store].filter(([k, d]) => k.startsWith(pre) && !k.slice(pre.length).includes('/') && (ws || []).every(w => OPS[w.op](d[w.f], w.v))).map(([k, d]) => ({ id: k.slice(pre.length), data: () => J(d) })) }; }
function docSnap(path) { const d = store.get(path); return { metadata: META, exists: () => !!d, data: () => J(d) }; }
const snapOf = s => s.path ? docSnap(s.path) : colSnap(s.col, s.w);
export function query(c, ...w) { return { col: c.col, w }; } export function where(f, op, v) { return { f, op, v }; }
function emit() { save(); setTimeout(() => subs.slice().forEach(s => { if (subs.includes(s)) s.f(snapOf(s)); }), 0); }
export function onSnapshot(c, o, f) { const s = { col: c.col, path: c.path, w: c.w, f }; subs.push(s); READS.push([c.path || c.col, (c.w || []).map(w => w.f + w.op + w.v).join('&'), c.path ? 1 : colSnap(c.col, c.w).docs.length]); emit(); return () => { subs.splice(subs.indexOf(s), 1); }; }
export async function getDoc(r) { READS.push([r.path, 'get', 1]); return docSnap(r.path); }
export async function getDocFromCache(r) { if (!store.get(r.path)) throw new Error('not in cache'); return docSnap(r.path); }
export async function getDocs(c) { const s = colSnap(c.col, c.w); READS.push([c.col, 'getDocs', s.docs.length]); return s; }
export function increment(n) { return { __i: n }; }
export function deleteField() { return { __d: 1 }; } export function arrayUnion(...v) { return { __u: v }; } export function arrayRemove(...v) { return { __r: v }; }
function apply(root, p) { for (const k0 in p) { const v = p[k0]; const ks = k0.split("."); const k = ks.pop(); let cur = root; ks.forEach(x => { cur[x] = cur[x] || {}; cur = cur[x]; });
  if (v && v.__d) delete cur[k];
  else if (v && v.__i) cur[k] = (cur[k] || 0) + v.__i;
  else if (v && v.__u) cur[k] = [...new Set([...(cur[k] || []), ...v.__u])];
  else if (v && v.__r) cur[k] = (cur[k] || []).filter(x => !v.__r.includes(x)); else cur[k] = J(v); } return root; }
/* setDoc(…, { merge: true }): 안쪽 칸까지 합친다 */
function flat(p, pre, out) { for (const k in p) { const v = p[k], key = pre + k; if (v && typeof v === 'object' && !Array.isArray(v) && !v.__d && !v.__i && !v.__u && !v.__r && Object.keys(v).length) flat(v, key + '.', out); else out[key] = v; } return out; }
const merged = (path, d) => apply(J(store.get(path) || {}), flat(d, '', {}));
window.__upd = (path, p) => { store.set(path, apply(store.get(path), p)); emit(); };
window.__del = path => { store.delete(path); emit(); };
export async function setDoc(r, d, o) { store.set(r.path, o && o.merge ? merged(r.path, d) : J(d)); emit(); }
export async function updateDoc(r, p) { store.set(r.path, apply(store.get(r.path), p)); emit(); }
export async function deleteDoc(r) { store.delete(r.path); emit(); }
export function writeBatch() { const ops = []; return { set(r, d, o) { ops.push([r.path, o && o.merge ? merged(r.path, d) : J(d)]); }, update(r, p) { ops.push([r.path, apply(J(store.get(r.path)), p)]); }, delete(r) { ops.push([r.path, null]); }, async commit() { ops.forEach(([k, d]) => d === null ? store.delete(k) : store.set(k, d)); emit(); } }; }
window.__dump = () => [...store];
