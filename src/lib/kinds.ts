// AI가 기본금리인지 최고금리인지 적은 답과 안 적은 답이 지금 공시와 얼마나 다른지 센다.
import type { Rate, Verdict } from './judge.ts';

type Answer = { model: string; rates: Rate[]; verdict: Verdict };

export function tallyKinds(answers: Answer[]) {
  const isUnnamed = (a: Answer) => a.rates.some((r) => r.kind === '모름');
  // "최고금리만 말함"은 말한 금리가 공시에 있으므로 다른 것으로 세지 않는다
  const count = (list: Answer[]) => ({ total: list.length, wrong: list.filter((a) => a.verdict === '공시와 다름').length });
  const unnamed = answers.filter(isUnnamed);
  const models = [...new Set(unnamed.map((a) => a.model))].map((model) => ({ model, count: unnamed.filter((a) => a.model === model).length }));
  return {
    unnamed: count(unnamed),
    named: count(answers.filter((a) => !isUnnamed(a))),
    /** 안 적은 답의 절반 넘게를 낸 AI. 차이가 적는 방식이 아니라 AI 때문일 수 있음을 알릴 때 쓴다 */
    mostly: models.find((m) => m.count * 2 > unnamed.length) ?? null,
  };
}
