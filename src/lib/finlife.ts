// 금감원 금융상품 한눈에 오픈API. 공시 데이터는 저장하지 않고 빌드할 때 받아 쓴다 (약관 제9조).
// 문서: https://finlife.fss.or.kr/finlife/api/fdrmDpstApi/list.do

export type Option = { months: number; base: number | null; max: number | null; interest: string; saving: string | null };
export type Product = {
  type: '예금' | '적금';
  finCoNo: string;
  finPrdtCd: string;
  company: string;
  name: string;
  /** 공시 기준월. 예: 202612 */
  month: string;
  /** 우대조건 원문 */
  conditions: string;
  /** 최고한도(원). 공시에 없으면 null */
  limit: number | null;
  /** 가입 대상 원문 */
  members: string;
  /** 누구나 가입할 수 있으면 false */
  restricted: boolean;
  /** 가입하는 곳. 예: 영업점, 스마트폰 */
  ways: string[];
  options: Option[];
};
export type Deps = { fetch: typeof fetch; sleep: (ms: number) => Promise<void>; apiKey: string };

const BASE = 'https://finlife.fss.or.kr/finlifeapi';
const APIS = [
  ['예금', 'depositProductsSearch'],
  ['적금', 'savingProductsSearch'],
] as const;
/** 은행, 저축은행 */
const GROUPS = ['020000', '030300'];
/** 짧은 시간에 몰아 보내면 IP가 일시 차단된다 */
const GAP_MS = 500;

/** 은행과 저축은행의 예금·적금 공시를 모두 받는다. */
export async function fetchProducts(deps: Deps): Promise<Product[]> {
  const products: Product[] = [];
  for (const [type, api] of APIS) {
    for (const group of GROUPS) {
      for (let page = 1, last = 1; page <= last; page++) {
        const result = await getPage(api, group, page, deps);
        last = Number(result.max_page_no);
        for (const b of result.baseList) {
          products.push({
            type,
            finCoNo: b.fin_co_no,
            finPrdtCd: b.fin_prdt_cd,
            company: b.kor_co_nm,
            name: b.fin_prdt_nm,
            month: b.dcls_month,
            conditions: b.spcl_cnd ?? '',
            limit: b.max_limit ?? null,
            members: b.join_member ?? '',
            restricted: b.join_deny !== '1',
            ways: (b.join_way ?? '').split(',').map((s: string) => s.trim()).filter(Boolean),
            options: result.optionList
              .filter((o: any) => o.fin_co_no === b.fin_co_no && o.fin_prdt_cd === b.fin_prdt_cd)
              .map((o: any) => ({
                months: Number(o.save_trm),
                base: o.intr_rate ?? null,
                max: o.intr_rate2 ?? null,
                interest: o.intr_rate_type_nm,
                saving: o.rsrv_type_nm ?? null,
              })),
          });
        }
        await deps.sleep(GAP_MS);
      }
    }
  }
  return products;
}

async function getPage(api: string, group: string, page: number, deps: Deps): Promise<any> {
  const where = `금감원 ${api} ${group} ${page}쪽`;
  const query = new URLSearchParams({ auth: deps.apiKey, topFinGrpNo: group, pageNo: String(page) });
  let body: any;
  try {
    // User-Agent가 없으면 응답 없이 연결이 끊긴다
    const res = await deps.fetch(`${BASE}/${api}.json?${query}`, {
      headers: { 'User-Agent': 'grate/0.1 (+https://grate-one.vercel.app)' },
      signal: AbortSignal.timeout(20_000),
    });
    body = await res.json();
  } catch (e) {
    // 원래 오류에는 키가 든 주소가 있을 수 있어 종류만 남긴다
    throw new Error(`${where}: 받지 못함 (${e instanceof Error ? e.name : '알 수 없음'})`);
  }
  if (body?.result?.err_cd !== '000') throw new Error(`${where}: ${body?.result?.err_msg ?? '알 수 없는 응답'}`);
  return body.result;
}
