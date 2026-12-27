// AI 답이 우대조건을 어디까지 적었는지 센다. 분류는 손으로 하고(docs/데이터-약속.md), 여기서는 세기만 한다.
export const SAID = ['조건의 몫을 적음', '빼면 알 수 있음', '조건 이름만 적음', '우대조건만 언급', '언급 없음'] as const;
export type Mention = {
  week: string;
  model: string;
  said: (typeof SAID)[number];
  /** 답 원문에 그대로 있는 글. 언급이 없으면 null */
  quote: string | null;
  /** 인용문만으로는 분류한 이유를 알기 어려울 때만 */
  note: string | null;
};

export function tallyMentions(items: Mention[]) {
  const groups = SAID.map((said) => ({ said, items: items.filter((x) => x.said === said) })).filter((g) => g.items.length);
  const count = (...of: Mention['said'][]) => items.filter((x) => of.includes(x.said)).length;
  const weeks = [...new Set(items.map((x) => x.week))].sort();
  return {
    total: items.length,
    /** 조건 이름을 하나라도 든 답 */
    named: count('조건의 몫을 적음', '빼면 알 수 있음', '조건 이름만 적음'),
    /** 그 조건이 금리를 얼마나 올리는지 직접 적은 답 */
    stated: count('조건의 몫을 적음'),
    weeks: { count: weeks.length, from: weeks[0], to: weeks.at(-1)! },
    groups,
  };
}
