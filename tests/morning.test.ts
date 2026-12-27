import { describe, expect, it } from 'vitest';
import type { Judgement } from '../src/lib/judge.ts';
import { caseOf, morning, type Case } from '../src/lib/morning.ts';

// 금리는 모두 가상 값이다
type Compared = Extract<Judgement, { ai: unknown }>;
const judged = (verdict: Compared['verdict'], kind: '기본' | '최고', base: number, max: number) =>
  ({ verdict, ai: { kind: '모름', pct: 3 }, official: { kind, pct: kind === '기본' ? base : max }, option: { months: 12, base, max } }) as Compared;

describe('caseOf', () => {
  it('판정과 비교한 공시 금리로 경우를 나눈다', () => {
    expect(caseOf(judged('공시와 같음', '기본', 3, 3))).toBe('same');
    expect(caseOf(judged('최고금리만 말함', '기본', 2.6, 3))).toBe('onlyMax');
    expect(caseOf(judged('공시와 다름', '최고', 2.6, 3))).toBe('allMet');
    expect(caseOf(judged('공시와 다름', '기본', 2.6, 3))).toBe('plain');
  });
  it('우대조건이 없으면 최고금리와 비교했어도 조건을 말하지 않는다', () => {
    expect(caseOf(judged('공시와 다름', '최고', 3, 3))).toBe('plain');
  });
});

describe('morning', () => {
  const make = (kind: Case, ai: number, official: number, over = {}) =>
    morning({ kind, ai, official, months: 12, limit: null, principal: 10_000_000, ...over });
  const text = ({ last }: ReturnType<typeof morning>) => `${last.before}${last.amount ?? ''}${last.after}`;

  it('두 금리로 받을 세후 이자와 차이를 알려 준다', () => {
    const m = make('plain', 3.2, 3);
    expect(m.slips).toEqual([
      { label: 'AI가 말한 금리라면', rate: 3.2, interest: 270_720 },
      { label: '지금 공시 금리라면', rate: 3, interest: 253_800 },
    ]);
    expect(text(m)).toBe('AI가 말한 것보다 16,920원 적게 받아요.');
    expect(text(make('plain', 3.2, 3.4))).toBe('AI가 말한 것보다 16,920원 많이 받아요.');
  });
  it('공시 최고금리와 비교했으면 우대조건을 모두 채웠을 때라고 밝힌다', () => {
    const m = make('allMet', 3.2, 3);
    expect(m.slips[1].label).toBe('지금 공시에서 우대조건을 모두 채우면');
    expect(text(m)).toBe('우대조건을 모두 채워도 AI가 말한 것보다 16,920원 적게 받아요.');
    expect(text(make('allMet', 3.2, 3.4))).toBe('우대조건을 모두 채우면 AI가 말한 것보다 16,920원 많이 받아요.');
  });
  it('AI가 최고금리만 말했으면 조건을 채웠을 때와 아닐 때를 견준다', () => {
    const m = make('onlyMax', 3, 2.6);
    expect(m.slips.map((s) => s.label)).toEqual(['우대조건을 모두 채우면', '조건 없이 받으면']);
    expect(text(m)).toBe('조건을 채우지 못하면 33,840원 적게 받아요.');
  });
  it('공시와 같으면 한 장만 보여 준다', () => {
    const m = make('same', 3, 3);
    expect(m.slips).toEqual([{ label: 'AI가 말한 금리라면', rate: 3, interest: 253_800 }]);
    expect(text(m)).toBe('AI가 말한 금리가 지금 공시와 같아요.');
  });
  it('한도를 넘는 금액은 한도까지만 계산하고 알린다', () => {
    const m = make('plain', 3.2, 3, { limit: 5_000_000 });
    expect(m.slips.map((s) => s.interest)).toEqual([135_360, 126_900]);
    expect(m.note).toBe('이 상품은 5,000,000원까지만 넣을 수 있어서, 이자도 그만큼만 계산했어요.');
    expect(make('plain', 3.2, 3, { limit: 10_000_000 }).note).toBeNull();
  });
  it('금액이 작아 이자가 같으면 0원 차이라고 적지 않는다', () => {
    expect(text(make('plain', 3, 3.01, { months: 1, principal: 10_000 }))).toBe('이 금액에서는 이자가 같아요.');
  });
});
