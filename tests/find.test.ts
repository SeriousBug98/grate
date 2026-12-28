import { describe, expect, it } from 'vitest';
import { bestByBank, byRate, findable, startRate, atLeast } from '../src/lib/find.ts';
import type { Chip } from '../src/lib/conditions.ts';
import type { Offer } from '../src/lib/offers.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const offer = (bank: string, name: string, base: number, over: Partial<Offer> = {}): Offer => ({
  id: `${bank}-${name}`, bank, company: `${bank}은행`, name, base, max: base, bonuses: [], limit: null, members: null, path: '/', named: '이번 주에 안 나옴', ...over,
});
const first = (pct: number) => ({ chip: '첫 거래' as const, pct });
const online = (pct: number) => ({ chip: '비대면 가입' as const, pct });
const names = (list: { offer: Offer }[]) => list.map((x) => x.offer.name);

describe('bestByBank', () => {
  it('은행마다 가장 높은 예금 하나를 금리가 높은 순서로 준다', () => {
    const list = bestByBank([offer('가', '가1', 1.1), offer('나', '나1', 1.3), offer('가', '가2', 1.2)], []);
    expect(list.map((x) => [x.offer.name, x.rate])).toEqual([['나1', 1.3], ['가2', 1.2]]);
  });
  it('조건을 고르면 은행의 대표 예금과 순서가 함께 바뀐다', () => {
    const all = [offer('가', '가1', 1.2), offer('가', '가첫', 1.1, { max: 1.5, bonuses: [first(0.4)] }), offer('나', '나1', 1.3)];
    expect(names(bestByBank(all, []))).toEqual(['나1', '가1']);
    expect(names(bestByBank(all, ['첫 거래']))).toEqual(['가첫', '나1']);
  });
  it('금리가 같으면 조건 없이 받는 쪽을 먼저 둔다', () => {
    const all = [offer('가', '조건', 1.1, { max: 1.5, bonuses: [first(0.4)] }), offer('나', '무조건', 1.5)];
    expect(names(bestByBank(all, ['첫 거래']))).toEqual(['무조건', '조건']);
  });
  it('가입 대상에 제한이 있는 예금은 넣지 않는다', () => {
    expect(names(bestByBank([offer('가', '제한', 2, { members: '만 60세 이상' }), offer('가', '누구나', 1)], []))).toEqual(['누구나']);
  });
  it('받은 배열의 순서를 바꾸지 않는다', () => {
    const all = [offer('가', '1', 1), offer('나', '2', 2)];
    bestByBank(all, []);
    expect(all.map((o) => o.name)).toEqual(['1', '2']);
  });
});

describe('atLeast', () => {
  it('원하는 금리와 같은 것도 넣는다', () => {
    const list = bestByBank([offer('가', '가', 4.1), offer('나', '나', 4.09), offer('다', '다', 4.2)], []);
    expect(names(atLeast(list, 4.1))).toEqual(['다', '가']);
  });
});

describe('byRate', () => {
  it('같은 금리끼리 묶고 높은 금리부터 준다', () => {
    const groups = byRate(bestByBank([offer('가', '가', 1.2), offer('나', '나', 1.3), offer('다', '다', 1.2)], []));
    expect(groups.map((g) => [g.rate, names(g.list)])).toEqual([[1.3, ['나']], [1.2, ['가', '다']]]);
  });
});

describe('startRate', () => {
  const banks = (rates: number[]) => bestByBank(rates.map((r, i) => offer(`은행${i}`, `${i}`, r)), []);
  it('은행이 정한 수만큼 되는 가장 높은 0.05 단위 금리를 고른다', () => {
    expect(startRate(banks([4.22, 4.18, 4.12, 4.1, 4.03]), 3)).toBe(4.1);
    expect(startRate(banks([4.22, 4.18, 4.15, 4.1]), 3)).toBe(4.15);
  });
  it('은행이 모자라면 모두 보이는 금리를 고른다', () => {
    expect(startRate(banks([4.22, 4.03]), 20)).toBe(4);
  });
  it('예금이 하나도 없으면 null을 준다', () => {
    expect(startRate([], 20)).toBeNull();
  });
});

describe('findable', () => {
  it('추린 목록으로 찾아도 어떤 조건에서든 결과가 같다', () => {
    const all = Array.from({ length: 80 }, (_, i) =>
      offer(`은행${i % 17}`, `상품${i}`, 1 + ((i * 7) % 20) / 100, i % 3 ? {} : { max: 1.6, bonuses: [first((i % 5) / 10), online((i % 4) / 10)] }),
    );
    const few = findable(all);
    expect(few.length).toBeLessThan(all.length);
    for (const chips of [[], ['첫 거래'], ['비대면 가입'], ['첫 거래', '비대면 가입'], ['첫 거래', '마케팅 동의', '비대면 가입']] as Chip[][]) {
      expect(bestByBank(few, chips)).toEqual(bestByBank(all, chips));
    }
  });
});
