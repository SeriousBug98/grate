// 만기일 아침 화면에 보여 줄 이자와 문장을 만든다. 화면은 components/morning.ts가 그린다.
import { afterTaxInterestDeposit } from './calc.ts';
import type { Judgement } from './judge.ts';
import { won } from './screen.ts';

/** 같음 / AI가 최고금리만 말함 / 공시 최고금리와 비교함 / 그 밖 */
export type Case = 'same' | 'onlyMax' | 'allMet' | 'plain';
export type Slip = { label: string; rate: number; interest: number };
export type Morning = {
  slips: Slip[];
  /** 마지막 문장. 금액만 다르게 보이도록 나눠 둔다 */
  last: { before: string; amount: string | null; after: string };
  note: string | null;
};

export function caseOf(j: Extract<Judgement, { ai: unknown }>): Case {
  if (j.verdict === '공시와 같음') return 'same';
  if (j.verdict === '최고금리만 말함') return 'onlyMax';
  // 공시 최고금리와 비교한 금액은 우대조건을 모두 채웠을 때만 맞다
  return j.official.kind === '최고' && j.option.max! > j.option.base! ? 'allMet' : 'plain';
}

const SECOND = { onlyMax: '조건 없이 받으면', allMet: '지금 공시에서 우대조건을 모두 채우면', plain: '지금 공시 금리라면' };

type Input = { kind: Case; ai: number; official: number; months: number; limit: number | null; principal: number };
export function morning({ kind, ai, official, months, limit, principal }: Input): Morning {
  const put = Math.min(principal, limit ?? Infinity);
  const slip = (label: string, rate: number): Slip => ({ label, rate, interest: afterTaxInterestDeposit(put, rate, months) });
  const plain = (before: string) => ({ before, amount: null, after: '' });
  const note = put < principal ? `이 상품은 ${won(put)}까지만 넣을 수 있어서, 이자도 그만큼만 계산했어요.` : null;

  const first = slip(kind === 'onlyMax' ? '우대조건을 모두 채우면' : 'AI가 말한 금리라면', ai);
  if (kind === 'same') return { slips: [first], last: plain('AI가 말한 금리가 지금 공시와 같아요.'), note };

  const second = slip(SECOND[kind], official);
  const diff = second.interest - first.interest;
  const before = {
    onlyMax: '조건을 채우지 못하면 ',
    allMet: `우대조건을 모두 ${diff < 0 ? '채워도' : '채우면'} AI가 말한 것보다 `,
    plain: 'AI가 말한 것보다 ',
  }[kind];
  const last = diff ? { before, amount: won(Math.abs(diff)), after: ` ${diff < 0 ? '적게' : '많이'} 받아요.` } : plain('이 금액에서는 이자가 같아요.');
  return { slips: [first, second], last, note };
}
