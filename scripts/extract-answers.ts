// AI 답에서 상품과 금리 뽑기: npm run extract -- 2026-12-20
// raw/genrank/{주}/의 답 원문으로 data/answers/{주}/에 초안을 만든다.
// 파일이 이미 있으면 덮어쓰지 않고(사람이 고친 값을 지킨다) 원문과 맞는지만 확인한다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkItem, extractItems, missedLines, type Answer, type Item } from './extract.ts';

const SLUG = 'financial-banks-transactional-general';
const week = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(week ?? '')) throw new Error('주를 적어 주세요. 예: npm run extract -- 2026-12-20');

const raw = JSON.parse(readFileSync(join('raw', 'genrank', week, `${SLUG}.json`), 'utf8'));
const answers: Answer[] = raw.responses;
const dir = join('data', 'answers', week);
const file = join(dir, `${SLUG}.json`);

let items: Item[];
if (existsSync(file)) {
  items = JSON.parse(readFileSync(file, 'utf8')).items;
  console.log(`${file}: 이미 있어 확인만 합니다 (${items.length}개)`);
} else {
  items = answers.flatMap(extractItems);
  const question = { slug: SLUG, text: '예적금 금리 높은 은행 추천해 줘', url: `https://www.genrank.com/ko-kr/q/${SLUG}` };
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify({ week, question, items }, null, 2) + '\n');
  console.log(`${file}: 초안 ${items.length}개를 만들었습니다. 원문과 비교해 고쳐 주세요`);
}

for (const item of items) {
  const answer = answers.find((a) => a.model_id === item.model);
  const problems = answer ? checkItem(item, answer.response_text) : ['이 주에 없는 AI'];
  if (problems.length) {
    console.log(`  문제: ${item.model} ${item.bank} ${item.product ?? ''} - ${problems.join(', ')}`);
    process.exitCode = 1;
  }
}
for (const answer of answers) {
  const lines = missedLines(answer, items.filter((i) => i.model === answer.model_id));
  for (const line of lines) console.log(`  확인: ${answer.model_id} - ${line.slice(0, 160)}`);
}
