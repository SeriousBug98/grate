// 붙여 넣은 답과 견줄 공시를 은행마다 나눈다. 빌드할 때 만들고, 브라우저는 필요한 은행의 것만 받는다.
import { productPath } from './address.ts';
import type { Product } from './finlife.ts';

export type Listed = Product & {
  /** 이 서비스에 상품 페이지가 있으면 그 주소 */
  path: string | null;
};

/** @param pages 상품 페이지가 있는 주소 */
export function byBank(products: Product[], pages: Set<string>): Map<string, Listed[]> {
  const banks = new Map<string, Listed[]>();
  for (const p of products) {
    const path = productPath(p);
    // 화면에 쓰지 않는 우대조건 문장과 가입 대상은 내보내지 않는다
    const listed = { ...p, conditions: '', members: '', path: pages.has(path) ? path : null };
    banks.set(p.finCoNo, [...(banks.get(p.finCoNo) ?? []), listed]);
  }
  return banks;
}
