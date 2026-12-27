// 상품마다 공유 그림을 만든다: npm run og
// 매칭표에 새 상품이 생기면 실행하고, 나온 그림을 함께 커밋한다. 크롬이 필요하다 (다른 곳에 있으면 CHROME에 경로를 적는다)
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { ogImages } from '../src/lib/og.ts';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const template = readFileSync('scripts/og.html', 'utf8');
const images = ogImages(JSON.parse(readFileSync('data/matches.json', 'utf8')));
const temp = mkdtempSync(join(tmpdir(), 'grate-og-'));
/** "e-그린"이 붙임표 뒤에서 줄이 나뉘지 않게 한다 */
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/-/g, '-&#8288;');

const queue = [...images.entries()];
async function work() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [n, { path, name }] = next;
    const page = join(temp, `${n}.html`);
    const out = resolve(`public${path}`);
    const html = template.replace(/<h1>.*<\/h1>/, () => `<h1 class="product">${escape(name)}</h1><p class="ask">AI가 말한 그 금리,<br>지금도 맞나요?</p>`);
    if (html === template) throw new Error('scripts/og.html에서 제목 자리를 찾지 못했어요');
    writeFileSync(page, html);
    mkdirSync(dirname(out), { recursive: true });
    await promisify(execFile)(chrome, [
      '--headless=new', '--hide-scrollbars', '--window-size=1200,630', `--user-data-dir=${join(temp, `chrome-${n}`)}`, `--screenshot=${out}`, `file://${page}`,
    ]);
  }
}
try {
  await Promise.all([work(), work(), work(), work()]);
  console.log(`그림 ${images.length}개를 public/og/에 만들었어요`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
