// 한 상품을 여러 주에 걸쳐 AI들이 몇 %로 말했는지 모은다. 지난 주의 답에는 판정을 붙이지 않는다.
import type { Rate } from './judge.ts';

export type Said = { week: string; model: string; rates: Rate[]; asOf: string | null };
export type Point = { pct: number; isMax: boolean; count: number };
export type History = {
  weeks: { week: string; low: number; high: number; points: Point[] }[];
  answers: number;
  /** 언제 자료인지 적지 않은 답의 수 */
  undated: number;
  /** 같은 종류(기본끼리, 최고끼리)의 금리를 말한 AI가 둘 이상인 주의 수 */
  compared: number;
  /** 그 가운데 AI들이 함께 말한 금리가 없는 주의 수 */
  split: number;
  rows: Said[];
};

function disagreement(rows: Said[]): Pick<History, 'compared' | 'split'> {
  let compared = 0;
  let split = 0;
  for (const week of new Set(rows.map((r) => r.week))) {
    const kinds = (['기본', '최고'] as const)
      .map((kind) => {
        const byModel = new Map<string, Set<number>>();
        for (const r of rows) {
          if (r.week !== week) continue;
          for (const x of r.rates) if (x.kind === kind) byModel.set(r.model, (byModel.get(r.model) ?? new Set<number>()).add(x.pct));
        }
        return [...byModel.values()];
      })
      .filter((said) => said.length > 1);
    if (!kinds.length) continue;
    compared++;
    if (kinds.some(([one, ...others]) => ![...one].some((pct) => others.every((s) => s.has(pct))))) split++;
  }
  return { compared, split };
}

/** 주마다 답에 나온 금리를 모은다. 답 하나에 금리가 여럿이면 가장 높은 것을 쓴다. */
export function byWeek(said: Said[]): History['weeks'] {
  return [...new Set(said.map((r) => r.week))].sort().map((week) => {
    const points: Point[] = [];
    for (const { rates } of said.filter((r) => r.week === week)) {
      const top = Math.max(...rates.map((r) => r.pct));
      const isMax = rates.some((r) => r.kind === '최고' && r.pct === top);
      const same = points.find((p) => p.pct === top && p.isMax === isMax);
      if (same) same.count++;
      else points.push({ pct: top, isMax, count: 1 });
    }
    points.sort((a, b) => a.pct - b.pct);
    return { week, low: points[0].pct, high: points.at(-1)!.pct, points };
  });
}

/** 두 주 이상 나온 상품만 돌려준다. */
export function summarize(said: Said[]): History | null {
  const rows = [...said].sort((a, b) => (a.week === b.week ? 0 : a.week < b.week ? -1 : 1));
  const weeks = byWeek(rows);
  if (weeks.length < 2) return null;
  return { weeks, answers: rows.length, undated: rows.filter((r) => !r.asOf).length, ...disagreement(rows), rows };
}
