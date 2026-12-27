// 담아 둔 상품. 브라우저에는 상품 주소, 금액, 담은 주만 남기고 공시 금리는 남기지 않는다.
import { afterTaxInterestDeposit } from './calc.ts';
import type { History } from './history.ts';
import { amountText, officialText, rangeText, shortDate, won } from './screen.ts';

export type Kept = { path: string; amount: number; week: string };
/** 견줄 때 쓰는 상품의 값. 화면을 만들 때마다 새로 넣는다 */
export type KeptProduct = {
  name: string;
  deposit: boolean;
  /** AI가 이 상품을 말한 주마다 가장 낮은 금리와 높은 금리 */
  weeks: Omit<History['weeks'][number], 'points'>[];
  /** 지금 공시. 없으면 null */
  now: { months: number; base: number; max: number; limit: number | null } | null;
};

/** 저장한 글을 읽는다. 사람이 고쳤거나 망가진 값은 버린다. */
export function readKept(json: string | null): Kept[] {
  try {
    const list = JSON.parse(json ?? '[]');
    return list.filter((k: Kept | null) => k && /^\/(deposit|saving)\//.test(k.path) && Number.isFinite(k.amount) && /^\d{4}-\d\d-\d\d$/.test(k.week));
  } catch {
    return [];
  }
}

export function toggleKept(list: Kept[], item: Kept): Kept[] {
  return list.some((k) => k.path === item.path) ? list.filter((k) => k.path !== item.path) : [item, ...list];
}

/** @param week 화면에 있는 가장 최근 주 */
export function keptLines(kept: Kept, { weeks, now, deposit }: KeptProduct, week: string): string[] {
  const said = (at: string) => {
    const found = weeks.find((w) => w.week === at);
    return `${shortDate(at)} 주에는 ${found ? `AI가 ${rangeText(found.low, found.high)}로 말했어요` : 'AI 답에 나오지 않았어요'}.`;
  };
  const answers = kept.week < week ? `담은 ${said(kept.week)} ${said(week)}` : `${shortDate(kept.week)} 주에 담았어요. 새 주의 AI 답을 넣으면 여기서 견줘 드려요.`;
  if (!now) return [answers, '지금 공시에서는 금리를 찾을 수 없어요.'];
  if (!deposit) return [answers, officialText(now.base, now.max)];
  const put = Math.min(kept.amount, now.limit ?? Infinity);
  const interest = won(afterTaxInterestDeposit(put, now.base, now.months));
  return [answers, `${officialText(now.base, now.max)} ${put < kept.amount ? '한도인 ' : ''}${amountText(put)}을 조건 없이 ${now.months}개월 넣으면 세후 이자는 ${interest}이에요.`];
}
