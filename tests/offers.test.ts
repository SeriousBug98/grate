import { describe, expect, it } from 'vitest';
import { higherOffers, neededOffers, offerRows, rateFor, type Offer } from '../src/lib/offers.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const offer = (bank: string, name: string, base: number, over: Partial<Offer> = {}): Offer => ({
  id: `${bank}-${name}`, bank, company: `${bank}은행`, name, base, max: base, bonuses: [], limit: null, members: null, path: null, ...over,
});
const first = (pct: number) => ({ chip: '첫 거래' as const, pct, text: '' });
const online = (pct: number) => ({ chip: '비대면 가입' as const, pct, text: '' });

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

describe('higherOffers', () => {
  const mine = offer('가', '내예금', 1.1);
  const names = (list: Offer[]) => list.map((o) => o.name);
  it('같은 은행 1개와 다른 은행 2개를 높은 순서로, 은행마다 하나씩 찾는다', () => {
    const all = [mine, offer('가', '가1', 1.2), offer('가', '가2', 1.3), offer('나', '나1', 1.5), offer('나', '나2', 1.45), offer('다', '다1', 1.4), offer('라', '라1', 1.35)];
    const { sameBank, others } = higherOffers(mine, all, []);
    expect(sameBank?.name).toBe('가2');
    expect(names(others)).toEqual(['나1', '다1']);
  });
  it('조건을 고르면 순서가 바뀐다', () => {
    const all = [mine, offer('나', '나1', 1.5), offer('다', '다1', 1.4), offer('라', '라1', 1.2, { max: 1.6, bonuses: [first(0.4)] })];
    expect(names(higherOffers(mine, all, []).others)).toEqual(['나1', '다1']);
    expect(names(higherOffers(mine, all, ['첫 거래']).others)).toEqual(['라1', '나1']);
  });
  it('내 상품도 같은 조건으로 올려서 비교한다', () => {
    const boosted = offer('가', '내예금', 1.1, { max: 1.5, bonuses: [first(0.4)] });
    expect(higherOffers(boosted, [boosted, offer('나', '나1', 1.4)], ['첫 거래'])).toEqual({ sameBank: null, others: [] });
  });
  it('금리가 같으면 조건 없이 받는 쪽이 먼저다', () => {
    const all = [mine, offer('나', '조건', 1.2, { max: 1.5, bonuses: [first(0.3)] }), offer('다', '무조건', 1.5)];
    expect(names(higherOffers(mine, all, ['첫 거래']).others)).toEqual(['무조건', '조건']);
  });
});

describe('offerRows', () => {
  const mine = offer('가', '내예금', 1);
  it('첫 줄은 내 상품이고, 다른 줄에는 세후 이자 차이를 준다', () => {
    const rows = offerRows(mine, [mine, offer('나', '나1', 1.5)], [], 10_000_000, 12);
    expect(rows.map((r) => [r.where, r.rate, r.diff])).toEqual([['이 상품', 1, null], ['다른 은행', 1.5, 42_300]]);
  });
  it('더한 조건과 읽지 못한 조건, 가입 대상, 한도를 알려 준다', () => {
    const other = offer('나', '나1', 1.5, { max: 1.7, bonuses: [{ chip: '첫 거래', pct: 0.2, text: '첫거래 0.2%' }], members: '만 60세 이상', limit: 5_000_000 });
    const unread = offer('가', '내예금', 1, { max: 2, bonuses: null });
    const [a, b] = offerRows(unread, [unread, other], ['첫 거래'], 10_000_000, 12);
    expect(a.notes).toEqual(['조건별 금리를 읽지 못해 기본금리로 비교했어요. 공시 최고금리는 2.00%예요.']);
    expect(b.notes).toEqual(['첫 거래 +0.20%p 포함. 공시 문장: "첫거래 0.2%"', '가입 대상: 만 60세 이상', '5,000,000원까지만 넣을 수 있어서 이자도 그만큼만 계산했어요.']);
  });
});

describe('neededOffers', () => {
  it('추린 목록으로 비교해도 어떤 조건에서든 결과가 같다', () => {
    const all = Array.from({ length: 60 }, (_, i) =>
      offer(`은행${i % 17}`, `상품${i}`, 1 + ((i * 7) % 20) / 100, i % 3 ? {} : { max: 1.6, bonuses: [first((i % 5) / 10), online((i % 4) / 10)] }),
    );
    const mines = [all[0], all[13], all[29]];
    const few = neededOffers(mines, all);
    expect(few.length).toBeLessThan(all.length);
    for (const mine of mines) for (const chips of [[], ['첫 거래'], ['비대면 가입'], ['첫 거래', '비대면 가입']] as const) {
      expect(higherOffers(mine, few, [...chips])).toEqual(higherOffers(mine, all, [...chips]));
    }
  });
});
