// 가장 최근 주의 AI 답을 지금 공시로 판정한다. 빌드할 때 한 번 실행되고 결과는 저장하지 않는다.
import { FINLIFE_API_KEY } from 'astro:env/server';
import matches from '../../data/matches.json';
import type { Item } from '../../scripts/extract.ts';
import { fetchProducts, type Product } from './finlife.ts';
import { judge, type Judgement } from './judge.ts';

type Answers = { week: string; question: { slug: string; text: string; url: string }; items: Item[] };
export type Judged = { item: Item; judgement: Judgement };

const files = import.meta.glob<Answers>('../../data/answers/*/financial-banks-transactional-general.json', { eager: true, import: 'default' });

// 개발 서버에서 새로 고칠 때마다 금감원에 다시 요청하지 않게 한 번 받은 것을 쓴다
const cache = globalThis as { finlife?: Promise<Product[]> };

export async function loadWeek() {
  const latest = files[Object.keys(files).sort().at(-1)!];
  cache.finlife ??= fetchProducts({
    fetch,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    apiKey: FINLIFE_API_KEY,
  });
  const products = await cache.finlife;
  const judged: Judged[] = latest.items.map((item) => ({ item, judgement: judge(item, matches as Parameters<typeof judge>[1], products) }));
  return { week: latest.week, question: latest.question, judged, products, checkedAt: new Date() };
}
