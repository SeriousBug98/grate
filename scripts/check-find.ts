// 조건과 금리를 바꾸면 첫 화면, 목록, 상세가 함께 맞게 바뀌는지 점검한다: npm run build 다음에 npm run find
import { openChrome, serve } from './chrome.ts';

const site = await serve('dist');
const page = await openChrome();
const wrong: string[] = [];
let count = 0;
const check = (what: string, ok: boolean, got: unknown = '') => {
  count++;
  if (!ok) wrong.push(`${what} ${JSON.stringify(got)}`);
};
const text = (selector: string) => page.run<string>(`document.querySelector(${JSON.stringify(selector)}).textContent.trim()`);
const click = (selector: string) => page.run(`document.querySelector(${JSON.stringify(selector)}).click()`);
const go = (path: string) => page.go(site.url + path);
const rows = () =>
  page.run<{ rate: number; path: string; shown: boolean }[]>(
    `[...document.querySelectorAll('#list .row')].map((a) => ({ rate: parseFloat(a.closest('section').querySelector('h2').textContent), path: a.getAttribute('href'), shown: a.getClientRects().length > 0 }))`,
  );
const number = (s: string) => Number(s.replace(/[^\d.]/g, ''));
/** 링크를 누르고 다음 페이지가 열릴 때까지 기다린다 */
const until = async (condition: string) => {
  for (let n = 0; n < 100 && !(await page.run<boolean>(condition).catch(() => false)); n++) await new Promise((r) => setTimeout(r, 50));
};

try {
  await page.calm();
  await page.size(390, 844);

  // 첫 화면 → 목록: 고른 조건이 이어지는지
  await go('/');
  const before = number(await text('#rate'));
  await click('[data-chip="첫 거래"]');
  const top = number(await text('#rate'));
  check('조건을 고르면 가장 높은 금리가 낮아지지 않는다', top >= before, [before, top]);
  const banks = Number((await text('#head')).match(/(\d+)곳/)![1]);
  check('단추와 제목의 은행 수가 같다', (await text('#all')).startsWith(`${banks}곳`), await text('#all'));
  check(
    '조건을 고르면 이어서 할 일의 링크도 그 예금으로 바뀐다',
    await page.run<boolean>(`[...document.querySelectorAll('#next a')].length === 3 && [...document.querySelectorAll('#next a')].every((a) => a.pathname === document.querySelector('#open').pathname && a.hash)`),
  );
  await page.run(`document.querySelector('#next a').click()`);
  await until(`!!document.querySelector('#won')?.textContent`);
  check('이어서 할 일은 상세의 그 자리로 간다', await page.run<boolean>(`!!document.querySelector(location.hash)?.getClientRects().length`), await page.run('location.hash'));
  await go('/deposits/');
  check('목록에서도 고른 조건이 눌려 있다', (await page.run<string>(`document.querySelector('[data-chip="첫 거래"]').ariaPressed`)) === 'true');
  let list = await rows();
  check('목록의 줄 수가 제목과 같다', list.length === banks, [list.length, banks]);
  check('첫 줄의 금리가 첫 화면과 같다', list[0].rate === top, [list[0].rate, top]);
  check('금리가 높은 순서다', list.every((r, n) => !n || r.rate <= list[n - 1].rate));
  check('처음에는 열한 곳만 보인다', list.filter((r) => r.shown).length === Math.min(11, banks));
  if (banks > 11) {
    await click('[data-more]');
    list = await rows();
    check('더 보기를 누르면 모두 보이고, 새로 나온 첫 줄에 초점이 간다', list.every((r) => r.shown) && (await page.run<string>('document.activeElement.className')) === 'row');
  }

  // 목록의 금리와 상세의 금리가 같은지
  for (const row of list.filter((_, n) => n % 5 === 0)) {
    await go(row.path);
    check(`상세의 금리가 목록과 같다 ${row.path}`, number(await text('#rate')) === row.rate, [await text('#rate'), row.rate]);
  }

  // 원하는 금리
  await go('/deposits/');
  const want = number(await text('#want'));
  await click('[data-step="0.05"]');
  check('+를 누르면 0.05 오른다', Math.abs(number(await text('#want')) - want - 0.05) < 1e-9, await text('#want'));
  check('은행 수가 늘지 않는다', (await rows()).length <= banks);
  for (let n = 0; n < 80; n++) await click('[data-step="0.05"]');
  check('가장 높은 금리에서 멈춘다', (await page.run<string>(`document.querySelector('[data-step="0.05"]').ariaDisabled`)) === 'true');
  await click('[data-chip="첫 거래"]');
  if ((await text('#head')).includes('없어요')) check('맞는 곳이 없으면 가까운 세 곳을 보여 준다', (await rows()).length === 3 && (await text('#list')).includes('가장 가까운 곳'));
  for (let n = 0; n < 120; n++) await click('[data-step="-0.05"]');
  check('가장 낮은 금리에서는 모든 은행이 나온다', (await page.run<string>(`document.querySelector('[data-step="-0.05"]').ariaDisabled`)) === 'true' && (await rows()).length > 50, (await rows()).length);

  // 상세: 이자, 물어볼 글, 만기일
  await page.run(`document.querySelector('.row').click()`);
  await until(`!!document.querySelector('#won')?.textContent`);
  const rate = number(await text('#rate'));
  const type = (value: string) => page.run(`(() => { const i = document.querySelector('#amount'); i.value = '${value}'; i.setSelectionRange(i.value.length, i.value.length); i.dispatchEvent(new Event('input')); })()`);
  await type('250');
  check('세후 이자가 맞다', number(await text('#won')) === Math.round(2_500_000 * (rate / 100) * 0.846), [await text('#won'), rate]);
  await type('123456');
  check('다섯 자리까지만 받고 쉼표를 찍는다', (await page.run<string>(`document.querySelector('#amount').value`)) === '12,345');
  await type('');
  check('금액을 지우면 적어 달라고 한다', (await text('#won')) === '금액을 적어 주세요');
  await type('1000');
  await click('#copy');
  await until(`!!document.querySelector('#copied').textContent`);
  check('물어볼 글에 지금 금리와 금액이 있다', (await text('#ask')).includes(`${rate.toFixed(2)}%`) && (await text('#ask')).includes('1,000만 원'), await text('#ask'));
  await click('#calendar');
  await page.run(`(() => { const d = document.querySelector('#start'); d.value = '2027-02-28'; d.dispatchEvent(new Event('input')); })()`);
  check('만기일이 1년 뒤다', (await text('#maturity')) === '만기일은 2028년 2월 28일이에요.', await text('#maturity'));
  check('구글 캘린더에 이 상품 주소가 들어간다', await page.run<boolean>(`decodeURIComponent(document.querySelector('#google').href).includes(location.pathname)`));
  await page.run(`(() => { const d = document.querySelector('#start'); d.value = ''; d.dispatchEvent(new Event('input')); })()`);
  check('날짜를 지우면 담는 단추를 감춘다', await page.run<boolean>(`document.querySelector('#save').hidden`));
  await click('#back');
  await until(`location.pathname === '/deposits/' && 'ready' in document.documentElement.dataset`);
  check('목록으로 돌아가도 원하는 금리가 그대로다', (await rows()).length > 50);

  // 스크립트가 없을 때
  const alone = async (how: string) => {
    await go('/');
    check(`${how}: 첫 화면에 금리와 링크가 있다`, /\d\.\d\d%/.test(await text('#rate')) && (await page.run<boolean>(`document.querySelector('#open').pathname.startsWith('/deposit/')`)));
    check(`${how}: 바꿀 수 없는 단추를 감춘다`, await page.run<boolean>(`![...document.querySelectorAll('main button')].some((b) => b.getClientRects().length)`));
    await go('/deposits/');
    const all = await rows();
    check(`${how}: 목록이 모두 펼쳐져 있다`, all.length > 11 && all.every((r) => r.shown), all.length);
    await go(all[0].path);
    check(`${how}: 상세에 금리와 표가 있다`, number(await text('#rate')) === all[0].rate && (await text('dl')).includes('12개월'));
  };
  await page.scripts(false);
  await alone('자바스크립트 끔');
  await page.scripts(true);
  await page.block(['*/_astro/*.js']);
  await page.run(`sessionStorage.clear()`);
  await alone('스크립트를 못 받음');
  await page.block([]);

  await go('/my-answer/');
  await until(`location.pathname === '/'`);
  check('없앤 페이지는 첫 화면으로 보낸다', (await page.run<string>('location.pathname')) === '/');
} finally {
  await page.close();
  site.close();
}
for (const error of page.errors) wrong.push(`스크립트 오류: ${error}`);
for (const w of wrong) console.log(w);
console.log(`${count}가지를 점검: 문제 ${wrong.length}개`);
process.exitCode = wrong.length ? 1 : 0;
