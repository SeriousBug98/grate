import { describe, expect, it } from 'vitest';
import { summarize, type Said } from '../src/lib/history.ts';

// 금리는 모두 가상 값이다
const said = (week: string, model: string, rates: Said['rates'], asOf: string | null = null): Said => ({ week, model, rates, asOf });
const max = (pct: number) => ({ kind: '최고' as const, pct });
const base = (pct: number) => ({ kind: '기본' as const, pct });

describe('summarize', () => {
  it('주마다 AI가 가장 높게 말한 금리를 모으고, 같은 금리는 몇 번인지 센다', () => {
    const h = summarize([
      said('2027-01-10', 'a', [max(1.3)]),
      said('2027-01-03', 'a', [base(1.1), max(1.2)]),
      said('2027-01-03', 'b', [max(1.2)]),
      said('2027-01-03', 'c', [max(1.0)]),
    ])!;
    expect(h.weeks).toEqual([
      { week: '2027-01-03', low: 1.0, high: 1.2, points: [{ pct: 1.0, isMax: true, count: 1 }, { pct: 1.2, isMax: true, count: 2 }] },
      { week: '2027-01-10', low: 1.3, high: 1.3, points: [{ pct: 1.3, isMax: true, count: 1 }] },
    ]);
    expect(h.answers).toBe(4);
  });
  it('최고금리라고 밝히지 않은 금리는 따로 표시한다', () => {
    const h = summarize([said('2027-01-03', 'a', [base(1.1)]), said('2027-01-03', 'b', [{ kind: '모름', pct: 1.2 }]), said('2027-01-10', 'a', [max(1.1)])])!;
    expect(h.weeks[0].points.map((p) => p.isMax)).toEqual([false, false]);
  });
  it('자료 날짜를 적지 않은 답을 센다', () => {
    expect(summarize([said('2027-01-03', 'a', [max(1)], '1월 기준'), said('2027-01-10', 'a', [max(1)])])!.undated).toBe(1);
  });
  it('한 주에만 나온 상품은 보여 주지 않는다', () => {
    expect(summarize([said('2027-01-03', 'a', [max(1)]), said('2027-01-03', 'b', [max(1)])])).toBeNull();
    expect(summarize([])).toBeNull();
  });
  it('같은 종류의 금리를 말한 AI가 둘 이상인 주만 비교하고, 함께 말한 금리가 없으면 다른 주로 센다', () => {
    const h = summarize([
      // 최고끼리 다름
      said('2027-01-03', 'a', [max(1.2)]),
      said('2027-01-03', 'b', [max(1.3)]),
      // 함께 말한 1.3이 있음
      said('2027-01-10', 'a', [max(1.2), max(1.3)]),
      said('2027-01-10', 'b', [max(1.3)]),
      // 기본과 최고는 서로 비교하지 않음
      said('2027-01-17', 'a', [base(1.1)]),
      said('2027-01-17', 'b', [max(1.3)]),
      // 종류를 안 밝힌 금리는 세지 않음
      said('2027-01-24', 'a', [{ kind: '모름', pct: 1.1 }]),
      said('2027-01-24', 'b', [{ kind: '모름', pct: 1.3 }]),
    ])!;
    expect([h.compared, h.split]).toEqual([2, 1]);
  });
  it('최고가 같아도 기본이 다르면 다른 주로 한 번만 센다', () => {
    const h = summarize([
      said('2027-01-03', 'a', [base(1.0), max(1.3)]),
      said('2027-01-03', 'b', [base(1.1), max(1.3)]),
      said('2027-01-10', 'a', [max(1.3)]),
    ])!;
    expect([h.compared, h.split]).toEqual([1, 1]);
  });
});
