import { describe, expect, it } from 'vitest';
import { keptLines, readKept, toggleKept, type KeptProduct } from '../src/lib/kept.ts';

// 상품과 금리는 모두 가상 값이다
const item = { path: '/deposit/1-a/', amount: 10_000_000, week: '2027-01-03' };

describe('readKept', () => {
  it('저장한 목록을 읽는다', () => {
    expect(readKept(JSON.stringify([item]))).toEqual([item]);
  });
  it('비었거나 망가진 값은 버린다', () => {
    expect(readKept(null)).toEqual([]);
    expect(readKept('{')).toEqual([]);
    expect(readKept('{"path":"/deposit/1-a/"}')).toEqual([]);
    expect(readKept(JSON.stringify([item, null, { ...item, path: 'https://example.com' }, { ...item, amount: 'x' }, { ...item, week: 3 }]))).toEqual([item]);
  });
});

describe('toggleKept', () => {
  it('없으면 앞에 담고, 있으면 뺀다', () => {
    const other = { ...item, path: '/saving/2-b/' };
    expect(toggleKept([item], other)).toEqual([other, item]);
    expect(toggleKept([other, item], { ...item, amount: 1 })).toEqual([other]);
  });
});

describe('keptLines', () => {
  const product = (over: Partial<KeptProduct> = {}): KeptProduct => ({
    name: '가나은행 하늘예금',
    deposit: true,
    weeks: [{ week: '2027-01-03', low: 3.2, high: 3.2 }, { week: '2027-01-10', low: 3, high: 3.2 }],
    now: { months: 12, base: 3, max: 3, limit: null },
    ...over,
  });
  it('담은 주와 새 주의 AI 답을 견주고 지금 공시의 이자를 알려 준다', () => {
    expect(keptLines(item, product(), '2027-01-10')).toEqual([
      '담은 1월 3일 주에는 AI가 3.20%로 말했어요. 1월 10일 주에는 AI가 3.00~3.20%로 말했어요.',
      '지금 공시는 3.00%예요. 1,000만 원을 조건 없이 12개월 넣으면 세후 이자는 253,800원이에요.',
    ]);
  });
  it('새 주가 없으면 기다리면 된다고 알린다', () => {
    expect(keptLines(item, product(), '2027-01-03')[0]).toBe('1월 3일 주에 담았어요. 새 주의 AI 답을 넣으면 여기서 견줘 드려요.');
  });
  it('새 주의 답에 없으면 나오지 않았다고 알린다', () => {
    expect(keptLines(item, product(), '2027-01-17')[0]).toBe('담은 1월 3일 주에는 AI가 3.20%로 말했어요. 1월 17일 주에는 AI 답에 나오지 않았어요.');
  });
  it('우대조건이 있으면 기본과 최고를 함께 적고, 한도를 넘으면 한도까지만 계산한다', () => {
    expect(keptLines(item, product({ now: { months: 6, base: 3, max: 3.4, limit: 5_000_000 } }), '2027-01-03')[1]).toBe(
      '지금 공시는 기본 3.00%, 최고 3.40%예요. 한도인 500만 원을 조건 없이 6개월 넣으면 세후 이자는 63,450원이에요.',
    );
  });
  it('적금은 이자를 계산하지 않고, 공시에 없으면 없다고 한다', () => {
    expect(keptLines(item, product({ deposit: false }), '2027-01-03')[1]).toBe('지금 공시는 3.00%예요.');
    expect(keptLines(item, product({ now: null }), '2027-01-03')[1]).toBe('지금 공시에서는 금리를 찾을 수 없어요.');
  });
});
