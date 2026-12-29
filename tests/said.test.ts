import { describe, expect, it } from 'vitest';
import type { Judgement } from '../src/lib/judge.ts';
import { farthest, groupSaid, pair } from '../src/lib/said.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const judged = (verdict: '공시와 같음' | '최고금리만 말함' | '공시와 다름', kind: '기본' | '최고' | '모름', ai: number, base: number, max = base, code = 'A') => {
  const official = verdict === '공시와 다름' && kind !== '기본' ? { kind: '최고', pct: max } : { kind: '기본', pct: base };
  return { verdict, ai: { kind, pct: ai }, official, option: { months: 12, base, max, interest: '단리', saving: null }, product: { type: '예금', finCoNo: '1', finPrdtCd: code } } as Extract<Judgement, { ai: unknown }>;
};
const answer = (ai: string, judgement: Judgement, product: string | null = '하늘예금') => ({ ai, bank: '가나은행', product, rates: [{ kind: '최고' as const, pct: 1.5 }], judgement });
const nameOf = () => '가나은행 하늘예금';

describe('pair', () => {
  it('최고금리만 말한 답은 공시의 최고금리와 견주고, 조건 없는 금리를 함께 알린다', () => {
    expect(pair(judged('최고금리만 말함', '최고', 1.5, 1.1, 1.5))).toEqual({ kind: '최고', ai: 1.5, official: 1.5, note: '조건 없이는 1.10%' });
  });
  it('조건 없는 금리를 바르게 말했으면 최고금리를 함께 알린다', () => {
    expect(pair(judged('공시와 같음', '기본', 1.1, 1.1, 1.5))).toEqual({ kind: '기본', ai: 1.1, official: 1.1, note: '조건을 모두 채우면 최고 1.50%' });
    expect(pair(judged('공시와 같음', '기본', 1.1, 1.1)).note).toBeNull();
  });
  it('다른 답은 판정이 견준 두 금리를 그대로 쓴다', () => {
    expect(pair(judged('공시와 다름', '모름', 1.3, 1.1))).toEqual({ kind: '모름', ai: 1.3, official: 1.1, note: null });
  });
});

describe('farthest', () => {
  const of = (judgement: Judgement) => ({ judgement });
  it('공시와 다르게 말한 답 중 차이가 가장 큰 것을 고른다. 낮게 말한 것도 센다', () => {
    const far = of(judged('공시와 다름', '모름', 1.1, 1.5));
    expect(farthest([of(judged('공시와 다름', '모름', 1.3, 1.1)), far, of({ verdict: '공시에서 못 찾음' })])).toBe(far);
  });
  it('최고금리만 말한 답은 공시와 다른 답으로 보지 않는다', () => {
    expect(farthest([of(judged('최고금리만 말함', '최고', 1.9, 1.1, 1.9)), of(judged('공시와 같음', '기본', 1.1, 1.1))])).toBeUndefined();
  });
});

describe('groupSaid', () => {
  it('같은 상품은 한 번만 세고, 다르게 말한 답이 하나라도 있으면 "달라요"에 넣는다', () => {
    const [group, ...others] = groupSaid(
      [answer('가 AI', judged('공시와 다름', '모름', 1.3, 1.1)), answer('나 AI', judged('공시와 같음', '모름', 1.1, 1.1)), answer('다 AI', judged('공시와 같음', '기본', 1.1, 1.1))],
      nameOf,
    );
    expect(others).toEqual([]);
    expect(group.title).toBe('금리가 달라요');
    expect(group.products).toEqual([
      { name: '가나은행 하늘예금', path: '/deposit/1-a/', lines: [{ ai: 1.3, official: 1.1, note: null, who: [{ ai: '가 AI', kind: '모름' }] }], agreed: ['나 AI', '다 AI'] },
    ]);
  });
  it('같은 금리를 말한 AI는 금리의 종류를 다르게 적었어도 한 줄에 모은다', () => {
    const [group] = groupSaid([answer('가 AI', judged('공시와 같음', '기본', 1.1, 1.1)), answer('나 AI', judged('공시와 같음', '모름', 1.1, 1.1))], nameOf);
    expect(group.title).toBe('금리가 같아요');
    expect(group.products[0].lines.map((l) => l.who)).toEqual([[{ ai: '가 AI', kind: '기본' }, { ai: '나 AI', kind: '모름' }]]);
  });
  it('공시와 잇지 못한 상품은 AI가 쓴 이름과 금리만 보여 준다', () => {
    const [group] = groupSaid([answer('가 AI', { verdict: '공시에서 못 찾음' }), answer('나 AI', { verdict: '상품명 없음' }, null)], nameOf);
    expect(group.title).toBe('공시에 없어요');
    expect(group.products).toEqual([
      { name: '가나은행 하늘예금', path: null, lines: [{ ai: 1.5, official: null, note: null, who: [{ ai: '가 AI', kind: '최고' }] }], agreed: [] },
      { name: '가나은행', path: null, lines: [{ ai: 1.5, official: null, note: '상품 이름은 말하지 않았어요', who: [{ ai: '나 AI', kind: '최고' }] }], agreed: [] },
    ]);
  });
  it('차이가 큰 상품을 먼저 놓는다', () => {
    const [group] = groupSaid([answer('가 AI', judged('공시와 다름', '최고', 1.2, 1.1, 1.1, 'A')), answer('가 AI', judged('공시와 다름', '최고', 1.6, 1.1, 1.1, 'B'))], nameOf);
    expect(group.products.map((p) => p.path)).toEqual(['/deposit/1-b/', '/deposit/1-a/']);
  });
});
