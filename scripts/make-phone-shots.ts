// README에 넣을 휴대폰 화면을 찍는다: npm run phone:shots
// 공시 데이터는 저장하지 않으므로(약관 제9조) 실제 화면을 찍어 저장소에 두지 않는다. 임시 폴더에서 지어낸 은행과 금리로 같은 화면을 만들어 찍는다.
// 여기 있는 값은 그림에만 쓰고, 서비스 화면은 GenRank와 금감원에서 받은 값으로 만든다.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openChrome, serve } from './chrome.ts';

const WEEK = '2026-12-27';
const SYLLABLES = [...'가나다라마바사아자차카타파하거너더러머버서어저처'];
/** 지어낸 은행. 앞에서부터 금리가 낮아진다 */
const BANKS = SYLLABLES.map((s, n) => ({
  co: String(n + 1).padStart(7, '0'),
  code: 'A1',
  bank: `${s}${SYLLABLES[(n * 7 + 3) % SYLLABLES.length]}${n % 4 ? '저축은행' : '은행'}`,
  product: ['하늘 정기예금', 'e-바다예금', '들판 회전예금'][n % 3],
  base: Math.round((3.3 - Math.floor(n / 3) * 0.05) * 100) / 100,
  bonus: n % 5 === 4 ? 0.3 : 0,
}));
const mine = BANKS[4];
const MODELS = ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'serpapi/naver-ai-mode'];
/** 주마다 AI가 말한 최고금리 */
const SAID = [[3.2], [3.2, 3.3], [3.3], [3.3, 3.4], [3.4, 3.4], [3.4, 3.55], [3.55, 3.55]];

const weekAt = (n: number) => new Date(Date.parse(WEEK) - (SAID.length - n) * 7 * 86_400_000).toISOString().slice(0, 10);
const history = SAID.flatMap((rates, n) =>
  rates.map((pct, m) => ({
    week: weekAt(n), model: MODELS[m], type: '예금', fin_co_no: mine.co, fin_prdt_cd: mine.code, rates: [{ kind: '최고', pct }], asOf: m ? null : '12월 자료', quote: '',
  })),
);
const said = (b: (typeof BANKS)[number], model: string, pct: number) => ({
  model, bank: b.bank, product: b.product, type: '예금', months: 12, asOf: '2026년 12월 자료', rates: [{ kind: '최고', pct }], quote: `${b.bank} ${b.product}이 최고 ${pct.toFixed(2)}%입니다.`, sources: [],
});
const answers = {
  week: WEEK,
  question: { slug: 'sample', text: '예적금 금리 높은 은행 추천해 줘', url: 'https://www.genrank.com' },
  items: [said(mine, MODELS[0], 3.65), said(mine, MODELS[1], 3.55), said(BANKS[7], MODELS[0], 3.2), said(BANKS[9], MODELS[1], BANKS[9].base + BANKS[9].bonus), said(BANKS[12], MODELS[2], BANKS[12].base)],
};
const named = { weeks: [{ week: WEEK, answers: 3, banks: [...new Set(answers.items.map((i) => i.bank))] }] };
const matches = BANKS.map((b) => ({ bank: b.bank, product: b.product, type: '예금', status: '같음', fin_co_no: b.co, fin_prdt_cd: b.code, note: '' }));
const official = {
  result: {
    err_cd: '000',
    max_page_no: 1,
    baseList: BANKS.map((b) => ({
      dcls_month: '202612', fin_co_no: b.co, fin_prdt_cd: b.code, kor_co_nm: b.bank, fin_prdt_nm: b.product, join_way: '인터넷,스마트폰',
      spcl_cnd: b.bonus ? `① 첫거래 고객 : ${b.bonus.toFixed(2)}%p` : '없음', max_limit: null, join_member: '', join_deny: '1',
    })),
    optionList: BANKS.map((b) => ({ fin_co_no: b.co, fin_prdt_cd: b.code, save_trm: '12', intr_rate: b.base, intr_rate2: Math.round((b.base + b.bonus) * 100) / 100, intr_rate_type_nm: '단리' })),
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
  put('data/named-banks.json', named);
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
  const shoot = async (name: string, width: number) => {
    await page.size(width, 780);
    await page.run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    writeFileSync(`${out}/${name}.png`, await page.screenshot());
  };
  const click = (selector: string) => page.run(`document.querySelector('${selector}').click()`);
  try {
    await page.calm();
    await page.size(390, 780);
    await page.go(site.url);
    await shoot('phone-1-home', 390);
    await page.go(`${site.url}/deposits/`);
    await click('[data-chip="첫 거래"]');
    await shoot('phone-2-list', 390);
    await page.go(`${site.url}/deposit/${mine.co}-${mine.code.toLowerCase()}/`);
    await shoot('phone-3-detail', 390);
    await shoot('phone-5-narrow', 320);
    await page.go(`${site.url}/ai/`);
    await shoot('phone-4-ai', 390);
  } finally {
    await page.close();
    site.close();
  }
  console.log(`그림 5개를 ${out}/에 만들었어요`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
