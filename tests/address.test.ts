import { describe, expect, it } from 'vitest';
import { aiOf, answerUrls, fullName, productPath, productTitle } from '../src/lib/address.ts';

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

describe('aiOf', () => {
  it('모델 버전이 바뀌어도 같은 이름과 주소 조각을 준다', () => {
    expect(aiOf('anthropic/claude-haiku-9')).toEqual({ name: 'Claude', slug: 'claude' });
    expect(aiOf('serpapi/naver-ai-mode')).toEqual({ name: '네이버 AI 탭', slug: 'naver-tab' });
  });
  it('모르는 AI는 받은 이름을 그대로 쓴다', () => {
    expect(aiOf('some/New_AI')).toEqual({ name: 'some/New_AI', slug: 'some-new-ai' });
  });
});

describe('answerUrls', () => {
  it('한 상품에 같은 AI의 답이 여럿이면 번호를 붙여 주소를 나눈다', () => {
    const [a, b] = ['/deposit/0099999-1/', '/deposit/0099999-2/'];
    const claude = 'anthropic/claude-haiku-9';
    expect(answerUrls([{ path: a, model: claude }, { path: b, model: claude }, { path: a, model: 'openai/x' }, { path: a, model: claude }])).toEqual([
      `${a}#claude`,
      `${b}#claude`,
      `${a}#chatgpt`,
      `${a}#claude-2`,
    ]);
  });
});

describe('productTitle', () => {
  // 답마다 금리와 판정이 달라서, 제목에 하나만 적으면 AI가 모두 그렇게 말한 것처럼 보인다
  it('금리 대신 이번 주 답이 몇 개인지 적는다', () => {
    expect(productTitle('가나은행 하늘예금', 5)).toBe('가나은행 하늘예금 금리, AI 답 5개와 지금 공시 비교 | 그 금리');
  });
  it('이번 주 답이 없으면 지난 기록이 있다고 적는다', () => {
    expect(productTitle('가나은행 하늘예금', 0)).toBe('가나은행 하늘예금 금리, 지금 공시와 AI가 말했던 금리 | 그 금리');
  });
});

describe('productTitle: 공시에 없는 상품', () => {
  it('공시를 보여 준다고 적지 않는다', () => {
    expect(productTitle('가나은행 하늘예금', 0, false)).toBe('가나은행 하늘예금 금리, AI가 말했던 금리 | 그 금리');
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
