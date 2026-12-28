import { describe, expect, it } from 'vitest';
import { askText } from '../src/lib/ask.ts';
import type { Offer } from '../src/lib/offers.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const offer = (over: Partial<Offer> = {}): Offer => ({
  id: '가-1', bank: '가', company: '가나은행', name: '하늘예금', base: 1.1, max: 1.1, bonuses: [], limit: null, members: null, path: '/', named: '이번 주에 안 나옴', ...over,
});
const first = { chip: '첫 거래' as const, pct: 0.2 };
const online = { chip: '비대면 가입' as const, pct: 0.1 };
const ask = (o: Offer, chips: Parameters<typeof askText>[1] = [], principal = 10_000_000) => askText(o, chips, principal, 12, '2027년 1월');

describe('askText', () => {
  it('상품, 기간, 금액과 공시 출처를 함께 적는다', () => {
    const text = ask(offer());
    expect(text).toContain('가나은행 하늘예금 12개월');
    expect(text).toContain('1,000만 원');
    expect(text).toContain('금융감독원 금융상품 한눈에, 2027년 1월 공시');
  });
  it('우대금리가 없는 상품은 기본금리만 묻는다', () => {
    const text = ask(offer());
    expect(text).toContain('지금 가입하면 연 1.10%가 맞나요?');
    expect(text).not.toContain('최고금리');
  });
  it('고른 조건은 조건마다 몇 %p인지 적고, 더한 금리가 맞는지 묻는다', () => {
    const text = ask(offer({ max: 1.6, bonuses: [first, online] }), ['첫 거래', '비대면 가입']);
    expect(text).toContain('기본금리 연 1.10%에 처음 거래 +0.20%p, 앱으로 가입 +0.10%p를 더해 연 1.40%가 맞나요?');
  });
  it('최고금리에 못 미치면 나머지 조건과 조건마다의 금리를 묻는다', () => {
    const question = '최고금리 연 1.60%를 받으려면 어떤 조건을 채워야 하고, 조건마다 금리가 얼마씩 올라가나요?';
    expect(ask(offer({ max: 1.6, bonuses: null }), ['첫 거래'])).toContain(question);
    expect(ask(offer({ max: 1.3, bonuses: [first] }), ['첫 거래'])).not.toContain('최고금리 연');
  });
  it('가입 대상 제한과 한도를 넘는 금액은 따로 묻는다', () => {
    const o = offer({ limit: 5_000_000, members: '만 60세 이상' });
    expect(ask(o)).toContain('가입 대상이 "만 60세 이상"인데, 제가 가입할 수 있나요?');
    expect(ask(o)).toContain('500만 원까지만 넣을 수 있나요?');
    expect(ask(o, [], 5_000_000)).not.toContain('까지만');
  });
  it('조건을 더한 금리가 최고금리를 넘으면 최고금리까지만 받는지 묻는다', () => {
    const text = ask(offer({ max: 1.3, bonuses: [first, online] }), ['첫 거래', '비대면 가입']);
    expect(text).toContain('앱으로 가입 +0.10%p를 더하면');
    expect(text).toContain('최고금리인 연 1.30%까지만');
    expect(ask(offer({ max: 1.4, bonuses: [first, online] }), ['첫 거래', '비대면 가입'])).not.toContain('까지만');
  });
  it('가입 대상에 제한이 있는데 공시에 내용이 비어 있으면 빈 줄을 남기지 않고 가입할 수 있는지 묻는다', () => {
    const text = ask(offer({ members: '' }));
    expect(text).toContain('가입 대상에 제한이 있다고 되어 있는데, 제가 가입할 수 있나요?');
    expect(text).not.toMatch(/^\d+\. *$/m);
  });
  it('금액을 안 적었으면 금액 없이 묻는다', () => {
    const text = ask(offer(), [], 0);
    expect(text).toContain('가나은행 하늘예금 12개월에 맡기려고 해요.');
    expect(text).not.toContain('만 원');
  });
  it('질문에 1번부터 차례로 번호를 붙인다', () => {
    const numbers = [...ask(offer({ max: 1.6, bonuses: null, members: 'x' })).matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    expect(numbers.length).toBeGreaterThan(3);
  });
});
