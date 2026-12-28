import { describe, expect, it } from 'vitest';
import { rateFor, type Offer } from '../src/lib/offers.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const offer = (bank: string, name: string, base: number, over: Partial<Offer> = {}): Offer => ({
  id: `${bank}-${name}`, bank, company: `${bank}은행`, name, base, max: base, bonuses: [], limit: null, members: null, path: '/', named: '이번 주에 안 나옴', ...over,
});
const first = (pct: number) => ({ chip: '첫 거래' as const, pct });
const online = (pct: number) => ({ chip: '비대면 가입' as const, pct });

describe('rateFor', () => {
  it('고른 조건의 금리만 더하고 최고금리를 넘지 않는다', () => {
    const o = offer('가', '1', 1, { max: 1.4, bonuses: [first(0.3), online(0.2)] });
    expect(rateFor(o, [])).toBe(1);
    expect(rateFor(o, ['첫 거래'])).toBe(1.3);
    expect(rateFor(o, ['첫 거래', '비대면 가입'])).toBe(1.4);
  });
  it('조건별 금리를 읽지 못한 상품은 기본금리로 본다', () => {
    expect(rateFor(offer('가', '1', 1, { max: 2, bonuses: null }), ['첫 거래'])).toBe(1);
  });
  it('소수 계산 오차가 남지 않는다', () => {
    expect(rateFor(offer('가', '1', 3.6, { max: 4.2, bonuses: [first(0.5), online(0.1)] }), ['첫 거래', '비대면 가입'])).toBe(4.2);
  });
});
