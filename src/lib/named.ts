// 은행 이름이 AI 답에 나왔는지 본다. 이름은 data/named-banks.json에 주마다 적어 둔다.
import { bankKey } from './link.ts';

export type NamedWeek = {
  week: string;
  /** 그 주에 모은 답의 수 */
  answers: number;
  /** 답에 적힌 은행 이름. AI가 쓴 그대로 */
  banks: string[];
};
export type Named = '이번 주에 나옴' | '이번 주에 안 나옴' | '한 번도 안 나옴';

/** 같은 은행을 여러 이름으로 적었으면 가장 긴 이름 하나만 남긴다. */
export function namesOf(banks: string[]): string[] {
  const names = new Map<string, string>();
  for (const bank of banks) {
    const key = bankKey(bank);
    if (bank.length > (names.get(key)?.length ?? 0)) names.set(key, bank);
  }
  return [...names.values()];
}

/** 공시의 회사 이름으로 찾는 함수를 만든다. 가장 최근 주를 이번 주로 본다. */
export function namedIn(weeks: NamedWeek[]): (company: string) => Named {
  const sorted = [...weeks].sort((a, b) => (a.week < b.week ? -1 : 1));
  const now = new Set(sorted.at(-1)?.banks.map(bankKey));
  const ever = new Set(sorted.flatMap((w) => w.banks.map(bankKey)));
  return (company) => {
    const key = bankKey(company);
    return now.has(key) ? '이번 주에 나옴' : ever.has(key) ? '이번 주에 안 나옴' : '한 번도 안 나옴';
  };
}
