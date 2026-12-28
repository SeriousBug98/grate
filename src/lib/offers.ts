// 고른 조건으로 받는 금리를 계산한다. 빌드와 브라우저가 같이 쓴다.
import type { Bonus, Chip } from './conditions.ts';
import type { Named } from './named.ts';

export type Offer = {
  id: string;
  /** 금감원 회사 번호 */
  bank: string;
  company: string;
  name: string;
  base: number;
  max: number;
  /** 조건별 금리를 읽지 못했으면 null */
  bonuses: Bonus[] | null;
  limit: number | null;
  /** 가입 대상에 제한이 있으면 그 원문 */
  members: string | null;
  /** 이 서비스의 상품 페이지 주소 */
  path: string;
  /** 은행 이름이 AI 답에 나왔는지 */
  named: Named;
};

export const applied = (o: Offer, chips: Chip[]) => (o.bonuses ?? []).filter((b) => chips.includes(b.chip));

/** 기본금리 + 고른 조건의 금리. 최고금리를 넘지 않는다. */
export function rateFor(o: Offer, chips: Chip[]): number {
  const extra = applied(o, chips).reduce((sum, b) => sum + b.pct, 0);
  return Math.round(Math.min(o.base + extra, o.max) * 100) / 100;
}
