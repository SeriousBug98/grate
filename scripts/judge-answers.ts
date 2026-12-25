// 판정 미리 보기: npm run judge -- 2026-12-20
// 그 주의 AI 답을 지금 공시와 비교해 화면에만 보여 준다. 공시와 판정은 저장하지 않는다.
import { readFileSync } from 'node:fs';
import { fetchProducts } from '../src/lib/finlife.ts';
import { judge } from '../src/lib/judge.ts';
import type { Item } from './extract.ts';

const week = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(week ?? '')) throw new Error('주를 적어 주세요. 예: npm run judge -- 2026-12-20');
process.loadEnvFile('.env');
const apiKey = process.env.FINLIFE_API_KEY;
if (!apiKey) throw new Error('.env에 FINLIFE_API_KEY가 없습니다');

const items: Item[] = JSON.parse(readFileSync(`data/answers/${week}/financial-banks-transactional-general.json`, 'utf8')).items;
const matches = JSON.parse(readFileSync('data/matches.json', 'utf8'));
const products = await fetchProducts({ fetch, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), apiKey });

const counts: Record<string, number> = {};
for (const item of items) {
  const j = judge(item, matches, products);
  counts[j.verdict] = (counts[j.verdict] ?? 0) + 1;
  const rates = 'ai' in j ? ` | AI ${j.ai.kind} ${j.ai.pct} → 공시 ${j.official.kind} ${j.official.pct} (${j.option.months}개월)` : '';
  console.log(`${j.verdict} | ${item.model} | ${item.bank} ${item.product ?? ''}${rates}`);
}
console.log(counts);
