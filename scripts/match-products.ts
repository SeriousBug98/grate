// 매칭표 확인: npm run match -- 2026-12-20
// data/matches.json을 지금 공시와 비교하고, 그 주에 새로 나온 상품의 후보를 보여 준다.
// 공시는 메모리에서만 쓰고 저장하지 않는다.
import { readFileSync } from 'node:fs';
import { fetchProducts } from '../src/lib/finlife.ts';
import { candidates, checkMatches, unmatched, type Match } from './match.ts';

const week = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(week ?? '')) throw new Error('주를 적어 주세요. 예: npm run match -- 2026-12-20');
process.loadEnvFile('.env');
const apiKey = process.env.FINLIFE_API_KEY;
if (!apiKey) throw new Error('.env에 FINLIFE_API_KEY가 없습니다');

const { items } = JSON.parse(readFileSync(`data/answers/${week}/financial-banks-transactional-general.json`, 'utf8'));
const matches: Match[] = JSON.parse(readFileSync('data/matches.json', 'utf8'));
const products = await fetchProducts({ fetch, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), apiKey });

const problems = checkMatches(matches, products);
const rest = unmatched(items, matches);
console.log(`공시 ${products.length}개, 매칭표 ${matches.length}줄, 문제 ${problems.length}개, 새 상품 ${rest.length}개`);
for (const p of problems) console.log(`  문제: ${p}`);
for (const item of rest) {
  console.log(`  새 상품: [${item.type}] ${item.bank} ${item.product}`);
  for (const p of candidates(item, products).slice(0, 5)) {
    console.log(`    후보: ${p.name.replace(/\s+/g, ' ')} (${p.finCoNo}, ${p.finPrdtCd})`);
  }
}
if (problems.length || rest.length) process.exitCode = 1;
