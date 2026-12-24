// 화면에 보여 줄 비교 상품과 설명 문장을 만든다.
import type { Option, Product } from './finlife.ts';
import type { Judgement } from './judge.ts';

export const pct = (n: number) => `${n.toFixed(2)}%`;
export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;

export type Offer = { product: Product; option: Option };

/** 같은 기간에 기본금리가 더 높은 예금. 같은 은행 1개, 다른 은행 2개(은행마다 하나). */
export function higherDeposits(mine: Product, option: Option, products: Product[]): { sameBank: Offer | null; others: Offer[] } {
  const offers = products
    .filter((p) => p.type === '예금')
    .flatMap((product) => product.options.map((o) => ({ product, option: o })))
    .filter((x) => x.option.months === option.months && x.option.base !== null && x.option.base > option.base!)
    .sort((a, b) => b.option.base! - a.option.base!);
  const best = offers.filter((x, i) => offers.findIndex((o) => o.product.finCoNo === x.product.finCoNo) === i);
  return {
    sameBank: best.find((x) => x.product.finCoNo === mine.finCoNo) ?? null,
    others: best.filter((x) => x.product.finCoNo !== mine.finCoNo).slice(0, 2),
  };
}

/** "왜 다른가요?"에 쓰는 설명. 확인하지 못한 이유는 단정하지 않는다. */
export function explain(j: Extract<Judgement, { ai: unknown }>, asOf: string | null): string {
  const { base, max } = j.option;
  if (j.verdict === '최고금리만 말함') {
    return `${pct(max!)}는 우대조건을 모두 채워야 받는 최고금리예요. 조건 없이 받는 기본금리는 ${pct(base!)}예요.`;
  }
  if (j.verdict === '공시와 같음') {
    return `AI가 말한 금리와 지금 공시가 같아요.${max! > base! ? ` 우대조건을 모두 채우면 ${pct(max!)}까지 받아요.` : ''}`;
  }
  const now = max! > base! ? `지금 공시는 기본 ${pct(base!)}, 최고 ${pct(max!)}예요.` : `지금 공시는 ${pct(base!)}예요.`;
  return asOf
    ? `AI 답에는 "${asOf}"이라고 적혀 있어요. ${now} 그 뒤에 금리가 바뀌었을 수도 있어요.`.replace(/(자료)"이라고/, '$1"라고')
    : `${now} AI 답에 자료 날짜가 없어서 왜 다른지는 확인하지 못했어요.`;
}

/** AI 답 인용문을 화면에서 읽기 좋게 다듬는다. 낱말은 바꾸지 않는다. */
export function readable(quote: string): string {
  return quote
    .replace(/\(\[[^\]]*\]\([^)]*\)\)/g, '')
    .replace(/\[[\d, ]+\]/g, '')
    .replace(/\*\*|_X\w+_\d+/g, '')
    .replace(/^\s*\||\|\s*$/g, '')
    .replace(/\s*\|\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
}
