// AI 답에 적힌 은행과 상품을 공시와 잇는다. 하나로 정해지지 않으면 잇지 않고 후보를 돌려준다.
import type { Product } from './finlife.ts';

type Said = { bank: string; product: string | null; type: '예금' | '적금' | '기타' };
type Named = Pick<Product, 'type' | 'company' | 'name'>;

const LETTERS = '에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 제트'.split(' ');
/** "OK" → "오케이". 공시에는 "디비저축은행"과 "HB저축은행"처럼 두 가지 표기가 섞여 있다 */
const spell = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => LETTERS[c.charCodeAt(0) - 65]);

/** 흔히 부르는 이름이 공시의 회사 이름과 다른 곳 */
const COMPANY: Record<string, string> = Object.fromEntries(
  [
    ['SC제일', '한국스탠다드차타드'],
    ['SC', '한국스탠다드차타드'],
    ['한국SC', '한국스탠다드차타드'],
    ['iM', '아이엠뱅크'],
    ['대구', '아이엠뱅크'],
    ['DGB대구', '아이엠뱅크'],
    ['JB전북', '전북'],
    ['KDB산업', '한국산업'],
    ['산업', '한국산업'],
    ['IBK기업', '중소기업'],
    ['기업', '중소기업'],
    ['KB국민', '국민'],
    ['NH농협', '농협'],
    ['Sh수협', '수협'],
    ['BNK부산', '부산'],
    ['BNK경남', '경남'],
    ['SBI저축', '교보SBI저축'],
  ].map(([called, listed]) => [spell(called), spell(listed)]),
);

/** 은행을 견줄 때 쓰는 이름. 표기가 달라도 같은 은행이면 같다 */
export function bankKey(name: string): string {
  const key = spell(name.replace(/주식회사|\(주\)|㈜|\s/g, ''))
    .replace('상호저축', '저축')
    .replace(/은행$/, '');
  return COMPANY[key] ?? key;
}

const bare = (s: string) => s.toLowerCase().replace(/[^가-힣a-z0-9]/g, '');
/** 상품을 견줄 때 쓰는 이름. 앞에 붙은 은행 이름, 빈칸, 기호를 뺀다 */
function productKey(name: string, bank: string): string {
  let key = bare(name);
  for (const prefix of [bare(bank), bankKey(bank)]) if (key.startsWith(prefix) && key.length > prefix.length + 1) key = key.slice(prefix.length);
  return key;
}

const pairs = (s: string) => new Set([...s].slice(1).map((c, i) => s[i] + c));
function likeness(a: string, b: string): number {
  const [x, y] = [pairs(a), pairs(b)];
  return (2 * [...x].filter((p) => y.has(p)).length) / (x.size + y.size || 1);
}

/** @param products 그 은행의 공시 상품 */
export function link<T extends Named>(said: Said, products: T[]): { product: T | null; candidates: T[] } {
  if (!said.product) return { product: null, candidates: [] };
  const want = productKey(said.product, said.bank);
  const keyed = products.map((p) => ({ p, key: productKey(p.name, p.company) }));
  const sameType = keyed.filter(({ p }) => p.type === said.type);
  const equal = sameType.filter(({ key }) => key === want);
  const inside = want.length < 4 ? [] : sameType.filter(({ key }) => key.length >= 4 && (key.includes(want) || want.includes(key)));
  const only = equal.length === 1 ? equal : inside;
  if (only.length === 1) return { product: only[0].p, candidates: [] };
  const candidates = keyed
    .map(({ p, key }) => ({ p, score: likeness(want, key) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => Number(b.p.type === said.type) - Number(a.p.type === said.type) || b.score - a.score)
    .slice(0, 3)
    .map(({ p }) => p);
  return { product: null, candidates };
}
