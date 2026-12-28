import { describe, expect, it } from 'vitest';
import { fetchProducts } from '../src/lib/finlife.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const page = (now: number, max: number, over: object = {}) =>
  new Response(
    JSON.stringify({
      result: {
        err_cd: '000',
        err_msg: '정상',
        max_page_no: max,
        now_page_no: now,
        baseList: [{ dcls_month: '202701', fin_co_no: '0000001', fin_prdt_cd: `P${now}`, kor_co_nm: '가나은행', fin_prdt_nm: `하늘예금${now}`, spcl_cnd: '없음', max_limit: 5000000, join_member: '개인', join_deny: '3', join_way: '영업점, 스마트폰' }],
        optionList: [
          { fin_co_no: '0000001', fin_prdt_cd: `P${now}`, save_trm: '12', intr_rate: 1.05, intr_rate2: 1.25, intr_rate_type_nm: '단리' },
          { fin_co_no: '0000002', fin_prdt_cd: `P${now}`, save_trm: '12', intr_rate: 9, intr_rate2: 9, intr_rate_type_nm: '단리' },
        ],
        ...over,
      },
    }),
  );

function fake(make: (url: URL) => Response) {
  const urls: URL[] = [];
  const agents: (string | null)[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    urls.push(new URL(String(url)));
    agents.push(new Headers(init?.headers).get('user-agent'));
    return make(urls.at(-1)!);
  };
  return { deps: { fetch: fetch as typeof globalThis.fetch, sleep: async () => {}, apiKey: 'secret-key' }, urls, agents };
}

describe('fetchProducts', () => {
  it('은행과 저축은행의 예금·적금을 모든 쪽에서 받는다', async () => {
    const { deps, urls, agents } = fake((u) => page(Number(u.searchParams.get('pageNo')), u.searchParams.get('topFinGrpNo') === '030300' ? 2 : 1));
    const products = await fetchProducts(deps);
    expect(urls).toHaveLength(6);
    expect(products.filter((p) => p.type === '예금')).toHaveLength(3);
    expect(products.filter((p) => p.type === '적금')).toHaveLength(3);
    expect(agents.every((a) => a?.includes('grate'))).toBe(true);
  });

  it('회사 번호와 상품 코드가 모두 같은 금리만 붙인다', async () => {
    const { deps } = fake((u) => page(Number(u.searchParams.get('pageNo')), 1));
    expect((await fetchProducts(deps))[0]).toMatchObject({
      type: '예금',
      finCoNo: '0000001',
      finPrdtCd: 'P1',
      company: '가나은행',
      name: '하늘예금1',
      month: '202701',
      limit: 5000000,
      members: '개인',
      restricted: true,
      ways: ['영업점', '스마트폰'],
      options: [{ months: 12, base: 1.05, max: 1.25 }],
    });
  });

  it('공시되지 않은 금리(null)는 0이 아니라 null로 둔다', async () => {
    const { deps } = fake(() =>
      page(1, 1, { optionList: [{ fin_co_no: '0000001', fin_prdt_cd: 'P1', save_trm: '6', intr_rate: null, intr_rate2: 1.1, intr_rate_type_nm: '단리' }] }),
    );
    expect((await fetchProducts(deps))[0].options).toMatchObject([{ months: 6, base: null, max: 1.1 }]);
  });

  it('가입 방법이 공시에 없으면 빈 배열로 둔다', async () => {
    const { deps } = fake(() => page(1, 1, { baseList: [{ fin_co_no: '0000001', fin_prdt_cd: 'P1', kor_co_nm: '가나은행', fin_prdt_nm: '하늘예금' }] }));
    expect((await fetchProducts(deps))[0].ways).toEqual([]);
  });

  it('오류 응답이면 이유와 함께 실패하고, 메시지에 키를 넣지 않는다', async () => {
    const { deps } = fake(() => page(1, 1, { err_cd: '010', err_msg: '등록되지 않은 인증키' }));
    const err = await fetchProducts(deps).catch((e) => e);
    expect(err.message).toContain('등록되지 않은 인증키');
    expect(err.message).not.toContain('secret-key');
  });

  it('연결이 실패해도 메시지에 키를 넣지 않는다', async () => {
    const { deps } = fake((u) => {
      throw new Error(`fetch failed: ${u}`);
    });
    const err = await fetchProducts(deps).catch((e) => e);
    expect(err.message).toContain('금감원');
    expect(`${err.message}${err.cause ?? ''}`).not.toContain('secret-key');
  });
});
