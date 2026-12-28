import { describe, expect, it } from 'vitest';
import type { Option, Product } from '../src/lib/finlife.ts';
import type { Judgement } from '../src/lib/judge.ts';
import { amountText, conditionText, explain, longDate, readable } from '../src/lib/screen.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const option = (base: number, max = base, months = 12): Option => ({ months, base, max, interest: '단리', saving: null });
const product = (finCoNo: string, name: string, options: Option[], over: Partial<Product> = {}): Product => ({
  type: '예금', finCoNo, finPrdtCd: name, company: `${finCoNo}은행`, name, month: '202701', conditions: '', limit: null, members: '', restricted: false, options, ...over,
});

describe('explain', () => {
  const judged = (verdict: '공시와 같음' | '최고금리만 말함' | '공시와 다름', ai: number, o: Option, kind: '기본' | '최고' = '기본') =>
    ({ verdict, option: o, product: product('가', 'x', [o]), ai: { kind: '최고', pct: ai }, official: { kind, pct: kind === '기본' ? o.base! : o.max! } }) as Judgement;
  it('다르면 답에 적힌 날짜를 말하고, 이유를 단정하지 않는다', () => {
    const text = explain(judged('공시와 다름', 1.32, option(1.11), '최고'), '1월 3일 기준');
    expect(text).toBe('AI 답에는 "1월 3일 기준"이라고 적혀 있어요. 지금 공시는 1.11%예요. 그 뒤에 금리가 바뀌었을 수도 있어요.');
  });
  it('날짜의 끝 글자에 맞춰 "이라고"와 "라고"를 고른다', () => {
    const said = (asOf: string) => explain(judged('공시와 다름', 1.32, option(1.11), '최고'), asOf);
    expect(said('1월 자료')).toContain('"1월 자료"라고 적혀');
    expect(said('1월 현재')).toContain('"1월 현재"라고 적혀');
    expect(said('1월 3일')).toContain('"1월 3일"이라고 적혀');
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
    expect(readable('*하늘예금*은 1.1% \\~ 1.2%\\(우대 포함\\)')).toBe('하늘예금은 1.1% ~ 1.2%(우대 포함)');
  });
});

describe('amountText', () => {
  it.each([
    [10_000, '1만 원'],
    [10_000_000, '1,000만 원'],
    [100_000_000, '1억 원'],
    [150_000_000, '1억 5,000만 원'],
    [10_000_000_000, '100억 원'],
  ])('%d원을 만과 억으로 읽기 좋게 적는다', (amount, text) => {
    expect(amountText(amount)).toBe(text);
  });

  it('만 원으로 떨어지지 않으면 원까지 그대로 적는다', () => {
    expect(amountText(10_005_000)).toBe('10,005,000원');
  });
});

describe('longDate', () => {
  it('연도까지 적고 앞의 0은 뺀다', () => {
    expect(longDate('2027-01-05')).toBe('2027년 1월 5일');
    expect(longDate('2027-11-20')).toBe('2027년 11월 20일');
  });
});

describe('conditionText', () => {
  it('"없음"만 적힌 우대조건은 보여 주지 않는다', () => {
    for (const none of ['없음', '해당사항 없음', '우대조건\n없음', '- 없음', '-', '해당무', '우대사항없음', '']) expect([none, conditionText(none)]).toEqual([none, null]);
  });
  it('나머지는 줄을 살려 그대로 보여 준다', () => {
    expect(conditionText(' 첫 거래 0.1%\r\n\n\n알림 동의 0.1% ')).toBe('첫 거래 0.1%\n알림 동의 0.1%');
    expect(conditionText('창구전용상품')).toBe('창구전용상품');
  });
});
