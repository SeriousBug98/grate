import { describe, expect, it } from 'vitest';
import { aiName, fullName, productPath, productTitle } from '../src/lib/address.ts';

// 회사 번호, 상품 코드, 금리는 모두 가상 값이다
describe('productPath', () => {
  it('종류, 회사 번호, 상품 코드로 주소를 만든다', () => {
    expect(productPath({ type: '예금', finCoNo: '0099999', finPrdtCd: '1234' })).toBe('/deposit/0099999-1234/');
    expect(productPath({ type: '적금', finCoNo: '0099999', finPrdtCd: '10-01-30' })).toBe('/saving/0099999-10-01-30/');
  });
  it('주소에 쓸 수 없는 글자는 붙임표로 바꾼다', () => {
    expect(productPath({ type: '예금', finCoNo: '0099999', finPrdtCd: 'AB 01_02 ' })).toBe('/deposit/0099999-ab-01-02/');
  });
});

describe('aiName', () => {
  it('모델 버전이 바뀌어도 같은 이름을 준다', () => {
    expect(aiName('anthropic/claude-haiku-9')).toBe('Claude');
    expect(aiName('serpapi/naver-ai-mode')).toBe('네이버 AI 탭');
  });
  it('모르는 AI는 받은 이름을 그대로 쓴다', () => {
    expect(aiName('some/New_AI')).toBe('some/New_AI');
  });
});

describe('productTitle', () => {
  // 금리는 매일 바뀔 수 있어 제목에 적지 않는다
  it('이자를 계산하는 예금과 금리만 보여 주는 적금을 나눠 적는다', () => {
    expect(productTitle('가나은행 하늘예금', '예금')).toBe('가나은행 하늘예금 금리와 세후 이자 | 그 금리');
    expect(productTitle('가나은행 하늘적금', '적금')).toBe('가나은행 하늘적금 금리 | 그 금리');
  });
  it('공시에 없으면 공시를 보여 준다고 적지 않는다', () => {
    expect(productTitle('가나은행 하늘예금', '예금', false)).toBe('가나은행 하늘예금, AI가 말했던 금리 | 그 금리');
  });
});

describe('fullName', () => {
  it('회사와 상품 이름을 잇는다', () => {
    expect(fullName('가나은행', '하늘예금')).toBe('가나은행 하늘예금');
  });
  it('상품 이름이 회사 이름으로 시작하면 한 번만 적는다', () => {
    expect(fullName('가나은행', '가나은행 하늘예금')).toBe('가나은행 하늘예금');
  });
});
