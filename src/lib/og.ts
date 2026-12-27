// 상품마다 다른 공유 그림. 이름은 AI가 말한 그대로 쓰고, 금리와 공시 값은 넣지 않는다.
import { fullName, productPath } from './address.ts';

type Match = { bank: string; product: string; type: string; fin_co_no: string | null; fin_prdt_cd: string | null };

/** "/deposit/a-1/" → "/og/deposit/a-1.png" */
export const imagePath = (path: string) => `/og${path.replace(/\/$/, '')}.png`;

export function ogImages(matches: Match[]): { path: string; name: string }[] {
  const names = new Map<string, string>();
  for (const { bank, product, type, fin_co_no, fin_prdt_cd } of matches) {
    if (!fin_co_no || !fin_prdt_cd) continue;
    const path = imagePath(productPath({ type: type as '예금' | '적금', finCoNo: fin_co_no, finPrdtCd: fin_prdt_cd }));
    if (!names.has(path)) names.set(path, fullName(bank, product));
  }
  return [...names].map(([path, name]) => ({ path, name }));
}
