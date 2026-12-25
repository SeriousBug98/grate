// AI가 말한 상품을 공시 상품과 잇는 매칭표(data/matches.json)를 만들고 확인할 때 쓴다.
// 어느 상품인지는 사람이 정한다. 여기서는 후보를 찾고 표가 공시와 맞는지만 본다.
import type { Product } from '../src/lib/finlife.ts';
import type { Item } from './extract.ts';

export type Match = {
  bank: string;
  product: string;
  type: '예금' | '적금';
  status: '같음' | '비슷함' | '없음';
  fin_co_no: string | null;
  fin_prdt_cd: string | null;
  note: string;
};
type Named = Pick<Item, 'bank' | 'product' | 'type'>;

/** AI가 부르는 이름과 공시의 회사 이름이 다른 곳 */
const COMPANY: Record<string, string> = {
  SC제일은행: '한국스탠다드차타드은행',
  KDB산업은행: '한국산업은행',
  산업은행: '한국산업은행',
  IBK기업은행: '중소기업은행',
  기업은행: '중소기업은행',
  KB국민은행: '국민은행',
  NH농협은행: '농협은행',
  Sh수협은행: '수협은행',
  iM뱅크: '아이엠뱅크',
};

const same = (a: Named | Match, b: Named | Match) => a.bank === b.bank && a.product === b.product && a.type === b.type;
const company = (s: string) => s.replace(/주식회사|\s/g, '');
const pairs = (s: string) => {
  const t = s.replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase();
  return new Set([...t].slice(1).map((c, i) => t[i] + c));
};

/** 매칭표에 아직 없는 상품. 상품명이 없거나 예금·적금이 아니면 매칭하지 않는다. */
export function unmatched<T extends Named>(items: T[], matches: Match[]): T[] {
  return items.filter(
    (i, n) => i.product && i.type !== '기타' && !matches.some((m) => same(i, m)) && items.findIndex((o) => same(i, o)) === n,
  );
}

/** 같은 회사, 같은 종류의 공시 상품을 이름이 비슷한 순서로 돌려준다. */
export function candidates(item: Named, products: Product[]): Product[] {
  const target = company(COMPANY[item.bank] ?? item.bank);
  const want = pairs(item.product ?? '');
  const score = (p: Product) => {
    const has = pairs(p.name);
    return (2 * [...want].filter((x) => has.has(x)).length) / (want.size + has.size);
  };
  return products
    .filter((p) => p.type === item.type && company(p.company) === target)
    .sort((a, b) => score(b) - score(a));
}

/** 매칭표가 지금 공시와 맞는지 확인한다. 문제가 없으면 빈 배열. */
export function checkMatches(matches: Match[], products: Product[]): string[] {
  return matches.flatMap((m, n) => {
    const name = `${m.bank} ${m.product}`;
    const code = m.fin_co_no && m.fin_prdt_cd;
    if (matches.findIndex((o) => same(m, o)) !== n) return [`${name}: 두 번 적혀 있음`];
    if (m.status === '없음') return code ? [`${name}: "없음"인데 코드가 있음`] : [];
    if (!code) return [`${name}: "${m.status}"인데 코드가 비어 있음`];
    const found = products.some((p) => p.type === m.type && p.finCoNo === m.fin_co_no && p.finPrdtCd === m.fin_prdt_cd);
    return found ? [] : [`${name}: 공시에 없는 코드`];
  });
}
