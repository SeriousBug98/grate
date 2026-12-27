import { describe, expect, it } from 'vitest';
import { bankPage } from '../src/lib/bank-page.ts';

describe('bankPage', () => {
  it('은행 이름을 GenRank의 은행 페이지 주소로 바꾼다', () => {
    expect(decodeURI(bankPage('SC제일')!)).toBe('https://www.genrank.com/ko-kr/e/sc제일은행');
  });
  it('순위에 없는 은행이면 비운다', () => {
    expect(bankPage('가나은행')).toBeUndefined();
  });
});
