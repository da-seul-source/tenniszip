// 허브(/) 자주 묻는 질문: 구글 계정 답은 처음부터 보이고(구글 심사 조건), 나머지는 누르면 펼쳐진다
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  let n = 0, f = 0; const ok = (t, v) => { v ? n++ : f++; if (!v) console.log('FAIL', t); };
  await p.goto('http://localhost:8765/');
  const d = t => p.locator('.faq details', { hasText: t }), shown = t => d(t).locator('p').isVisible();
  ok('구글 답 펼쳐짐', await shown('구글 계정은 왜'));
  ok('로그인 답 접힘', !(await shown('로그인 안 해도')));
  await d('로그인 안 해도').locator('summary').click();
  ok('누르면 펼쳐짐', await shown('로그인 안 해도'));
  ok('개인정보처리방침 링크', await p.locator('footer a[href="privacy/"]').isVisible());
  console.log('errors', errs, n + ' ok, ' + f + ' fail'); await b.close();
})();
