import { describe, expect, it } from 'vitest';
import type { Product } from '../src/lib/finlife.ts';
import { byBank } from '../src/lib/official.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const product = (finCoNo: string, finPrdtCd: string): Product => ({
  type: '예금', finCoNo, finPrdtCd, company: '가나은행', name: '별빛예금', month: '202701', conditions: '지어낸 우대조건', limit: null, members: '지어낸 가입 대상', restricted: false, ways: ['지어낸 곳'],
  options: [{ months: 12, base: 1.05, max: 1.25, interest: '단리', saving: null }],
});

describe('byBank', () => {
  const files = byBank([product('1', 'A'), product('2', 'B'), product('1', 'C')], new Set(['/deposit/1-c/']));
  it('회사 번호마다 상품을 나눈다', () => {
    expect([...files].map(([no, list]) => [no, list.map((p) => p.finPrdtCd)])).toEqual([['1', ['A', 'C']], ['2', ['B']]]);
  });
  it('우대조건 문장, 가입 대상, 가입하는 곳은 넣지 않는다', () => {
    expect(JSON.stringify([...files])).not.toContain('지어낸');
  });
  it('상품 페이지가 있는 상품에만 주소를 붙인다', () => {
    expect(files.get('1')!.map((p) => p.path)).toEqual([null, '/deposit/1-c/']);
  });
});
