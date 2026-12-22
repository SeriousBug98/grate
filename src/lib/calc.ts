/** 이자소득세 14% + 지방소득세 1.4% */
export const TAX_RATE = 0.154;

/**
 * 예금(목돈을 한 번에 넣는 상품)의 세후 이자. 단리.
 * 적금에는 쓰지 않는다: 매달 나눠 넣어 이자가 이 값의 절반 정도가 된다.
 * @param principal 원금(원)
 * @param annualRatePct 연 금리(퍼센트). 4.05는 연 4.05%
 * @param months 예치 기간(개월)
 * @returns 세후 이자(원), 원 단위 반올림
 */
export function afterTaxInterestDeposit(
  principal: number,
  annualRatePct: number,
  months: number,
): number {
  const preTax = principal * (annualRatePct / 100) * (months / 12);
  return Math.round(preTax * (1 - TAX_RATE));
}
