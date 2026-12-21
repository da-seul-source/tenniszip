/* 오른쪽 위 ☰ 메뉴: 서비스끼리 옮겨 다니기 + 내 설정 + 사용법. 캘린더·대진표가 같이 쓴다.
   대진표는 shared/ui.css 를 안 불러서, 모양(CSS)을 여기서 한 번 넣는다. 값은 tokens.css 와 같게.
   mountMenu({ cur, slot, me, onMe, onGuide })
   - cur: 지금 서비스 id ('cal' | 'bracket')
   - slot: ☰ 버튼을 넣을 요소 (맨 끝에 붙는다)
   - me(): { name, email } 또는 null(로그인 안 함)
   - onMe(): 이름 줄을 눌렀을 때 (내 설정)
   - onGuide(): 사용법 (없으면 줄을 안 보인다) */
const I = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  ham: I('<path d="M4 7h16M4 12h16M4 17h16"/>', 2.2),
  x: I('<path d="M6 6l12 12M18 6 6 18"/>', 2.2),
  chev: I('<path d="m9 5 7 7-7 7"/>', 2.6),
  cal: I('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>'),
  bracket: I('<path d="M3 5h5v4H3M3 15h5v4H3M8 7h3v10H8M11 12h4"/><rect x="15" y="9.5" width="6" height="5" rx="1"/>'),
  book: I('<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>'),
  home: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
};
export const SERVICES = [
  { id: "cal", name: "테니스 캘린더", href: "/cal/" },
  { id: "bracket", name: "테니스 대진표", href: "/bracket/" },
];
const CSS = `
.mn-btn,.mn-btn:hover{width:40px;height:40px;border:0;background:none;color:#1F2329;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-right:-8px;flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.mn-btn svg{width:26px;height:26px}
.mn-dim{position:fixed;inset:0;z-index:1000;background:rgba(31,35,41,.45);opacity:0;transition:opacity .2s}
.mn{position:fixed;top:0;right:0;bottom:0;width:62%;max-width:320px;z-index:1001;background:#fff;border-radius:20px 0 0 20px;
  padding:calc(env(safe-area-inset-top,0px) + 8px) 16px calc(env(safe-area-inset-bottom,0px) + 24px);box-sizing:border-box;
  display:flex;flex-direction:column;gap:8px;overflow-y:auto;transform:translateX(100%);transition:transform .22s ease;
  font-family:"Noto Sans KR",-apple-system,"Apple SD Gothic Neo",system-ui,sans-serif;letter-spacing:-.01em}
.mn.on{transform:none}.mn-dim.on{opacity:1}
.mn button{font-family:inherit}
.mn .mn-x{align-self:flex-end;border-radius:50%;width:40px;height:40px;border:0;background:none;color:#1F2329;display:flex;align-items:center;justify-content:center;margin-right:-8px;padding:0;cursor:pointer}
.mn .mn-x svg{width:24px;height:24px}
.mn .mn-me{display:grid;height:auto;width:100%;border-radius:0;justify-content:stretch;white-space:normal;gap:4px;padding:4px 4px 16px;border:0;border-bottom:1px solid #E9EBEE;background:none;text-align:left;cursor:pointer;color:#1F2329}
.mn .mn-me b{font-size:20px;font-weight:700;display:flex;align-items:center;gap:4px;min-width:0}
.mn .mn-me b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mn .mn-me b svg{width:20px;height:20px;flex:none}
.mn .mn-me small{font-size:12px;font-weight:400;color:#6B7280;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mn .mn-lb{font-size:12px;font-weight:700;color:#A9AFB8;padding:12px 4px 0}
.mn a{display:flex;align-items:center;gap:12px;padding:8px;border-radius:14px;color:#1F2329;text-decoration:none;font-size:15px;font-weight:700}
.mn a .i{width:36px;height:36px;border-radius:12px;background:#F3F4F6;display:flex;align-items:center;justify-content:center;flex:none}
.mn a .i svg{width:20px;height:20px}
.mn a.on{background:var(--tint,#F3FCD6)}.mn a.on .i{background:var(--accent,#DDF77E);color:var(--on,#2F4200)}
.mn .mn-sub{border-top:1px solid #E9EBEE;margin-top:8px;padding-top:8px;display:grid}
.mn .mn-sub a,.mn .mn-sub button{display:flex;height:auto;width:100%;justify-content:flex-start;align-items:center;gap:12px;padding:12px 8px;border:0;background:none;font-size:13px;font-weight:500;color:#6B7280;text-align:left;cursor:pointer;border-radius:14px}
.mn .mn-sub svg{width:18px;height:18px}
`;
let styled = false;
export function mountMenu({ cur, slot, me, onMe, onGuide }) {
  if (!styled) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); styled = true; }
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "mn-btn"; btn.id = "mnBtn"; btn.setAttribute("aria-label", "메뉴"); btn.innerHTML = IC.ham;
  slot.appendChild(btn);
  let dim = null, box = null;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function close() {
    if (!box) return;
    const d = dim, b = box; dim = box = null;
    d.classList.remove("on"); b.classList.remove("on");
    setTimeout(() => { d.remove(); b.remove(); }, 230);
    document.removeEventListener("keydown", onKey);
  }
  const onKey = e => { if (e.key === "Escape") close(); };
  function open() {
    if (box) return;
    const u = me && me();
    dim = document.createElement("div"); dim.className = "mn-dim";
    box = document.createElement("nav"); box.className = "mn"; box.setAttribute("aria-label", "메뉴");
    box.innerHTML = `<button type="button" class="mn-x" aria-label="닫기">${IC.x}</button>
<button type="button" class="mn-me"><b><span>${u ? esc(u.name || "내 계정") + "님" : "내 설정"}</span>${IC.chev}</b>${u && u.email ? `<small>${esc(u.email)}</small>` : u ? "" : "<small>로그인하지 않았어요</small>"}</button>
<div class="mn-lb">서비스</div>
${SERVICES.map(s => `<a href="${s.href}" class="${s.id === cur ? "on" : ""}"${s.id === cur ? ' aria-current="page"' : ""}><span class="i">${IC[s.id]}</span>${s.name}</a>`).join("")}
<div class="mn-sub">${onGuide ? `<button type="button" data-k="guide">${IC.book}사용법</button>` : ""}<a href="/">${IC.home}처음 화면</a></div>`;
    document.body.append(dim, box);
    dim.addEventListener("click", close);
    box.querySelector(".mn-x").addEventListener("click", close);
    box.querySelector(".mn-me").addEventListener("click", () => { close(); onMe && onMe(); });
    const g = box.querySelector('[data-k="guide"]'); if (g) g.addEventListener("click", () => { close(); onGuide(); });
    box.querySelectorAll("a").forEach(a => a.addEventListener("click", e => { if (a.classList.contains("on")) { e.preventDefault(); close(); } }));
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => requestAnimationFrame(() => { dim && dim.classList.add("on"); box && box.classList.add("on"); }));
  }
  btn.addEventListener("click", open);
  return { open, close, btn };
}
