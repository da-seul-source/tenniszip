const store = new Map(); const subs = [];
const J = x => JSON.parse(JSON.stringify(x));
try { JSON.parse(localStorage.getItem('__store') || '[]').forEach(([k, v]) => store.set(k, v)); } catch (e) {}
function save() { localStorage.setItem('__store', JSON.stringify([...store])); }
export function initializeFirestore() { return {}; } export function getFirestore() { return {}; }
export function persistentLocalCache() {} export function persistentMultipleTabManager() {}
export function collection(db, ...p) { return { col: p.join('/') }; }
export function doc(a, ...p) { if (a && a.col) return { path: a.col + '/' + p.join('/') }; return { path: p.join('/') }; }
function colSnap(col, w) { const pre = col + '/'; return { metadata: { hasPendingWrites: false, fromCache: false }, docs: [...store].filter(([k, d]) => k.startsWith(pre) && !k.slice(pre.length).includes('/') && (!w || (Array.isArray(d[w.f]) && d[w.f].includes(w.v)))).map(([k, d]) => ({ id: k.slice(pre.length), data: () => J(d) })) }; }
export function query(c, w) { return { col: c.col, w }; } export function where(f, op, v) { return { f, op, v }; }
function emit() { save(); setTimeout(() => subs.forEach(s => s.f(colSnap(s.col, s.w))), 0); }
export function onSnapshot(c, o, f) { const s = { col: c.col, w: c.w, f }; subs.push(s); emit(); return () => { subs.splice(subs.indexOf(s), 1); }; }
export async function getDoc(r) { const d = store.get(r.path); return { exists: () => !!d, data: () => J(d) }; }
export async function getDocs(c) { return colSnap(c.col); }
export function deleteField() { return { __d: 1 }; } export function arrayUnion(...v) { return { __u: v }; } export function arrayRemove(...v) { return { __r: v }; }
function apply(root, p) { for (const k0 in p) { const v = p[k0]; const ks = k0.split("."); const k = ks.pop(); let cur = root; ks.forEach(x => { cur[x] = cur[x] || {}; cur = cur[x]; });
  if (v && v.__d) delete cur[k];
  else if (v && v.__u) cur[k] = [...new Set([...(cur[k] || []), ...v.__u])];
  else if (v && v.__r) cur[k] = (cur[k] || []).filter(x => !v.__r.includes(x)); else cur[k] = J(v); } return root; }
window.__upd = (path, p) => { store.set(path, apply(store.get(path), p)); emit(); };
window.__del = path => { store.delete(path); emit(); };
export async function setDoc(r, d, o) { store.set(r.path, o && o.merge ? Object.assign(store.get(r.path) || {}, J(d)) : J(d)); emit(); }
export async function updateDoc(r, p) { store.set(r.path, apply(store.get(r.path), p)); emit(); }
export async function deleteDoc(r) { store.delete(r.path); emit(); }
export function writeBatch() { const ops = []; return { set(r, d) { ops.push([r.path, J(d)]); }, update(r, p) { ops.push([r.path, apply(J(store.get(r.path)), p)]); }, delete(r) { ops.push([r.path, null]); }, async commit() { ops.forEach(([k, d]) => d === null ? store.delete(k) : store.set(k, d)); emit(); } }; }
window.__dump = () => [...store];
