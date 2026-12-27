// 만기일 아침 화면이 열리고 닫히는지, 영수증이 제때 접히고 펼쳐지는지 확인한다: npm run build 다음에 npm run morning
import { openChrome, serve } from './chrome.ts';

type State = { open: boolean; slips: number; last: string; folded: boolean; travel: boolean; inHistory: boolean };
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
    const seen = (e) => !!e && e.getClientRects().length > 0;
    return {
      open: !!document.querySelector('#morning')?.open,
      slips: document.querySelectorAll('#morning .slip').length,
      last: document.querySelector('#morning .last')?.textContent ?? '',
      folded: !seen(document.querySelector('main > article:not([hidden])')),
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
  expect(s.folded && s.travel && !s.open, `처음에는 영수증이 접혀 있고 버튼이 보여야 함: ${JSON.stringify(s)}`);
  await click('#go-morning');
  await wait(3500);
  s = await state();
  expect(s.open && s.slips > 0 && s.last !== '', `알림과 마지막 문장이 도착해야 함: ${JSON.stringify(s)}`);
  await page.run('history.back()');
  await wait(400);
  s = await state();
  expect(!s.open && !s.folded && !s.inHistory, `뒤로 가면 닫히고 영수증이 펼쳐져야 함: ${JSON.stringify(s)}`);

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
  expect(!s.folded && s.travel, `"금리부터 보기"는 영수증을 펼치고 버튼은 남겨야 함: ${JSON.stringify(s)}`);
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

  await page.calm();
  await fresh();
  await click('#go-morning');
  await wait(50);
  s = await state();
  expect(s.slips > 0 && s.last !== '', `움직임을 줄이면 한꺼번에 보여야 함: ${JSON.stringify(s)}`);

  await page.scripts(false);
  await page.go(site.url);
  s = await state();
  expect(!s.folded && !s.travel, `스크립트가 꺼지면 영수증이 보이고 버튼은 없어야 함: ${JSON.stringify(s)}`);
} finally {
  await page.close();
  site.close();
}
for (const error of page.errors) problems.push(`스크립트 오류: ${error}`);
for (const problem of problems) console.log(problem);
console.log(`만기일 아침 화면 점검: 문제 ${problems.length}개`);
process.exitCode = problems.length ? 1 : 0;
