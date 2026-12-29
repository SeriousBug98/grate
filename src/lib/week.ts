// 가장 최근 주의 AI 답을 지금 공시로 판정한다. 빌드할 때 한 번 실행되고 결과는 저장하지 않는다.
import { FINLIFE_API_KEY } from 'astro:env/server';
import past from '../../data/history.json';
import matches from '../../data/matches.json';
import namedBanks from '../../data/named-banks.json';
import type { Item } from '../../scripts/extract.ts';
import { readBonuses } from './conditions.ts';
import { fetchProducts, type Option, type Product } from './finlife.ts';
import { aiName, fullName, productPath } from './address.ts';
import { bestByBank, findable, startRate } from './find.ts';
import { summarize, type Said } from './history.ts';
import { currentOption, judge, pickOption, type Judgement } from './judge.ts';
import { namedIn, namesOf } from './named.ts';
import type { Offer } from './offers.ts';
import { farthest, groupSaid } from './said.ts';

type Answers = { week: string; question: { slug: string; text: string; url: string }; items: Item[] };
export type Judged = { item: Item; judgement: Judgement };
type Key = Pick<Product, 'type' | 'finCoNo' | 'finPrdtCd'>;
/** 상품 페이지 하나에 담을 것. 지금 공시에 금리가 없으면 now가 null */
export type Detail = {
  key: Key;
  path: string;
  name: string;
  now: { product: Product; option: Option; offer: Offer } | null;
  /** 매칭표에 있는, AI 답에 한 번이라도 나온 상품인지 */
  tracked: boolean;
};
/** 찾기에서 보는 기간 */
const MONTHS = 12;
/** 목록을 처음 열 때 적어도 보여 줄 은행 수 */
const BANKS = 20;

const files = import.meta.glob<Answers>('../../data/answers/*/financial-banks-transactional-general.json', { eager: true, import: 'default' });

// 개발 서버에서 새로 고칠 때마다 금감원에 다시 요청하지 않게 한 번 받은 것을 쓴다
const cache = globalThis as { finlife?: Promise<Product[]> };

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** 공시의 회사 이름을 흔히 부르는 이름으로 바꾼다 */
const companyName = (s: string) => (s === '한국스탠다드차타드은행' ? 'SC제일은행' : s.replace(/주식회사/, '').trim());
const offerId = (p: Omit<Key, 'type'>) => `${p.finCoNo}-${p.finPrdtCd}`;
const productName = (p: Product) => fullName(companyName(p.company), oneLine(p.name));

const named = namedIn(namedBanks.weeks);
const lastNamed = namedBanks.weeks.reduce((a, b) => (b.week > a.week ? b : a));

/** 고른 조건으로 계산할 때 쓰는 모양으로 바꾼다. 적금의 조건은 읽지 않는다. */
function offerOf(p: Product, option: Option): Offer {
  const [base, max] = [option.base!, option.max!];
  return {
    id: offerId(p),
    bank: p.finCoNo,
    company: companyName(p.company),
    name: oneLine(p.name),
    base,
    max,
    bonuses: p.type === '예금' ? readBonuses(p.conditions, { months: option.months, base, max }) : null,
    limit: p.limit,
    members: p.restricted ? oneLine(p.members) : null,
    path: productPath(p),
    named: named(p.company),
  };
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

  const said = sayings();
  const saidOf = (key: Key) => said.get(`${key.type}/${offerId(key)}`) ?? [];
  // 12개월에 누구나 드는 예금은 모두 페이지로 만든다. 달력에 담은 주소를 1년 뒤에도 열 수 있게 하려는 것이다
  const details = new Map<string, Detail>();
  for (const product of products) {
    const option = product.type === '예금' && !product.restricted ? pickOption(product, MONTHS) : undefined;
    if (!option || option.base === null || option.max === null) continue;
    const path = productPath(product);
    details.set(path, { key: product, path, name: productName(product), now: { product, option, offer: offerOf(product, option) }, tracked: false });
  }
  const offers = [...details.values()].map(({ now }) => now!.offer);
  // 이번 주 답이나 지금 공시에서 빠져도 주소가 사라지지 않게, 매칭표의 모든 상품도 페이지로 만든다
  for (const m of matches) {
    if (!m.fin_co_no || !m.fin_prdt_cd) continue;
    const key = { type: m.type, finCoNo: m.fin_co_no, finPrdtCd: m.fin_prdt_cd } as Key;
    const path = productPath(key);
    if (!saidOf(key).length || details.get(path)?.tracked) continue;
    const product = products.find((p) => p.type === key.type && offerId(p) === offerId(key));
    const option = product && currentOption(product);
    details.set(path, {
      key,
      path,
      name: product ? productName(product) : fullName(m.bank, m.product),
      now: product && option ? { product, option, offer: offerOf(product, option) } : null,
      tracked: true,
    });
  }
  const group = (type: (t: Item['type']) => boolean) =>
    groupSaid(
      judged.filter(({ item }) => type(item.type)).map(({ item, judgement }) => ({ ...item, ai: aiName(item.model), judgement })),
      (path) => details.get(path)!.name,
    );
  const plain = bestByBank(offers, []);
  const far = farthest(judged.filter(({ item }) => item.type === '예금'));
  return {
    week: latest.week,
    question: latest.question,
    /** 이번 주에 나온 예금과 그 밖의 상품 */
    said: { deposits: group((t) => t === '예금'), others: group((t) => t !== '예금') },
    /** 그 상품을 말한 이번 주의 답 */
    answersOf: (path: string) => judged.flatMap(({ item, judgement: j }) => ('ai' in j && productPath(j.product) === path ? [{ item, j }] : [])),
    details: [...details.values()],
    /** 목록에 나올 수 있는 예금과, 고를 수 있는 금리의 처음 값과 가장 낮은 값 */
    find: { offers: findable(offers), start: startRate(plain, BANKS)!, low: startRate(plain, Infinity)! },
    products,
    namedWeeks: namedBanks.weeks.length,
    /** 이번 주 답의 수와, 답에 이름이 나온 곳 */
    namedNow: { answers: lastNamed.answers, banks: namesOf(lastNamed.banks) },
    /** 이번 주에 예금 금리를 지금 공시와 가장 다르게 말한 답 */
    far: far && 'ai' in far.judgement ? { item: far.item, j: far.judgement, name: details.get(productPath(far.judgement.product))!.name } : null,
    historyOf: (key: Key) => summarize(saidOf(key)),
    saidOf,
    totalWeeks: new Set([...said.values()].flat().map((s) => s.week)).size,
    checkedAt: new Date(),
  };
}
export type Week = Awaited<ReturnType<typeof loadWeek>>;
