// 붙여 넣은 AI 답을 읽고, 상품마다 지금 공시와 견줘 보여 줄 줄을 만든다. 화면을 모른다.
import { extractItems, type Item } from '../../scripts/extract.ts';
import { afterTaxInterestDeposit } from './calc.ts';
import { judge, type Judgement } from './judge.ts';
import { link } from './link.ts';
import type { Listed } from './official.ts';
import { amountText, pct, won } from './screen.ts';

export type Compared = { kind: '견줌'; item: Item; product: Listed; j: Extract<Judgement, { ai: unknown }> };
export type Row = Compared | { kind: '물음'; item: Item; candidates: Listed[] } | { kind: '못 견줌'; item: Item; why: string };

/** 이보다 긴 글은 앞부분만 읽는다 */
export const MAX_LENGTH = 20_000;
/** "여기 없어요"를 골랐을 때 */
export const NONE = 'none';
export const codeOf = (p: Listed) => `${p.type}/${p.finPrdtCd}`;

export function readAnswer(text: string): Item[] {
  const response_text = text.slice(0, MAX_LENGTH).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  return extractItems({ model_id: '', response_text, citations: [] });
}

/**
 * @param products 그 은행의 공시. 공시에 없는 은행이면 undefined
 * @param pick 사람이 고른 상품의 codeOf 값이나 NONE
 */
export function toRow(item: Item, products: Listed[] | undefined, pick?: string): Row {
  if (item.type === '기타') return { kind: '못 견줌', item, why: '증권사 상품이라 은행 예금과 달라요.' };
  if (!products || pick === NONE) return { kind: '못 견줌', item, why: '금감원 목록에서 못 찾았어요. 없는 상품이라는 뜻은 아니에요.' };
  const found = link(item, products);
  const product = pick ? products.find((p) => codeOf(p) === pick) : found.product;
  if (!product) return { kind: '물음', item, candidates: found.candidates };
  const named = { bank: item.bank, product: product.name, type: product.type };
  const j = judge({ ...item, ...named }, [{ ...named, fin_co_no: product.finCoNo, fin_prdt_cd: product.finPrdtCd }], [product]);
  if (!('ai' in j)) return { kind: '못 견줌', item, why: `공시에 이 상품의 ${item.months ?? 12}개월 금리가 없어요.` };
  return { kind: '견줌', item, product, j };
}

/** 상품 한도까지만 넣었을 때의 세후 이자. 예금에만 쓴다 */
export function interestOf({ product, j }: Compared, amount: number) {
  const principal = Math.min(amount, product.limit ?? Infinity);
  const { months } = j.option;
  return { principal, months, ai: afterTaxInterestDeposit(principal, j.ai.pct, months), official: afterTaxInterestDeposit(principal, j.official.pct, months) };
}

/** 목록의 한 줄에 적는 결과 */
export function resultText(row: Compared, amount: number): string {
  const { j, product } = row;
  if (j.verdict === '공시와 같음') return '공시와 같아요.';
  if (j.verdict === '최고금리만 말함') return `${pct(j.ai.pct)}는 우대조건을 모두 채워야 받는 최고금리예요.`;
  const what = j.official.kind === '최고' && j.option.base !== j.option.max ? '공시 최고금리와 달라요.' : '공시와 달라요.';
  if (product.type === '적금') return what;
  const { principal, ai, official } = interestOf(row, amount);
  return `${what} ${amountText(principal)}이면 이자가 ${won(Math.abs(ai - official))} ${official < ai ? '적어요' : '많아요'}.`;
}

export function summaryText(rows: Row[]): string {
  const compared = rows.filter((r) => r.kind === '견줌');
  const wrong = compared.filter((r) => r.j.verdict === '공시와 다름').length;
  if (!compared.length) return '아직 견준 상품이 없어요';
  return wrong ? `${wrong}개가 지금 공시와 달라요` : '공시와 다른 금리는 없어요';
}

/** 적은 금액(만 원)을 원으로 바꾼다. 1만 원부터 100억 원까지가 아니면 null */
export function readAmount(text: string): number | null {
  const man = Number(text.replace(/[,\s]/g, ''));
  return Number.isInteger(man) && man >= 1 && man <= 1_000_000 ? man * 10_000 : null;
}
/** 직접 적은 금리. 1%부터 20%까지가 아니면 null */
export function readRate(text: string): number | null {
  const rate = Number(text.replace(/[%\s]/g, ''));
  return rate >= 1 && rate <= 20 ? Math.round(rate * 100) / 100 : null;
}
