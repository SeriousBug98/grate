// 만든 모든 페이지를 휴대폰부터 컴퓨터까지 네 너비로 열어 점검한다: npm run build 다음에 npm run screens
import { readFileSync } from 'node:fs';
import { openChrome, serve } from './chrome.ts';

const WIDTHS = [320, 390, 768, 1280];
/** 누르는 칸의 높이(px). 이보다 낮으면 손가락으로 누르기 어렵다 */
const TAP = 44;

/** 페이지 안에서 실행된다. 접힌 곳을 모두 펼친 상태로 본다 */
function inspect(tap: number, width: number) {
  document.querySelectorAll('details').forEach((d) => (d.open = true));
  document.querySelectorAll<HTMLElement>('#list, #when').forEach((e) => ((e.className = e.className.replace('short', '')), (e.hidden = false)));
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className ? `.${e.className}` : ''} "${e.textContent!.trim().slice(0, 20)}"`;
  const seen = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.getClientRects().length);
  const edge = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
  const [won, table] = [edge('.won'), edge('dl')];
  return [
    // 크롬은 넘친 만큼 innerWidth를 넓히므로 정한 너비와 견준다
    ...(document.documentElement.scrollWidth > width ? ['페이지가 옆으로 밀림'] : []),
    // 주별 점은 줄 끝에 걸쳐 놓일 수 있다
    ...seen('body *').filter((e) => !e.closest('.track') && e.getBoundingClientRect().right > width + 1).map((e) => `화면 밖으로 넘침: ${name(e)}`),
    ...seen('h1, h2, h3, button, dd, .rate, .won, .v, .range').filter((e) => getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1 && !e.matches('.rate')).map((e) => `글자가 잘림: ${name(e)}`),
    // 문장 속 링크는 빼고, 따로 놓인 링크만 본다
    ...seen('button, input, summary, nav a, .row, .go, .sub, .lnk, .pick a').filter((e) => e.getBoundingClientRect().height < tap).map((e) => `누르는 칸이 낮음: ${name(e)}`),
    ...(won && table && Math.abs(won.right - table.right) > 1 ? ['세후 이자와 표의 오른쪽 끝이 어긋남'] : []),
    ...(document.querySelectorAll('h1').length === 1 ? [] : ['h1이 하나가 아님']),
  ];
}

const paths = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)/g)].map((m) => m[1]);
if (!paths.length) throw new Error('dist/sitemap.xml에 페이지가 없어요');
const queue = [...paths, '/404.html'];
const total = queue.length;
const problems = new Set<string>();
const site = await serve('dist');

async function work() {
  const page = await openChrome();
  try {
    await page.calm();
    for (let path = queue.shift(); path; path = queue.shift()) {
      await page.go(site.url + path);
      for (const width of WIDTHS) {
        await page.size(width, 800);
        for (const problem of await page.run<string[]>(`(${inspect})(${TAP}, ${width})`)) problems.add(`${path} ${width}px ${problem}`);
      }
    }
    for (const error of page.errors) problems.add(`스크립트 오류: ${error}`);
  } finally {
    await page.close();
  }
}
try {
  await Promise.all([work(), work(), work()]);
} finally {
  site.close();
}
for (const problem of problems) console.log(problem);
console.log(`${total}쪽을 너비 ${WIDTHS.join('·')}px로 점검: 문제 ${problems.size}개`);
process.exitCode = problems.size ? 1 : 0;
