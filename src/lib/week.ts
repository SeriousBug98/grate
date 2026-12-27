// 가장 최근 주의 AI 답을 지금 공시로 판정한다. 빌드할 때 한 번 실행되고 결과는 저장하지 않는다.
import { FINLIFE_API_KEY } from 'astro:env/server';
import past from '../../data/history.json';
import matches from '../../data/matches.json';
import type { Item } from '../../scripts/extract.ts';
import { readBonuses } from './conditions.ts';
import { fetchProducts, type Product } from './finlife.ts';
import { summarize, type Said } from './history.ts';
import { judge, pickOption, type Judgement } from './judge.ts';
import { neededOffers, type Offer } from './offers.ts';

type Answers = { week: string; question: { slug: string; text: string; url: string }; items: Item[] };
export type Judged = { item: Item; judgement: Judgement };

const files = import.meta.glob<Answers>('../../data/answers/*/financial-banks-transactional-general.json', { eager: true, import: 'default' });

// 개발 서버에서 새로 고칠 때마다 금감원에 다시 요청하지 않게 한 번 받은 것을 쓴다
const cache = globalThis as { finlife?: Promise<Product[]> };

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** 공시의 회사 이름을 흔히 부르는 이름으로 바꾼다 */
const companyName = (s: string) => (s === '한국스탠다드차타드은행' ? 'SC제일은행' : s.replace(/주식회사/, '').trim());
export const offerId = (p: Product) => `${p.finCoNo}-${p.finPrdtCd}`;

/** 그 기간의 모든 예금을 조건 비교에 쓸 모양으로 바꾼다. */
function depositOffers(products: Product[], months: number): Offer[] {
  return products.flatMap((p) => {
    const option = p.type === '예금' ? pickOption(p, months) : undefined;
    if (!option || option.base === null || option.max === null) return [];
    const { base, max } = option;
    return {
      id: offerId(p),
      bank: p.finCoNo,
      company: companyName(p.company),
      name: oneLine(p.name),
      base,
      max,
      bonuses: readBonuses(p.conditions, { months, base, max }),
      limit: p.limit,
      members: p.restricted ? oneLine(p.members) : null,
    };
  });
}

/** 상품마다 AI들이 말해 온 금리. 손으로 확인한 지난 기록에 data/answers/의 모든 주를 더한다. */
function sayings(): Map<string, Said[]> {
  const byProduct = new Map<string, Said[]>();
  const add = (type: string, coNo: string, code: string, said: Said) => {
    const key = `${type}/${coNo}-${code}`;
    byProduct.set(key, [...(byProduct.get(key) ?? []), said]);
  };
  for (const h of past) add(h.type, h.fin_co_no, h.fin_prdt_cd, h as Said);
  for (const { week, items } of Object.values(files)) {
    for (const item of items) {
      const m = matches.find((x) => x.bank === item.bank && x.product === item.product && x.type === item.type);
      if (m?.fin_co_no && m.fin_prdt_cd) add(m.type, m.fin_co_no, m.fin_prdt_cd, { week, model: item.model, rates: item.rates, asOf: item.asOf });
    }
  }
  return byProduct;
}

export async function loadWeek() {
  const latest = files[Object.keys(files).sort().at(-1)!];
  cache.finlife ??= fetchProducts({
    fetch,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    apiKey: FINLIFE_API_KEY,
  });
  const products = await cache.finlife;
  const judged: Judged[] = latest.items.map((item) => ({ item, judgement: judge(item, matches as Parameters<typeof judge>[1], products) }));
  // 기간마다, 화면에 나올 수 있는 예금만 브라우저로 보낸다
  const offers: Record<number, Offer[]> = {};
  const deposits = judged.flatMap(({ judgement: j }) => ('option' in j && j.product.type === '예금' ? [j] : []));
  for (const months of new Set(deposits.map((j) => j.option.months))) {
    const all = depositOffers(products, months);
    const mine = new Set(deposits.filter((j) => j.option.months === months).map((j) => offerId(j.product)));
    offers[months] = neededOffers(all.filter((o) => mine.has(o.id)), all);
  }
  const said = sayings();
  const historyOf = (p: Product) => summarize(said.get(`${p.type}/${offerId(p)}`) ?? []);
  const totalWeeks = new Set([...said.values()].flat().map((s) => s.week)).size;
  return { historyOf, totalWeeks, offers, week: latest.week, question: latest.question, judged, products, checkedAt: new Date() };
}
