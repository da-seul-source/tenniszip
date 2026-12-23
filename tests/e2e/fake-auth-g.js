let cb = null;
const U = { get uid() { return localStorage.getItem('__uid') || 'u1'; }, email: 'test@example.com', get displayName() { return localStorage.getItem('__dn') || '정 다슬'; }, get photoURL() { return localStorage.getItem('__photo') || null; }, async getIdToken() { return 'id-' + this.uid; } };
const signed = () => localStorage.getItem('__signed') === '1';
export function getAuth() { return { get currentUser() { return signed() ? U : null; } }; }
export class GoogleAuthProvider { setCustomParameters() {} addScope(x) { (window.__scopes = window.__scopes || []).push(x); } static credentialFromResult() { return { accessToken: "tok" + (window.__tokN = (window.__tokN || 0) + 1) }; } }
export async function reauthenticateWithPopup() { window.__popups = (window.__popups || 0) + 1; if (window.__slow) await new Promise(r => setTimeout(r, 1000)); return {}; }
export async function reauthenticateWithRedirect() {}
export async function setPersistence() {} export const browserLocalPersistence = {};
export async function getRedirectResult() { return null; }
export async function signInWithRedirect() {}
export async function signInWithPopup() { window.__logins = (window.__logins || 0) + 1; localStorage.setItem('__signed', '1'); cb && cb(U); return { user: U }; }
export async function signOut() { localStorage.setItem('__signed', '0'); cb && cb(null); }
export function onAuthStateChanged(a, f) { cb = f; setTimeout(() => f(signed() ? U : null), 0); return () => {}; }

export async function deleteUser() { window.__deleted = true; localStorage.setItem('__signed', '0'); cb && cb(null); }
