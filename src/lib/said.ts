// AI 답에 나온 상품을 지금 공시와 견줘 세 묶음으로 나눈다.
import { productPath } from './address.ts';
import type { Judgement, Rate, Verdict } from './judge.ts';
import { pct } from './screen.ts';

type Compared = Extract<Judgement, { ai: unknown }>;
/** official은 공시에 없으면 null */
export type Pair = { kind: Rate['kind']; ai: number; official: number | null; note: string | null };
type Answer = { ai: string; bank: string; product: string | null; rates: Rate[]; judgement: Judgement };
export type SaidProduct = {
  name: string;
  path: string | null;
  /** 말한 금리마다 한 줄 */
  lines: (Omit<Pair, 'kind'> & { who: { ai: string; kind: Rate['kind'] }[] })[];
  /** 다르게 말한 AI가 있을 때, 공시와 같게 말한 AI */
  agreed: string[];
};
export type SaidGroup = { title: '금리가 달라요' | '금리가 같아요' | '공시에 없어요'; products: SaidProduct[] };

/** 나란히 놓을 두 금리. 최고금리만 말한 답은 공시의 최고금리와 견준다. */
export function pair(j: Compared): Pair {
  const { base, max } = j.option;
  if (j.verdict === '최고금리만 말함') return { kind: j.ai.kind, ai: j.ai.pct, official: max, note: `조건 없이는 ${pct(base!)}` };
  const note = j.verdict === '공시와 같음' && max! > base! ? `조건을 모두 채우면 최고 ${pct(max!)}` : null;
  return { kind: j.ai.kind, ai: j.ai.pct, official: j.official.pct, note };
}

/** 공시와 다르게 말한 답 중 두 금리의 차이가 가장 큰 것. 없으면 undefined */
export function farthest<T extends { judgement: Judgement }>(answers: T[]): T | undefined {
  const far = ({ judgement: j }: T) => (j.verdict === '공시와 다름' ? Math.abs(j.ai.pct - j.official.pct) : 0);
  return answers.filter((a) => far(a) > 0).sort((a, b) => far(b) - far(a))[0];
}

const WHY_NOT: Partial<Record<Verdict, string>> = { '상품명 없음': '상품 이름은 말하지 않았어요', '예금 아님': '은행 예금이 아닌 상품이에요' };

const gap = (p: SaidProduct) => Math.max(...p.lines.map((l) => Math.abs(l.ai - (l.official ?? l.ai))));

/** @param nameOf 상품 주소로 공시의 상품 이름을 찾는다 */
export function groupSaid(answers: Answer[], nameOf: (path: string) => string): SaidGroup[] {
  const byProduct = new Map<string, Answer[]>();
  for (const a of answers) {
    const key = 'ai' in a.judgement ? productPath(a.judgement.product) : `${a.bank} ${a.product ?? ''}`.trim();
    byProduct.set(key, [...(byProduct.get(key) ?? []), a]);
  }
  const groups: SaidGroup[] = (['금리가 달라요', '금리가 같아요', '공시에 없어요'] as const).map((title) => ({ title, products: [] }));
  for (const [key, list] of byProduct) {
    const wrong = list.filter((a) => a.judgement.verdict === '공시와 다름');
    const shown = wrong.length ? wrong : list;
    const lines: SaidProduct['lines'] = [];
    for (const a of shown) {
      const top = a.rates.reduce((x, y) => (y.pct > x.pct ? y : x));
      const { kind, ...p }: Pair = 'ai' in a.judgement ? pair(a.judgement) : { kind: top.kind, ai: top.pct, official: null, note: WHY_NOT[a.judgement.verdict] ?? null };
      const same = lines.find((l) => l.ai === p.ai && l.official === p.official);
      if (!same) lines.push({ ...p, who: [{ ai: a.ai, kind }] });
      else if (!same.who.some((w) => w.ai === a.ai)) same.who.push({ ai: a.ai, kind });
    }
    const linked = 'ai' in list[0].judgement;
    groups[linked ? (wrong.length ? 0 : 1) : 2].products.push({
      name: linked ? nameOf(key) : key,
      path: linked ? key : null,
      lines,
      agreed: wrong.length ? [...new Set(list.filter((a) => !wrong.includes(a)).map((a) => a.ai))] : [],
    });
  }
  groups[0].products.sort((a, b) => gap(b) - gap(a));
  return groups.filter((g) => g.products.length);
}
