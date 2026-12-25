import { describe, expect, it } from 'vitest';
import { candidates, checkMatches, unmatched, type Match } from '../scripts/match.ts';

// 회사, 상품, 코드는 모두 가상 값이다
const product = (company: string, name: string, finPrdtCd: string, type: '예금' | '적금' = '예금') => ({
  type, company, name, finPrdtCd, finCoNo: '0000001', month: '202701', conditions: '', limit: null, members: '', restricted: false, options: [],
});
const PRODUCTS = [
  product('주식회사 가나은행', '하늘 예금\n(만기일시지급식)', 'A'),
  product('가나은행', '바다예금', 'B'),
  product('가나저축은행', '하늘예금', 'C'),
  product('가나은행', '하늘적금', 'D', '적금'),
];
const item = (over: object = {}) => ({ bank: '가나은행', product: '하늘예금', type: '예금' as const, ...over });
const match = (over: Partial<Match> = {}): Match => ({
  bank: '가나은행', product: '하늘예금', type: '예금', status: '같음', fin_co_no: '0000001', fin_prdt_cd: 'A', note: '', ...over,
});

describe('unmatched', () => {
  it('매칭표에 없는 상품만 한 번씩 돌려준다', () => {
    expect(unmatched([item(), item({ product: '바다예금' }), item({ product: '바다예금' })], [match()])).toEqual([item({ product: '바다예금' })]);
  });
  it('상품명이 없거나 예금·적금이 아니면 매칭하지 않는다', () => {
    expect(unmatched([item({ product: null }), item({ type: '기타' })], [])).toEqual([]);
  });
});

describe('candidates', () => {
  it('같은 회사의 같은 종류에서 이름이 비슷한 순서로 찾는다', () => {
    expect(candidates(item(), PRODUCTS).map((p) => p.finPrdtCd)).toEqual(['A', 'B']);
  });
  it('공시의 회사 이름이 다른 은행도 찾는다', () => {
    const sc = product('한국스탠다드차타드은행', '하늘예금', 'S');
    expect(candidates(item({ bank: 'SC제일은행' }), [...PRODUCTS, sc])).toEqual([sc]);
  });
});

describe('checkMatches', () => {
  it('공시에 있는 코드면 문제가 없다', () => expect(checkMatches([match()], PRODUCTS)).toEqual([]));
  it('공시에서 사라진 코드, 코드가 없는 "같음", 코드가 있는 "없음", 겹친 줄을 알려 준다', () => {
    expect(checkMatches([match({ fin_prdt_cd: 'Z' })], PRODUCTS)[0]).toContain('공시에 없는 코드');
    expect(checkMatches([match({ fin_co_no: null, fin_prdt_cd: null })], PRODUCTS)[0]).toContain('코드가 비어 있음');
    expect(checkMatches([match({ status: '없음' })], PRODUCTS)[0]).toContain('코드가 있음');
    expect(checkMatches([match(), match()], PRODUCTS)[0]).toContain('두 번');
  });
});
