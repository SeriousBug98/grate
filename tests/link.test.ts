import { describe, expect, it } from 'vitest';
import { bankKey, link } from '../src/lib/link.ts';

// 상품은 모두 지어낸 이름이다. 은행 이름은 표기를 견주는 데만 쓴다
const listed = (name: string, type: '예금' | '적금' = '예금', company = '가나은행') => ({ company, name, type });
const said = (product: string | null, type: '예금' | '적금' = '예금', bank = '가나은행') => ({ bank, product, type });

describe('bankKey', () => {
  it('흔히 부르는 이름과 공시의 회사 이름을 같게 본다', () => {
    for (const [called, company] of [
      ['SC제일은행', '한국스탠다드차타드은행'],
      ['SC제일', '한국스탠다드차타드은행'],
      ['Sh수협', '수협은행'],
      ['SH수협은행', '수협은행'],
      ['KB국민은행', '국민은행'],
      ['NH농협은행', '농협은행주식회사'],
      ['IBK기업은행', '중소기업은행'],
      ['KDB산업은행', '한국산업은행'],
      ['iM뱅크', '아이엠뱅크'],
      ['하나은행', '주식회사 하나은행'],
      ['DB저축은행', '디비저축은행'],
      ['NH저축은행', '엔에이치저축은행'],
      ['대명저축은행', '대명상호저축은행'],
    ])
      expect([called, bankKey(called)]).toEqual([called, bankKey(company)]);
  });
  it('이름이 비슷해도 다른 회사는 다르게 본다', () => {
    expect(bankKey('우리은행')).not.toBe(bankKey('우리저축은행'));
    expect(bankKey('우리저축은행')).not.toBe(bankKey('우리금융저축은행'));
    expect(bankKey('KB국민은행')).not.toBe(bankKey('KB저축은행'));
    expect(bankKey('키움저축은행')).not.toBe(bankKey('키움예스저축은행'));
  });
});

describe('link', () => {
  it('빈칸, 기호, 대소문자, 앞에 붙은 은행 이름은 무시하고 같은 이름을 잇는다', () => {
    const p = listed('가나은행 e-별빛 정기예금');
    expect(link(said('E별빛정기예금'), [p, listed('달빛예금')])).toEqual({ product: p, candidates: [] });
  });
  it('한쪽 이름이 다른 쪽에 들어 있는 상품이 하나뿐이면 잇는다', () => {
    const p = listed('별빛정기예금(비대면)');
    expect(link(said('별빛정기예금'), [p, listed('달빛예금')]).product).toBe(p);
  });
  it('들어 있는 상품이 둘이면 잇지 않고 묻는다', () => {
    const [a, b] = [listed('별빛정기예금(비대면)'), listed('별빛정기예금(영업점)')];
    const got = link(said('별빛정기예금'), [a, b]);
    expect(got.product).toBeNull();
    expect(got.candidates).toEqual(expect.arrayContaining([a, b]));
  });
  it('똑같은 이름이 하나 있으면, 이름이 더 긴 상품이 있어도 똑같은 것을 잇는다', () => {
    const p = listed('별빛예금');
    expect(link(said('별빛예금'), [p, listed('별빛예금 플러스')]).product).toBe(p);
  });
  it('"정기예금"처럼 짧은 이름이 들어 있는지 볼 때는 네 글자부터 본다', () => {
    expect(link(said('예금'), [listed('별빛예금')]).product).toBeNull();
  });
  it('예금과 적금은 이름이 같아도 잇지 않고 후보로만 보여 준다', () => {
    const p = listed('별빛통장', '적금');
    expect(link(said('별빛통장', '예금'), [p])).toEqual({ product: null, candidates: [p] });
  });
  it('후보는 비슷한 순서로 셋까지이고, 닮은 곳이 없으면 비어 있다', () => {
    const products = ['별빛하나예금', '별빛둘예금', '별빛셋예금', '별빛넷예금'].map((n) => listed(n));
    expect(link(said('별빛둘셋예금'), products).candidates).toHaveLength(3);
    expect(link(said('파도'), products)).toEqual({ product: null, candidates: [] });
  });
  it('상품 이름이 없으면 잇지 않는다', () => {
    expect(link(said(null), [listed('별빛예금')])).toEqual({ product: null, candidates: [] });
  });
});
