import { describe, expect, it } from 'vitest';
import { currentOption, judge } from '../src/lib/judge.ts';
import type { Option, Product } from '../src/lib/finlife.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const option = (over: Partial<Option> = {}): Option => ({ months: 12, base: 1.05, max: 1.25, interest: '단리', saving: null, ...over });
const product = (options: Option[], type: Product['type'] = '예금'): Product => ({
  type, finCoNo: '1', finPrdtCd: 'A', company: '가나은행', name: '하늘예금', month: '202701', conditions: '', limit: null, members: '', restricted: false, options,
});
const MATCH = [
  { bank: '가나은행', product: '하늘예금', type: '예금' as const, fin_co_no: '1', fin_prdt_cd: 'A' },
  { bank: '가나은행', product: '하늘예금', type: '적금' as const, fin_co_no: '1', fin_prdt_cd: 'A' },
  { bank: '가나은행', product: '없는예금', type: '예금' as const, fin_co_no: null, fin_prdt_cd: null },
];
type Rates = { kind: '기본' | '최고' | '모름'; pct: number }[];
const run = (rates: Rates, over: object = {}, options = [option()], type: Product['type'] = '예금') =>
  judge({ bank: '가나은행', product: '하늘예금', type, months: 12, rates, ...over }, MATCH, [product(options, type)]);

describe('judge: 공시와 비교하지 않는 경우', () => {
  it('증권사 상품은 상품명이 없어도 예금 아님', () => {
    expect(run([{ kind: '최고', pct: 1.2 }], { type: '기타', product: null })).toEqual({ verdict: '예금 아님' });
  });
  it('상품명이 없으면 상품명 없음', () => {
    expect(run([{ kind: '최고', pct: 1.25 }], { product: null })).toEqual({ verdict: '상품명 없음' });
  });
  it('매칭표에서 없음이거나 공시에서 사라진 상품은 공시에서 못 찾음', () => {
    expect(run([{ kind: '최고', pct: 1.25 }], { product: '없는예금' })).toEqual({ verdict: '공시에서 못 찾음' });
    expect(judge({ bank: '가나은행', product: '하늘예금', type: '예금', months: 12, rates: [{ kind: '모름', pct: 1 }] }, MATCH, [])).toEqual({
      verdict: '공시에서 못 찾음',
    });
  });
  it('AI가 말한 기간이 공시에 없으면 다른 기간과 비교하지 않는다', () => {
    expect(run([{ kind: '기본', pct: 1.05 }], { months: 24 })).toEqual({ verdict: '공시에서 못 찾음' });
  });
  it('매칭표에 아예 없는 상품은 조용히 넘기지 않고 오류를 낸다', () => {
    expect(() => run([{ kind: '모름', pct: 1 }], { product: '새예금' })).toThrow('매칭표에 없음');
  });
});

describe('judge: 금리 비교', () => {
  it('기본금리와 같으면 공시와 같음', () => {
    expect(run([{ kind: '기본', pct: 1.05 }])).toMatchObject({ verdict: '공시와 같음', ai: { kind: '기본', pct: 1.05 }, official: { kind: '기본', pct: 1.05 } });
    expect(run([{ kind: '모름', pct: 1.05 }]).verdict).toBe('공시와 같음');
  });
  it('기본과 최고를 둘 다 맞게 말하면 공시와 같음', () => {
    expect(run([{ kind: '최고', pct: 1.25 }, { kind: '기본', pct: 1.05 }]).verdict).toBe('공시와 같음');
  });
  it('최고금리만 말하면 조건 없이 받는 기본금리를 함께 준다', () => {
    for (const kind of ['최고', '모름'] as const) {
      expect(run([{ kind, pct: 1.25 }])).toMatchObject({ verdict: '최고금리만 말함', ai: { pct: 1.25 }, official: { kind: '기본', pct: 1.05 } });
    }
  });
  it('기본과 최고가 같은 상품은 최고라고 말해도 공시와 같음', () => {
    expect(run([{ kind: '최고', pct: 1.1 }], {}, [option({ base: 1.1, max: 1.1 })]).verdict).toBe('공시와 같음');
  });
  it('다르면 다른 쪽 금리를 같은 종류끼리 짝지어 준다', () => {
    expect(run([{ kind: '기본', pct: 1.05 }, { kind: '최고', pct: 1.35 }])).toMatchObject({
      verdict: '공시와 다름', ai: { kind: '최고', pct: 1.35 }, official: { kind: '최고', pct: 1.25 },
    });
  });
  it('기본과 최고가 모두 다르면 말한 순서와 관계없이 최고금리를 비교한다', () => {
    const base = { kind: '기본' as const, pct: 1 };
    const max = { kind: '최고' as const, pct: 1.35 };
    for (const rates of [[base, max], [max, base]]) {
      expect(run(rates)).toMatchObject({ verdict: '공시와 다름', ai: max, official: { kind: '최고', pct: 1.25 } });
    }
  });
  it('종류를 모르는 금리가 다르면 공시 최고금리와 짝짓는다', () => {
    expect(run([{ kind: '모름', pct: 1.15 }])).toMatchObject({ verdict: '공시와 다름', official: { kind: '최고', pct: 1.25 } });
  });
  it('최고라고 말한 숫자가 기본금리와만 같으면 공시와 다름', () => {
    expect(run([{ kind: '최고', pct: 1.05 }]).verdict).toBe('공시와 다름');
  });
  it('기본이라고 말한 숫자가 최고금리와만 같으면 최고금리만 말함', () => {
    expect(run([{ kind: '기본', pct: 1.25 }]).verdict).toBe('최고금리만 말함');
  });
});

describe('judge: 비교할 공시 줄', () => {
  it('기간을 말하지 않았으면 12개월과 비교하고 그 기간을 알려 준다', () => {
    const options = [option({ months: 6, base: 1, max: 1 }), option()];
    expect(run([{ kind: '기본', pct: 1.05 }], { months: null }, options)).toMatchObject({ verdict: '공시와 같음', option: { months: 12 } });
  });
  it('예금은 단리, 적금은 정액적립식을 먼저 쓴다', () => {
    const deposits = [option({ interest: '복리', base: 1 }), option()];
    expect(run([{ kind: '기본', pct: 1.05 }], {}, deposits)).toMatchObject({ option: { interest: '단리' } });
    const savings = [option({ saving: '자유적립식', base: 1 }), option({ saving: '정액적립식', interest: '복리' })];
    expect(run([{ kind: '기본', pct: 1.05 }], {}, savings, '적금')).toMatchObject({ option: { saving: '정액적립식' } });
  });
});

describe('currentOption', () => {
  it('12개월 금리를 쓴다', () => {
    expect(currentOption(product([option({ months: 6 }), option()]))?.months).toBe(12);
  });
  it('12개월이 없거나 비어 있으면 가장 가까운 기간을 쓴다', () => {
    expect(currentOption(product([option({ months: 1 }), option({ months: 6 })]))?.months).toBe(6);
    expect(currentOption(product([option({ base: null }), option({ months: 24 })]))?.months).toBe(24);
  });
  it('읽을 수 있는 금리가 없으면 없다고 한다', () => {
    expect(currentOption(product([option({ max: null })]))).toBeUndefined();
  });
});
