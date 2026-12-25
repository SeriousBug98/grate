import { describe, expect, it } from 'vitest';
import type { Option, Product } from '../src/lib/finlife.ts';
import type { Judgement } from '../src/lib/judge.ts';
import { explain, higherDeposits, readable } from '../src/lib/screen.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const option = (base: number, max = base, months = 12): Option => ({ months, base, max, interest: '단리', saving: null });
const product = (finCoNo: string, name: string, options: Option[], over: Partial<Product> = {}): Product => ({
  type: '예금', finCoNo, finPrdtCd: name, company: `${finCoNo}은행`, name, month: '202701', conditions: '', limit: null, members: '', restricted: false, options, ...over,
});

describe('higherDeposits', () => {
  const mine = product('가', '내예금', [option(1.1)]);
  it('같은 은행 1개와 다른 은행 2개를 기본금리가 높은 순서로 찾는다', () => {
    const products = [
      mine,
      product('가', '가1', [option(1.2)]),
      product('가', '가2', [option(1.3)]),
      product('나', '나1', [option(1.5)]),
      product('다', '다1', [option(1.4)]),
      product('라', '라1', [option(1.35)]),
    ];
    const { sameBank, others } = higherDeposits(mine, mine.options[0], products);
    expect(sameBank?.product.name).toBe('가2');
    expect(others.map((o) => o.product.name)).toEqual(['나1', '다1']);
  });
  it('같은 은행이 여러 번 나오지 않게 은행마다 가장 높은 것 하나만 쓴다', () => {
    const products = [mine, product('나', '나1', [option(1.5)]), product('나', '나2', [option(1.45)]), product('다', '다1', [option(1.2)])];
    expect(higherDeposits(mine, mine.options[0], products).others.map((o) => o.product.name)).toEqual(['나1', '다1']);
  });
  it('기본금리가 같거나 낮은 상품, 다른 기간, 적금은 넣지 않는다', () => {
    const products = [
      mine,
      product('가', '최고만높음', [option(1.1, 9)]),
      product('나', '낮음', [option(1.0)]),
      product('다', '다른기간', [option(5, 5, 24)]),
      product('라', '적금', [option(5)], { type: '적금' }),
    ];
    expect(higherDeposits(mine, mine.options[0], products)).toEqual({ sameBank: null, others: [] });
  });
});

describe('explain', () => {
  const judged = (verdict: '공시와 같음' | '최고금리만 말함' | '공시와 다름', ai: number, o: Option, kind: '기본' | '최고' = '기본') =>
    ({ verdict, option: o, product: product('가', 'x', [o]), ai: { kind: '최고', pct: ai }, official: { kind, pct: kind === '기본' ? o.base! : o.max! } }) as Judgement;
  it('다르면 답에 적힌 날짜를 말하고, 이유를 단정하지 않는다', () => {
    const text = explain(judged('공시와 다름', 1.32, option(1.11), '최고'), '1월 3일 기준');
    expect(text).toBe('AI 답에는 "1월 3일 기준"이라고 적혀 있어요. 지금 공시는 1.11%예요. 그 뒤에 금리가 바뀌었을 수도 있어요.');
  });
  it('날짜가 없으면 확인하지 못했다고 말한다', () => {
    expect(explain(judged('공시와 다름', 1.32, option(1.11), '최고'), null)).toBe(
      '지금 공시는 1.11%예요. AI 답에 자료 날짜가 없어서 왜 다른지는 확인하지 못했어요.',
    );
  });
  it('공시의 기본과 최고가 다르면 둘 다 말한다', () => {
    expect(explain(judged('공시와 다름', 1.32, option(1.05, 1.25), '최고'), null)).toContain('지금 공시는 기본 1.05%, 최고 1.25%예요.');
  });
  it('최고금리만 말한 경우와 같은 경우', () => {
    expect(explain(judged('최고금리만 말함', 1.25, option(1.05, 1.25)), null)).toBe(
      '1.25%는 우대조건을 모두 채워야 받는 최고금리예요. 조건 없이 받는 기본금리는 1.05%예요.',
    );
    expect(explain(judged('공시와 같음', 1.05, option(1.05, 1.25)), null)).toBe('AI가 말한 금리와 지금 공시가 같아요. 우대조건을 모두 채우면 1.25%까지 받아요.');
    expect(explain(judged('공시와 같음', 1.05, option(1.05)), null)).toBe('AI가 말한 금리와 지금 공시가 같아요.');
  });
});

describe('readable', () => {
  it('인용문에서 서식 기호, 링크, 표의 세로줄을 뺀다', () => {
    expect(readable('**가나은행 하늘예금**은 연 1.1%입니다. ([a.kr](https://a.kr/x))[2]')).toBe('가나은행 하늘예금은 연 1.1%입니다.');
    expect(readable('| 가나은행 _XAbC_33 | 하늘예금 | 1.1% |')).toBe('가나은행 · 하늘예금 · 1.1%');
  });
});
