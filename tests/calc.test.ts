import { describe, expect, it } from 'vitest';
import { TAX_RATE, afterTaxInterestDeposit } from '../src/lib/calc';

describe('afterTaxInterestDeposit (예금, 단리, 세후)', () => {
  it('세율은 15.4%', () => {
    expect(TAX_RATE).toBe(0.154);
  });

  it('1,000만원, 연 4.05%, 12개월 → 342,630원', () => {
    // 10,000,000 × 0.0405 × 12/12 = 405,000 → × 0.846 = 342,630
    expect(afterTaxInterestDeposit(10_000_000, 4.05, 12)).toBe(342_630);
  });

  it('1,000만원, 연 3.00%, 6개월 → 126,900원', () => {
    // 10,000,000 × 0.03 × 6/12 = 150,000 → × 0.846 = 126,900
    expect(afterTaxInterestDeposit(10_000_000, 3.0, 6)).toBe(126_900);
  });

  it('원 단위로 반올림한다(버림 아님): 1,234,567원, 연 4.20%, 12개월 → 43,867원', () => {
    // 1,234,567 × 0.042 × 0.846 = 43,866.63… → 반올림 43,867 (버림이면 43,866)
    expect(afterTaxInterestDeposit(1_234_567, 4.2, 12)).toBe(43_867);
  });
});
