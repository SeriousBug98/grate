// 고른 조건으로 예금을 비교한다. 빌드와 브라우저가 같이 쓴다.
import { afterTaxInterestDeposit } from './calc.ts';
import { CHIPS, type Bonus, type Chip } from './conditions.ts';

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
  /** 이 서비스에 상품 페이지가 있으면 그 주소 */
  path: string | null;
};

export const applied = (o: Offer, chips: Chip[]) => (o.bonuses ?? []).filter((b) => chips.includes(b.chip));

/** 기본금리 + 고른 조건의 금리. 최고금리를 넘지 않는다. */
export function rateFor(o: Offer, chips: Chip[]): number {
  const extra = applied(o, chips).reduce((sum, b) => sum + b.pct, 0);
  return Math.round(Math.min(o.base + extra, o.max) * 100) / 100;
}

/** 내 상품보다 금리가 높은 예금. 같은 은행 1개, 다른 은행 2개(은행마다 하나). */
export function higherOffers(mine: Offer, offers: Offer[], chips: Chip[]): { sameBank: Offer | null; others: Offer[] } {
  const floor = rateFor(mine, chips);
  const sorted = offers
    .filter((o) => rateFor(o, chips) > floor)
    .sort((a, b) => rateFor(b, chips) - rateFor(a, chips) || b.base - a.base || (a.id < b.id ? -1 : 1));
  const best = sorted.filter((o, i) => sorted.findIndex((x) => x.bank === o.bank) === i);
  return {
    sameBank: best.find((o) => o.bank === mine.bank) ?? null,
    others: best.filter((o) => o.bank !== mine.bank).slice(0, 2),
  };
}

/** 어떤 조건을 골라도 화면에 나올 수 있는 예금만 추린다. 브라우저로 보낼 양을 줄인다. */
export function neededOffers(mines: Offer[], offers: Offer[]): Offer[] {
  const ids = new Set(mines.map((m) => m.id));
  for (let bits = 0; bits < 2 ** CHIPS.length; bits++) {
    const chips = CHIPS.filter((_, i) => bits & (1 << i));
    for (const mine of mines) {
      const { sameBank, others } = higherOffers(mine, offers, chips);
      for (const o of [sameBank, ...others]) if (o) ids.add(o.id);
    }
  }
  return offers.filter((o) => ids.has(o.id));
}

export type Row = { id: string; where: string; title: string; rate: number; diff: number | null; notes: string[] };

/** 화면에 보여 줄 줄. 첫 줄은 내 상품이고, 나머지는 세후 이자 차이를 함께 준다. */
export function offerRows(mine: Offer, offers: Offer[], chips: Chip[], principal: number, months: number): Row[] {
  const { sameBank, others } = higherOffers(mine, offers, chips);
  const interest = (o: Offer) => afterTaxInterestDeposit(Math.min(principal, o.limit ?? Infinity), rateFor(o, chips), months);
  const row = (where: string, o: Offer): Row => ({
    id: o.id,
    where,
    title: `${o.company} ${o.name}`,
    rate: rateFor(o, chips),
    diff: o === mine ? null : interest(o) - interest(mine),
    notes: [
      ...applied(o, chips).map((b) => `${b.chip} +${b.pct.toFixed(2)}%p 포함. 공시 문장: "${b.text}"`),
      ...(o.bonuses ? [] : [`조건별 금리를 읽지 못해 기본금리로 비교했어요. 공시 최고금리는 ${o.max.toFixed(2)}%예요.`]),
      ...(o.members ? [`가입 대상: ${o.members}`] : []),
      ...(o.limit && principal > o.limit ? [`${o.limit.toLocaleString('ko-KR')}원까지만 넣을 수 있어서 이자도 그만큼만 계산했어요.`] : []),
    ],
  });
  return [row('이 상품', mine), ...(sameBank ? [row('같은 은행', sameBank)] : []), ...others.map((o) => row('다른 은행', o))];
}
