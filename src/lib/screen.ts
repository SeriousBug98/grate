// 화면에 보여 줄 설명 문장을 만든다.
import type { Judgement } from './judge.ts';

export const pct = (n: number) => `${n.toFixed(2)}%`;
export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;

/** 넣을 금액을 "1억 5,000만 원"처럼 적는다. 만 원으로 떨어지지 않으면 원까지 그대로 적는다. */
export function amountText(n: number): string {
  if (n % 10_000) return won(n);
  const eok = Math.floor(n / 100_000_000);
  const man = (n % 100_000_000) / 10_000;
  return `${[eok && `${eok.toLocaleString('ko-KR')}억`, man && `${man.toLocaleString('ko-KR')}만`].filter(Boolean).join(' ')} 원`;
}

/** "2027-01-03" → "1월 3일" */
export const shortDate = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;
/** "2027-01-03" → "2027년 1월 3일" */
export const longDate = (iso: string) => `${Number(iso.slice(0, 4))}년 ${shortDate(iso)}`;
/** "202701" → "2027년 1월" */
export const monthText = (yyyymm: string) => `${yyyymm.slice(0, 4)}년 ${Number(yyyymm.slice(4))}월`;

/** "3.00~3.20%". 둘이 같으면 하나만 적는다 */
export const rangeText = (low: number, high: number) => (low === high ? pct(high) : `${low.toFixed(2)}~${pct(high)}`);
/** "기본 3.00%, 최고 3.40%". 둘이 같으면 하나만 적는다 */
export const ratesText = (base: number, max: number) => (max > base ? `기본 ${pct(base)}, 최고 ${pct(max)}` : pct(base));

/** 받침 없는 한글로 끝나는지 */
const endsWithVowel = (s: string) => /[가-힣]$/.test(s) && (s.charCodeAt(s.length - 1) - 0xac00) % 28 === 0;

/** "왜 다른가요?"에 쓰는 설명. 확인하지 못한 이유는 단정하지 않는다. */
export function explain(j: Extract<Judgement, { ai: unknown }>, asOf: string | null): string {
  const { base, max } = j.option;
  if (j.verdict === '최고금리만 말함') {
    return `${pct(max!)}는 우대조건을 모두 채워야 받는 최고금리예요. 조건 없이 받는 기본금리는 ${pct(base!)}예요.`;
  }
  if (j.verdict === '공시와 같음') {
    return `AI가 말한 금리와 지금 공시가 같아요.${max! > base! ? ` 우대조건을 모두 채우면 ${pct(max!)}까지 받아요.` : ''}`;
  }
  const now = `지금 공시는 ${ratesText(base!, max!)}예요.`;
  return asOf
    ? `AI 답에는 "${asOf}"${endsWithVowel(asOf) ? '라고' : '이라고'} 적혀 있어요. ${now} 그 뒤에 금리가 바뀌었을 수도 있어요.`
    : `${now} AI 답에 자료 날짜가 없어서 왜 다른지는 확인하지 못했어요.`;
}

/** AI 답 인용문을 화면에서 읽기 좋게 다듬는다. 낱말은 바꾸지 않는다. */
export function readable(quote: string): string {
  return quote
    .replace(/\(\[[^\]]*\]\([^)]*\)\)/g, '')
    .replace(/\[[\d, ]+\]/g, '')
    .replace(/\\(?=[^\w\s])/g, '')
    .replace(/\*+|_X\w+_\d+/g, '')
    .replace(/^\s*\||\|\s*$/g, '')
    .replace(/\s*\|\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 공시의 우대조건 문장. "없음"만 적혀 있으면 null */
export function conditionText(raw: string): string | null {
  const text = raw.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean).join('\n');
  return /^(?:(?:해당|우대|사항|조건|없음|무)|[\s\-.:])*$/.test(text) ? null : text;
}
