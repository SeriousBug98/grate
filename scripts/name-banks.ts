// AI 답에 나온 은행 이름 뽑기: npm run banks
// raw/genrank/에 있는 주 가운데 data/named-banks.json에 없는 주를 더한다. 이미 있는 주는 고치지 않는다.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { NamedWeek } from '../src/lib/named.ts';
import { banksIn, type Answer } from './extract.ts';

const SLUG = 'financial-banks-transactional-general';
const FILE = 'data/named-banks.json';

const question = { slug: SLUG, text: '예적금 금리 높은 은행 추천해 줘', url: `https://www.genrank.com/ko-kr/q/${SLUG}` };
const weeks: NamedWeek[] = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')).weeks : [];
for (const week of readdirSync('raw/genrank').filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) {
  if (weeks.some((w) => w.week === week)) continue;
  const answers: Answer[] = JSON.parse(readFileSync(`raw/genrank/${week}/${SLUG}.json`, 'utf8')).responses;
  const banks = banksIn(answers.map((a) => a.response_text).join('\n'));
  weeks.push({ week, answers: answers.length, banks });
  console.log(`${week}: 답 ${answers.length}개, 은행 이름 ${banks.length}개`);
}
weeks.sort((a, b) => (a.week < b.week ? -1 : 1));
writeFileSync(FILE, JSON.stringify({ question, weeks }, null, 2) + '\n');
