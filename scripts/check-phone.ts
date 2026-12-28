// 만든 모든 페이지를 휴대폰 너비로 열어 점검한다: npm run build 다음에 npm run phone
import { readFileSync } from 'node:fs';
import { openChrome, serve } from './chrome.ts';

const WIDTHS = [320, 360, 390, 430];
/** 누르는 칸의 높이(px). 이보다 낮으면 손가락으로 누르기 어렵다 */
const TAP = 40;

/** 페이지 안에서 실행된다. 접힌 곳을 모두 펼친 상태로 본다 */
function inspect(tap: number) {
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className ? `.${e.className}` : ''}`;
  const seen = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.getClientRects().length);
  return [
    ...(document.documentElement.scrollWidth > innerWidth ? ['페이지가 옆으로 밀림'] : []),
    // 주별 점은 줄 끝에 걸쳐 놓일 수 있다
    ...seen('body *').filter((e) => !e.closest('.track') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `화면 밖으로 넘침: ${name(e)}`),
    ...seen('h1, h2, button, dd, .rate, .said, .offer-rate, .slip strong, .last').filter((e) => getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => `글자가 잘림: ${name(e)}`),
    // 문장 속 링크는 빼고, 따로 놓인 링크만 본다
    ...seen('button, select, input:not([type=checkbox]), .chips label, summary, a.name, .receipt > a, .slip a, #google, .tally li > a').filter((e) => e.getBoundingClientRect().height < tap).map((e) => `누르는 칸이 낮음: ${name(e)}`),
  ];
}

const paths = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/[^/]+([^<]*)/g)].map((m) => m[1]);
if (!paths.length) throw new Error('dist/sitemap.xml에 페이지가 없어요');
const site = await serve('dist');
const page = await openChrome();
const problems = new Set<string>();
try {
  await page.calm();
  for (const path of [...paths, '/404.html']) {
    await page.go(site.url + path);
    const look = async (where: string) => {
      for (const width of WIDTHS) {
        await page.size(width, 800);
        for (const problem of await page.run<string[]>(`(${inspect})(${TAP})`)) problems.add(`${path} ${width}px ${where}${problem}`);
      }
    };
    await page.run('document.querySelectorAll("details").forEach((d) => (d.open = true))');
    await look('처음 ');
    await page.run('document.documentElement.classList.add("seen")');
    await look('');
    // 만기일 아침은 버튼이 보이는 페이지에만 있다
    if (await page.run<boolean>('!!document.querySelector("#go-morning")?.getClientRects().length')) {
      await page.run('document.querySelector("#go-morning").click()');
      await look('만기일 아침 ');
    }
  }
} finally {
  await page.close();
  site.close();
}
for (const error of page.errors) problems.add(`스크립트 오류: ${error}`);
for (const problem of problems) console.log(problem);
console.log(`${paths.length + 1}쪽을 너비 ${WIDTHS.join('·')}px로 점검: 문제 ${problems.size}개`);
process.exitCode = problems.size ? 1 : 0;
