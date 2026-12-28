// 만기일 아침 화면이 열리고 닫히는지, 영수증이 제때 접히고 펼쳐지는지 확인한다: npm run build 다음에 npm run morning
import { openChrome, serve } from './chrome.ts';

type State = { open: boolean; slips: number; last: string; folded: boolean; ai: boolean; official: boolean; travel: boolean; inHistory: boolean };
const site = await serve('dist');
const page = await openChrome();
const problems: string[] = [];
const expect = (ok: boolean, what: string) => {
  if (!ok) problems.push(what);
};
const wait = (ms: number) => page.run(`new Promise((r) => setTimeout(r, ${ms}))`);
const click = (selector: string) => page.run(`document.querySelector('${selector}').click()`);
const state = () =>
  page.run<State>(`(() => {
    const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
    const [ai, official] = document.querySelectorAll('main > article:not([hidden]) .receipt .rate');
    return {
      open: !!document.querySelector('#morning')?.open,
      slips: document.querySelectorAll('#morning .slip').length,
      last: document.querySelector('#morning .last')?.textContent ?? '',
      folded: !seen(document.querySelector('main > article:not([hidden]) .why')),
      ai: seen(ai),
      official: seen(official),
      travel: seen(document.querySelector('#travel')),
      inHistory: !!history.state?.morning,
    };
  })()`);
/** 처음 온 사람처럼 연다 */
const fresh = async () => {
  await page.go(site.url);
  await page.run('sessionStorage.clear()');
  await page.go(site.url);
};

try {
  await page.size(390, 780);

  await fresh();
  let s = await state();
  expect(s.folded && s.ai && !s.official && s.travel && !s.open, `처음에는 AI가 말한 금리만 보이고 공시는 가려져 있어야 함: ${JSON.stringify(s)}`);
  await click('#go-morning');
  await wait(3500);
  s = await state();
  expect(s.open && s.slips > 0 && s.last !== '', `알림과 마지막 문장이 도착해야 함: ${JSON.stringify(s)}`);
  const [put, name] = await page.run<string[]>(
    `[document.querySelector('#morning-put')?.textContent ?? '', document.querySelector('main > article:not([hidden]) h2').textContent.replace(/\\s+/g, ' ').trim()]`,
  );
  expect(put === `${name} · 1,000만 원`, `어느 상품에 얼마를 넣었는지 보여야 함: "${put}"`);
  const source = await page.run<string>(`(() => { const a = document.querySelector('#morning .slip a'); return a ? a.textContent + ' ' + a.href : ''; })()`);
  expect(/월 \d+일 주 답 · GenRank 질문 보기 https:\/\/www\.genrank\.com\//.test(source), `AI가 말한 금리 옆에 답을 모은 주와 GenRank 링크가 있어야 함: "${source}"`);
  await page.run('history.back()');
  await wait(400);
  s = await state();
  expect(!s.open && !s.folded && s.official && !s.inHistory, `뒤로 가면 닫히고 영수증이 펼쳐져야 함: ${JSON.stringify(s)}`);

  await fresh();
  await click('#go-morning');
  await wait(300);
  await page.press('Escape');
  await wait(400);
  s = await state();
  expect(!s.open && !s.folded && !s.inHistory, `Esc로 닫히고 방문 기록이 남지 않아야 함: ${JSON.stringify(s)}`);

  await fresh();
  await click('#go-morning');
  await wait(300);
  await click('#morning-why');
  await wait(500);
  const top = await page.run<number>(`document.querySelector('main > article:not([hidden])').getBoundingClientRect().top`);
  expect(top > -50 && top < 300, `"왜 다른지 보기"는 영수증으로 내려가야 함: 위에서 ${top}px`);

  await fresh();
  await click('#show-rates');
  s = await state();
  expect(!s.folded && s.official && s.travel, `"금리부터 보기"는 영수증을 펼치고 버튼은 남겨야 함: ${JSON.stringify(s)}`);
  await page.go(site.url);
  s = await state();
  expect(!s.folded, '같은 탭에서 다시 열면 펼쳐져 있어야 함');

  await fresh();
  const saving = await page.run<boolean>(`(() => {
    const article = document.querySelector('main > article:not(.fold)');
    if (!article) return false;
    const select = document.querySelector('#product');
    select.value = article.id;
    select.dispatchEvent(new Event('change'));
    return true;
  })()`);
  if (saving) {
    s = await state();
    expect(!s.travel && !s.folded, `적금은 버튼 없이 영수증이 바로 보여야 함: ${JSON.stringify(s)}`);
  }

  // 앞으로 가기로 닫힌 화면의 방문 기록에 머물지 않는다
  await fresh();
  await click('#go-morning');
  await wait(300);
  await page.press('Escape');
  await wait(400);
  await page.run('history.forward()');
  await wait(500);
  s = await state();
  expect(!s.open && !s.inHistory, `앞으로 가도 만기일 화면의 기록에 머물지 않아야 함: ${JSON.stringify(s)}`);

  // 휴대폰을 가로로 들어도 마지막 문장이 보인다
  await page.size(844, 390);
  await fresh();
  await click('#go-morning');
  await wait(3500);
  const bottom = await page.run<number>(`document.querySelector('#slips').lastElementChild.getBoundingClientRect().bottom`);
  expect(bottom <= 391, `낮은 화면에서도 마지막 문장이 보여야 함: 아래 끝 ${bottom}px`);
  await page.size(390, 780);

  // 다른 상품 페이지에서 펼치고 뒤로 오면 여기도 펼쳐져 있다
  await fresh();
  const [here, there] = await page.run<string[]>(
    `[...new Set([...document.querySelectorAll('#product option')].filter((o) => document.getElementById(o.value).classList.contains('fold')).map((o) => o.dataset.url.split('#')[0]))]`,
  );
  await page.go(site.url + here);
  await page.go(site.url + there);
  await click('#show-rates');
  await page.run('setTimeout(() => history.back(), 0)');
  await wait(700);
  s = await state();
  expect((await page.run('location.pathname')) === here && !s.folded, `뒤로 온 상품 페이지도 펼쳐져 있어야 함: ${JSON.stringify(s)}`);

  await fresh();
  await page.run(`(() => { const a = document.querySelector('#amount'); a.value = '0'; a.dispatchEvent(new Event('input')); })()`);
  const error = await page.run<string>(`document.querySelector('#amount-error').innerText`);
  expect(error.includes('지금 보이는 이자는 1,000만 원'), `금액이 틀리면 보이는 이자가 얼마로 계산한 값인지 알려야 함: ${error}`);

  await page.block(['*/_astro/Compare*.js']);
  await fresh();
  await wait(100);
  s = await state();
  expect(!s.folded && s.official && !s.travel, `스크립트 파일을 못 받으면 영수증이 보이고 버튼은 없어야 함: ${JSON.stringify(s)}`);
  await page.block([]);

  await page.calm();
  await fresh();
  await click('#go-morning');
  await wait(50);
  s = await state();
  expect(s.slips > 0 && s.last !== '', `움직임을 줄이면 한꺼번에 보여야 함: ${JSON.stringify(s)}`);

  await page.scripts(false);
  await page.go(site.url);
  s = await state();
  expect(!s.folded && s.official && !s.travel, `스크립트가 꺼지면 영수증이 보이고 버튼은 없어야 함: ${JSON.stringify(s)}`);
} finally {
  await page.close();
  site.close();
}
for (const error of page.errors) problems.push(`스크립트 오류: ${error}`);
for (const problem of problems) console.log(problem);
console.log(`만기일 아침 화면 점검: 문제 ${problems.length}개`);
process.exitCode = problems.length ? 1 : 0;
