// README에 넣을 휴대폰 화면을 찍는다: npm run phone:shots
// 공시 데이터는 저장하지 않으므로(약관 제9조) 실제 화면을 찍어 저장소에 두지 않는다. 임시 폴더에서 지어낸 은행과 금리로 같은 화면을 만들어 찍는다.
// 여기 있는 값은 그림에만 쓰고, 서비스 화면은 GenRank와 금감원에서 받은 값으로 만든다.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openChrome, serve } from './chrome.ts';

const WEEK = '2026-12-20';
const BANKS = [
  { co: '0000001', code: 'A1', bank: '가나은행', product: '하늘예금', base: 2.6, max: 3.0, conditions: '① 첫거래 고객 : 0.30%p\n② 마케팅 동의 : 0.10%p' },
  { co: '0000002', code: 'B1', bank: '다라저축은행', product: '바다정기예금', base: 2.95, max: 2.95, conditions: '없음' },
  { co: '0000003', code: 'C1', bank: '마바은행', product: '들판예금', base: 2.7, max: 2.9, conditions: '① 비대면 가입 : 0.20%p' },
];
const MODELS = ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'serpapi/naver-ai-mode'];
/** 주마다 AI가 말한 최고금리 */
const SAID = [[2.7], [2.7, 2.8], [2.8], [2.8, 2.9], [2.9, 2.9], [2.9, 3.0], [3.0, 3.0]];

const [mine] = BANKS;
const weekAt = (n: number) => new Date(Date.parse(WEEK) - (SAID.length - n) * 7 * 86_400_000).toISOString().slice(0, 10);
const history = SAID.flatMap((rates, n) =>
  rates.map((pct, m) => ({
    week: weekAt(n), model: MODELS[m], type: '예금', fin_co_no: mine.co, fin_prdt_cd: mine.code, rates: [{ kind: '최고', pct }], asOf: m ? null : '12월 자료', quote: '',
  })),
);
const answers = {
  week: WEEK,
  question: { slug: 'sample', text: '예금 금리 높은 은행 추천해 줘', url: 'https://www.genrank.com' },
  items: [
    { model: MODELS[0], bank: mine.bank, product: mine.product, type: '예금', months: 12, asOf: '2026년 12월 자료', rates: [{ kind: '최고', pct: 3.2 }], quote: '가나은행 하늘예금이 최고 3.20%입니다.', sources: [] },
  ],
};
const matches = BANKS.map((b) => ({ bank: b.bank, product: b.product, type: '예금', status: '같음', fin_co_no: b.co, fin_prdt_cd: b.code, note: '' }));
const official = {
  result: {
    err_cd: '000',
    max_page_no: 1,
    baseList: BANKS.map((b) => ({ dcls_month: '202612', fin_co_no: b.co, fin_prdt_cd: b.code, kor_co_nm: b.bank, fin_prdt_nm: b.product, spcl_cnd: b.conditions, max_limit: null, join_member: '', join_deny: '1' })),
    optionList: BANKS.map((b) => ({ fin_co_no: b.co, fin_prdt_cd: b.code, save_trm: '12', intr_rate: b.base, intr_rate2: b.max, intr_rate_type_nm: '단리' })),
  },
};
const none = { result: { ...official.result, baseList: [], optionList: [] } };

const temp = mkdtempSync(join(tmpdir(), 'grate-phone-'));
const put = (path: string, value: unknown) => {
  mkdirSync(join(temp, path, '..'), { recursive: true });
  writeFileSync(join(temp, path), typeof value === 'string' ? value : JSON.stringify(value));
};
try {
  for (const path of ['src', 'scripts', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json', 'data/condition-mentions.json', 'data/bank-pages.json']) cpSync(path, join(temp, path), { recursive: true });
  symlinkSync(resolve('node_modules'), join(temp, 'node_modules'));
  put('data/history.json', history);
  put('data/matches.json', matches);
  put(`data/answers/${WEEK}/financial-banks-transactional-general.json`, answers);
  // 금감원에 요청하는 대신 지어낸 공시를 돌려준다
  put('official.mjs', `const reply = ${JSON.stringify({ official, none })};
globalThis.fetch = async (url) => Response.json(/depositProductsSearch.*topFinGrpNo=020000/.test(url) ? reply.official : reply.none);`);
  execFileSync(process.execPath, ['--import', './official.mjs', 'node_modules/astro/bin/astro.mjs', 'build'], {
    cwd: temp, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, FINLIFE_API_KEY: 'sample' },
  });

  const site = await serve(join(temp, 'dist'));
  const page = await openChrome();
  const out = 'docs/images';
  mkdirSync(out, { recursive: true });
  const shoot = async (name: string, width: number, top?: string) => {
    await page.size(width, 780);
    await page.run(`scrollTo(0, ${top ? `document.querySelector('${top}').getBoundingClientRect().top + scrollY - 12` : 0})`);
    await page.run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    writeFileSync(`${out}/${name}.png`, await page.screenshot());
  };
  try {
    await page.size(390, 780);
    await page.go(site.url);
    await page.calm();
    await page.run(`document.querySelector('#go-morning').click()`);
    await shoot('phone-1-morning', 390);
    await shoot('phone-5-narrow', 320);
    await page.run(`document.querySelector('#morning-why').click()`);
    await page.run('new Promise((r) => setTimeout(r, 300))');
    await shoot('phone-2-receipts', 390, 'article:not([hidden]) h2');
    await shoot('phone-3-history', 390, 'article:not([hidden]) .why');
    await page.run(`document.querySelector('[name="chip"]').click()`);
    await shoot('phone-4-conditions', 390, '#next');
  } finally {
    await page.close();
    site.close();
  }
  console.log(`그림 5개를 ${out}/에 만들었어요`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
