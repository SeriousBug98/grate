// 상품을 담으면 다음 방문의 첫 화면에 나오는지, 공시 금리를 저장하지 않는지 확인한다: npm run build 다음에 npm run kept
import { openChrome, serve } from './chrome.ts';

const site = await serve('dist');
const page = await openChrome();
const problems: string[] = [];
const expect = (ok: boolean, what: string) => {
  if (!ok) problems.push(what);
};
const click = (selector: string) => page.run(`document.querySelector('${selector}').click()`);
const text = (selector: string) => page.run<string>(`document.querySelector('${selector}')?.innerText ?? ''`);
const panelShown = () => page.run<boolean>(`document.querySelector('#kept').getClientRects().length > 0`);
const stored = () => page.run<string>(`localStorage.getItem('kept') ?? ''`);

try {
  await page.size(390, 780);
  await page.go(site.url);
  await page.run('localStorage.clear(); sessionStorage.clear()');
  await page.go(site.url);
  expect(!(await panelShown()), '담은 것이 없으면 담아 둔 상품이 보이지 않아야 함');

  const keepShown = () => page.run<boolean>(`document.querySelector('#keep').getClientRects().length > 0`);
  expect(!(await keepShown()), '결과를 보기 전에는 담기 버튼이 없어야 함');
  await click('#show-rates');
  expect(await keepShown(), '결과를 펼치면 담기 버튼이 보여야 함');
  const below = await page.run<boolean>(`(() => {
    const y = (s) => document.querySelector('main > article:not([hidden]) ' + s).getBoundingClientRect();
    return y('#keep').top >= y('.receipts').bottom;
  })()`);
  expect(below, '담기 버튼은 보고 있는 상품의 영수증 아래에 있어야 함');
  await click('#keep');
  expect((await text('#keep')) === '담아 둔 상품에서 빼기', `담으면 버튼이 바뀌어야 함: ${await text('#keep')}`);
  expect((await text('#keep-note')).startsWith('담았어요.'), `담았다고 알려야 함: ${await text('#keep-note')}`);
  const saved = JSON.parse(await stored());
  expect(Object.keys(saved[0]).sort().join() === 'amount,path,week', `상품 주소, 금액, 주만 저장해야 함: ${JSON.stringify(saved)}`);

  // 지난주에 담은 것처럼 바꾸고 다시 연다
  const past = JSON.stringify([{ ...saved[0], week: '2026-12-20' }]);
  await page.run(`localStorage.setItem('kept', ${JSON.stringify(past)})`);
  await page.go(site.url);
  const panel = await text('#kept');
  expect((await panelShown()) && /12월 20일 주 .+ → .+지금 공시/s.test(panel), `다시 열면 담은 주와 새 주를 견줘야 함: ${panel}`);

  // 담아 둔 상품의 링크를 따라가면 그 상품 페이지에서도 담긴 것으로 보인다
  const href = await page.run<string>(`document.querySelector('#kept li a').getAttribute('href')`);
  await page.go(new URL(href, site.url).href);
  expect((await text('#keep')) === '담아 둔 상품에서 빼기', `상품 페이지에서도 담긴 것으로 보여야 함: ${href} ${await text('#keep')}`);

  await page.go(site.url);
  await click('#kept li button');
  expect(!(await panelShown()) && (await stored()) === '[]', '빼면 사라져야 함');

  await page.run(`localStorage.setItem('kept', '{망가진 값')`);
  await page.go(site.url);
  expect(!(await panelShown()) && (await text('#keep')) === '이 상품 담아 두기', '망가진 값이 있어도 화면이 열려야 함');
  await page.run('localStorage.clear()');
} finally {
  await page.close();
  site.close();
}

for (const error of page.errors) problems.push(`스크립트 오류: ${error}`);
for (const problem of problems) console.log(problem);
console.log(`담아 둔 상품 점검: 문제 ${problems.length}개`);
process.exitCode = problems.length ? 1 : 0;
