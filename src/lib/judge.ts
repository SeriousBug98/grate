// AI가 말한 금리를 지금 공시와 비교해 판정한다. 규칙은 docs/데이터-약속.md에 있다.
import type { Option, Product } from './finlife.ts';

export type Verdict = '공시와 같음' | '최고금리만 말함' | '공시와 다름' | '공시에서 못 찾음' | '예금 아님' | '상품명 없음';
export type Rate = { kind: '기본' | '최고' | '모름'; pct: number };
type Said = { bank: string; product: string | null; type: '예금' | '적금' | '기타'; months: number | null; rates: Rate[] };
type Match = { bank: string; product: string; type: '예금' | '적금'; fin_co_no: string | null; fin_prdt_cd: string | null };

export type Judgement =
  | { verdict: '공시에서 못 찾음' | '예금 아님' | '상품명 없음' }
  | {
      verdict: '공시와 같음' | '최고금리만 말함' | '공시와 다름';
      /** 비교에 쓴 공시 금리 한 줄 */
      option: Option;
      /** 화면에 나란히 보여 줄 두 금리 */
      ai: Rate;
      official: Rate;
      product: Product;
    };

const DEFAULT_MONTHS = 12;
const equal = (a: number | null, b: number | null) => a !== null && b !== null && Math.round(a * 100) === Math.round(b * 100);

export function judge(said: Said, matches: Match[], products: Product[]): Judgement {
  if (said.type === '기타') return { verdict: '예금 아님' };
  if (!said.product) return { verdict: '상품명 없음' };
  const match = matches.find((m) => m.bank === said.bank && m.product === said.product && m.type === said.type);
  if (!match) throw new Error(`매칭표에 없음: ${said.bank} ${said.product}`);
  const product = products.find((p) => p.type === said.type && p.finCoNo === match.fin_co_no && p.finPrdtCd === match.fin_prdt_cd);
  const option = product && pickOption(product, said.months ?? DEFAULT_MONTHS);
  if (!product || !option || option.base === null || option.max === null) return { verdict: '공시에서 못 찾음' };

  const base: Rate = { kind: '기본', pct: option.base };
  const max: Rate = { kind: '최고', pct: option.max };
  const shared = { option, product };

  const onlyMax = said.rates.every((r) => equal(r.pct, max.pct)) && !equal(base.pct, max.pct);
  if (onlyMax) return { verdict: '최고금리만 말함', ai: said.rates[0], official: base, ...shared };

  const wrongs = said.rates.filter((r) =>
    r.kind === '모름' ? !equal(r.pct, base.pct) && !equal(r.pct, max.pct) : !equal(r.pct, r.kind === '기본' ? base.pct : max.pct),
  );
  // 둘 다 다르면 답에 적힌 순서와 관계없이 최고금리를 비교한다
  const wrong = wrongs.find((r) => r.kind === '최고') ?? wrongs[0];
  if (wrong) return { verdict: '공시와 다름', ai: wrong, official: wrong.kind === '기본' ? base : max, ...shared };

  const ai = said.rates.find((r) => equal(r.pct, base.pct)) ?? said.rates[0];
  return { verdict: '공시와 같음', ai, official: base, ...shared };
}

/** 기간을 말하지 않고 보여 줄 때 쓰는 줄. 12개월이 없으면 가장 가까운 기간을 쓴다. */
export function currentOption(product: Product): Option | undefined {
  const far = (months: number) => Math.abs(months - DEFAULT_MONTHS);
  return [...new Set(product.options.map((o) => o.months))]
    .sort((a, b) => far(a) - far(b))
    .map((months) => pickOption(product, months)!)
    .find((o) => o.base !== null && o.max !== null);
}

/** 같은 기간에 여러 줄이 있으면 정액적립식, 단리 순서로 먼저 쓴다. */
export function pickOption(product: Product, months: number): Option | undefined {
  const rank = (o: Option) => (o.saving === '자유적립식' ? 2 : 0) + (o.interest === '단리' ? 0 : 1);
  return product.options.filter((o) => o.months === months).sort((a, b) => rank(a) - rank(b))[0];
}
