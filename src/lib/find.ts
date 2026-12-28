// 내 조건으로 받을 수 있는 금리가 높은 예금을 찾는다. 빌드와 브라우저가 같이 쓴다.
import { CHIPS, type Chip } from './conditions.ts';
import { rateFor, type Offer } from './offers.ts';

export type Found = { offer: Offer; rate: number };

/** 은행마다 가장 높은 예금 하나를 높은 순서로. 누구나 가입할 수 있는 예금만 본다. */
export function bestByBank(offers: Offer[], chips: Chip[]): Found[] {
  const banks = new Set<string>();
  return offers
    .filter((offer) => !offer.members)
    .map((offer) => ({ offer, rate: rateFor(offer, chips) }))
    .sort((a, b) => b.rate - a.rate || b.offer.base - a.offer.base || (a.offer.id < b.offer.id ? -1 : 1))
    .filter(({ offer }) => !banks.has(offer.bank) && banks.add(offer.bank));
}

export const atLeast = (list: Found[], want: number) => list.filter(({ rate }) => rate >= want);

/** 같은 금리끼리 묶는다. list는 높은 순서여야 한다. */
export function byRate(list: Found[]): { rate: number; list: Found[] }[] {
  return [...new Set(list.map(({ rate }) => rate))].map((rate) => ({ rate, list: list.filter((x) => x.rate === rate) }));
}

/** 목록을 처음 열 때의 금리. 은행이 banks곳 이상 되는 가장 높은 0.05 단위 금리. 모자라면 모두 보이는 금리 */
export function startRate(list: Found[], banks: number): number | null {
  const last = list[Math.min(banks, list.length) - 1];
  return last ? Math.floor(Math.round(last.rate * 100) / 5) / 20 : null;
}

/** 어떤 조건을 골라도 목록에 나올 수 있는 예금만 추린다. 브라우저로 보낼 양을 줄인다. */
export function findable(offers: Offer[]): Offer[] {
  const ids = new Set<string>();
  for (let bits = 0; bits < 2 ** CHIPS.length; bits++) {
    const chips = CHIPS.filter((_, i) => bits & (1 << i));
    for (const { offer } of bestByBank(offers, chips)) ids.add(offer.id);
  }
  return offers.filter((o) => ids.has(o.id));
}
