import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import named from '../data/named-banks.json';

it('답에 나온 은행 표가 가장 최근 주의 답까지 들어 있다. 없으면 npm run banks', () => {
  const weeks = readdirSync('data/answers').filter((d) => /^\d{4}/.test(d)).sort();
  expect(named.weeks.at(-1)!.week).toBe(weeks.at(-1));
  expect(JSON.parse(readFileSync(`data/answers/${weeks.at(-1)}/financial-banks-transactional-general.json`, 'utf8')).week).toBe(weeks.at(-1));
});
