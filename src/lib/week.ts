// 가장 최근 주의 AI 답을 지금 공시로 판정한다. 빌드할 때 한 번 실행되고 결과는 저장하지 않는다.
import { FINLIFE_API_KEY } from 'astro:env/server';
import past from '../../data/history.json';
import matches from '../../data/matches.json';
import type { Item } from '../../scripts/extract.ts';
import { readBonuses } from './conditions.ts';
import { fetchProducts, type Option, type Product } from './finlife.ts';
import { summarize, type Said } from './history.ts';
import { aiOf, fullName, productPath } from './address.ts';
import { judge, pickOption, type Judgement } from './judge.ts';
import { neededOffers, type Offer } from './offers.ts';

type Answers = { week: string; question: { slug: string; text: string; url: string }; items: Item[] };
export type Judged = { item: Item; judgement: Judgement };
type Compared = Extract<Judgement, { ai: unknown }>;
/** 화면에 나란히 놓을 수 있는 AI 답 하나. by는 AI 이름의 주소 조각 */
export type Row = { id: string; item: Item; j: Compared; path: string; by: string };
export const ORDER = ['공시와 다름', '최고금리만 말함', '공시와 같음'] as const;

const files = import.meta.glob<Answers>('../../data/answers/*/financial-banks-transactional-general.json', { eager: true, import: 'default' });

// 개발 서버에서 새로 고칠 때마다 금감원에 다시 요청하지 않게 한 번 받은 것을 쓴다
const cache = globalThis as { finlife?: Promise<Product[]> };

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** 공시의 회사 이름을 흔히 부르는 이름으로 바꾼다 */
const companyName = (s: string) => (s === '한국스탠다드차타드은행' ? 'SC제일은행' : s.replace(/주식회사/, '').trim());
export const offerId = (p: Product) => `${p.finCoNo}-${p.finPrdtCd}`;
export const productName = (p: Product) => fullName(companyName(p.company), oneLine(p.name));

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

const gap = (j: Compared) => Math.abs(j.ai.pct - j.official.pct);
/** 차이가 큰 답부터. 예금을 앞에 둔다: 이자 차이를 금액으로 보여 줄 수 있다 */
function compareRows(judged: Judged[]): Row[] {
  return judged
    .flatMap(({ item, judgement }) => ('ai' in judgement ? [{ item, j: judgement }] : []))
    .sort(
      (a, b) =>
        ORDER.indexOf(a.j.verdict) - ORDER.indexOf(b.j.verdict) ||
        Number(a.item.type === '적금') - Number(b.item.type === '적금') ||
        gap(b.j) - gap(a.j),
    )
    .map((c, n) => ({ ...c, id: `r${n}`, path: productPath(c.j.product), by: aiOf(c.item.model).slug }));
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

  /** 기간마다, 고른 상품의 비교에 나올 수 있는 예금만 추린다. 브라우저로 보낼 양을 줄인다. */
  function offersFor(shown: { product: Product; option: Option }[]): Record<number, Offer[]> {
    const deposits = shown.filter(({ product }) => product.type === '예금');
    const offers: Record<number, Offer[]> = {};
    for (const months of new Set(deposits.map((d) => d.option.months))) {
      const all = depositOffers(products, months);
      const mine = new Set(deposits.filter((d) => d.option.months === months).map((d) => offerId(d.product)));
      offers[months] = neededOffers(all.filter((o) => mine.has(o.id)), all);
    }
    return offers;
  }

  const said = sayings();
  const saidOf = (p: Product) => said.get(`${p.type}/${offerId(p)}`) ?? [];
  // AI 답에 한 번이라도 나온 상품. 이번 주에 안 나와도 주소가 사라지지 않게 모두 페이지로 만든다
  const tracked = products.flatMap((product) => {
    const option = pickOption(product, 12);
    return saidOf(product).length && option && option.base !== null && option.max !== null ? [{ product, option }] : [];
  });
  return {
    week: latest.week,
    question: latest.question,
    judged,
    rows: compareRows(judged),
    tracked,
    products,
    offersFor,
    saidOf,
    historyOf: (p: Product) => summarize(saidOf(p)),
    totalWeeks: new Set([...said.values()].flat().map((s) => s.week)).size,
    checkedAt: new Date(),
  };
}
export type Week = Awaited<ReturnType<typeof loadWeek>>;
