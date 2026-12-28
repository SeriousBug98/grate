// 붙여 넣은 답이 목록과 영수증으로 나오는지, 공시 금리를 저장하지 않는지 확인한다: npm run build 다음에 npm run my-answer
import { openChrome, serve } from './chrome.ts';

const site = await serve('dist');
const page = await openChrome();
const url = `${site.url}/my-answer/`;
const problems: string[] = [];
const expect = (ok: boolean, what: string) => {
  if (!ok) problems.push(what);
};
const click = (selector: string) => page.run(`document.querySelector('${selector}').click()`);
const text = (selector: string) => page.run<string>(`document.querySelector('${selector}')?.innerText ?? ''`);
const shown = (id: string) => page.run<boolean>(`!document.getElementById('${id}').hidden`);
/** 조건이 맞을 때까지 기다린다. 3초가 지나면 문제로 적는다 */
async function until(expression: string, what: string) {
  const ok = await page.run<boolean>(`new Promise((done) => {
    const end = Date.now() + 3000;
    (function look() { if (${expression}) done(true); else if (Date.now() > end) done(false); else setTimeout(look, 30); })();
  })`);
  expect(ok, what);
}
const visible = (id: string) => `!document.getElementById('${id}').hidden`;
const paste = async (answer: string) => {
  await page.run(`(() => { const a = document.querySelector('#answer'); a.value = ${JSON.stringify(answer)}; a.dispatchEvent(new Event('input')); })()`);
  await click('#read');
};
/** 화면이 옆으로 밀리거나, 누르는 칸이 40px보다 낮은 곳 */
const inspect = (where: string) =>
  page
    .run<string[]>(`[
      ...(document.documentElement.scrollWidth > innerWidth ? ['옆으로 밀림'] : []),
      ...[...document.querySelectorAll('main button, main select, main input, summary, .tabs a')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 40).map((e) => '누르는 칸이 낮음: ' + e.textContent.trim().slice(0, 20)),
    ]`)
    .then((found) => problems.push(...found.map((f) => `${where}: ${f}`)));

try {
  await page.calm();
  await page.size(390, 780);
  await page.go(url);
  await page.run('sessionStorage.clear()');
  await page.go(url);
  expect((await shown('paste')) && !(await shown('result')), '처음에는 붙여 넣는 칸만 보여야 함');

  // 예시 답
  await click('#example');
  await until(visible('result'), '예시 답의 결과가 나와야 함');
  expect(/^받은 답에서 상품 \d+개를 찾았어요$/.test(await text('#title')), `찾은 수를 알려야 함: ${await text('#title')}`);
  expect((await text('#from')).startsWith('이번 주 '), '예시라고 알려야 함');
  expect(await page.run<boolean>(`document.querySelectorAll('#rows details').length > 0`), '예시에는 견줄 수 있는 상품이 있어야 함');
  await page.run(`[...document.querySelectorAll('#rows summary')].slice(0, 2).forEach((s) => s.click())`);
  expect((await page.run<number>(`document.querySelectorAll('#rows details[open]').length`)) === 1, '한 번에 하나만 펼쳐져야 함');
  expect(await page.run<boolean>(`document.querySelector('#rows details[open] .receipts').getClientRects().length > 0`), '펼치면 영수증이 보여야 함');
  for (const width of [320, 390]) {
    await page.size(width, 780);
    await inspect(`결과 ${width}px`);
  }
  const kept = await page.run<string>(`sessionStorage.getItem('pasted')`);
  expect(Object.keys(JSON.parse(kept)).sort().join() === 'added,example,picks,text', `글, 예시인지, 고른 것만 적어야 함: ${kept.slice(0, 80)}`);
  await page.go(site.url);
  await page.go(url);
  await until(visible('result'), '다른 페이지에 갔다 와도 결과가 남아야 함');

  // 금액은 첫 화면과 함께 쓴다
  await page.run(`(() => { const a = document.querySelector('#amount'); a.value = '2,000'; a.dispatchEvent(new Event('input')); })()`);
  await page.go(site.url);
  expect((await page.run<string>(`document.querySelector('#amount').value`)) === '2,000', '바꾼 금액이 첫 화면에도 보여야 함');
  await page.go(url);
  await until(visible('result'), '돌아온 뒤 결과가 보여야 함');
  await click('#again');
  expect((await shown('paste')) && (await page.run<string>(`document.querySelector('#answer').value`)) === '', '다른 답을 넣을 때는 칸이 비어야 함');

  // 공시에 없는 이름: 은행은 목록의 첫 은행을 쓰고 상품과 금리는 지어낸다
  const bank = await page.run<string>(`document.querySelector('#bank').options[1].text`);
  await paste(`${bank} 지어낸별빛가나다예금은 연 3.21%입니다.`);
  await until(visible('result'), '이름이 없는 상품도 결과로 가야 함');
  expect((await text('#rows')).includes('어느 상품인가요?'), `어느 상품인지 물어야 함: ${await text('#rows')}`);
  await inspect('묻는 줄');
  const pick = `document.querySelector('#rows [data-f=all]')`;
  await page.run(`(() => { const s = ${pick}; s.value = s.options[1].value; s.dispatchEvent(new Event('change')); })()`);
  expect(!(await text('#rows')).includes('어느 상품인가요?'), '고르면 묻지 않아야 함');
  await click('#rows [data-f=repick]');
  await click('#rows [data-f=none]');
  expect((await text('#rows')).includes('없는 상품이라는 뜻은 아니에요'), '"여기 없어요"를 누르면 까닭을 적어야 함');

  // 하나도 못 찾았을 때 직접 고르기
  await click('#again');
  await paste('안녕하세요. 오늘 날씨가 좋네요.');
  await until(visible('manual'), '못 찾으면 직접 고르기로 가야 함');
  expect((await text('#manual-why')).includes('찾지 못했어요'), '못 찾은 까닭을 적어야 함');
  await click('#manual [type=submit]');
  expect((await text('#manual-note')) === '은행과 상품을 골라 주세요.', '빈 칸을 알려야 함');
  await page.run(`(() => { const b = document.querySelector('#bank'); b.selectedIndex = 1; b.dispatchEvent(new Event('change')); })()`);
  await until(`document.querySelector('#listed').options.length > 1`, '은행을 고르면 상품이 나와야 함');
  await inspect('직접 고르기');
  await page.run(`(() => { document.querySelector('#listed').selectedIndex = 1; document.querySelector('#rate').value = '3.21'; })()`);
  await click('#manual [type=submit]');
  await until(visible('result'), '직접 고른 상품의 결과가 나와야 함');
  expect((await page.run<number>(`document.querySelectorAll('#rows > li').length`)) === 1, '직접 고른 상품이 한 줄로 나와야 함');

  // 공시를 받지 못했을 때
  await click('#again');
  await page.go(url);
  await page.block(['*/official/*']);
  await click('#example');
  await until(visible('failed'), '공시를 받지 못하면 알려야 함');
  await inspect('공시를 받지 못함');
  await page.block([]);
  await click('#retry');
  await until(visible('result'), '다시 시도하면 결과가 나와야 함');
  await page.block(['*/official/*']);
  await page.go(url);
  await until(visible('failed'), '돌아왔을 때도 공시를 받지 못하면 알려야 함');
  await click('#leave');
  expect(await shown('paste'), '공시를 받지 못했을 때 다른 답을 넣을 수 있어야 함');
  await page.block([]);

  // 탭을 열어 둔 사이에 직접 고른 상품이 공시에서 빠졌을 때
  const no = await page.run<string>(`document.querySelector('#bank').options[1].value`);
  await page.run(`sessionStorage.setItem('pasted', ${JSON.stringify(JSON.stringify({ text: '', example: false, added: [{ no, code: '예금/없는코드', pct: 3.21 }], picks: {} }))})`);
  await page.go(url);
  await until(visible('manual'), '고른 상품이 공시에서 빠졌으면 다시 고르게 해야 함');

  // 클립보드를 읽지 못했을 때와 망가진 값
  await click('#again');
  await page.run(`navigator.clipboard.readText = () => Promise.reject(new Error('막힘'))`);
  await click('#read');
  await until(`document.querySelector('#paste-note').textContent.includes('길게 눌러')`, '붙여 넣지 못하면 방법을 알려야 함');
  await page.run(`sessionStorage.setItem('pasted', '{망가진 값')`);
  await page.go(url);
  expect(await shown('paste'), '망가진 값이 있어도 화면이 열려야 함');

  // 스크립트가 꺼졌을 때
  await page.scripts(false);
  await page.go(url);
  expect((await text('.no-script')).includes('읽을 수 없어요'), '스크립트가 꺼지면 알려야 함');
  await page.scripts(true);
} finally {
  await page.close();
  site.close();
}

for (const error of page.errors) problems.push(`스크립트 오류: ${error}`);
for (const problem of problems) console.log(problem);
console.log(`내가 받은 답 점검: 문제 ${problems.length}개`);
process.exitCode = problems.length ? 1 : 0;
