// GenRank.com API v2 수집. 문서: https://www.genrank.com/api/v2/docs.md
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Run = { week_start: string; status: string; scope: string; language: string | null };

/** /runs 응답에서 완료된 전국·한국어 측정 중 가장 최근 주(YYYY-MM-DD)를 고른다. */
export function latestCompletedWeek(res: { runs: Run[] }): string {
  const weeks = res.runs
    .filter((r) => r.status === 'completed' && r.scope === 'national' && r.language === 'ko')
    .map((r) => r.week_start)
    .sort();
  const latest = weeks.at(-1);
  if (!latest) throw new Error('완료된 전국 측정이 없습니다');
  return latest;
}

export type Deps = {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  apiKey: string;
};

const BASE = 'https://www.genrank.com/api/v2';
const MAX_RETRIES = 3;

/** GenRank API를 GET으로 호출해 JSON을 돌려준다. path는 '/runs?language=ko'처럼 쓴다. */
export async function getJson(path: string, deps: Deps): Promise<unknown> {
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    res = await deps.fetch(BASE + path, {
      headers: { Authorization: `Bearer ${deps.apiKey}`, 'User-Agent': 'grate/0.1 (+https://grate-one.vercel.app)' },
    });
    if (res.status !== 429 || attempt === MAX_RETRIES) break;
    await deps.sleep(Number(res.headers.get('retry-after')) * 1000);
  }
  const body = await res.json();
  if (!res.ok) throw new Error(`GenRank ${res.status} ${path}: ${body?.error ?? ''}`);
  return body;
}

const QUESTIONS = ['financial-banks-transactional-general', 'financial-banks-transactional-general-2'];
const CATEGORY = 'services-financial-banks';

/** 최신 완료 주의 질문 결과와 은행 순위를 rawDir/genrank/{주}/에 저장한다. */
export async function collect(deps: Deps & { rawDir: string }): Promise<{ week: string; fetched: number }> {
  const week = latestCompletedWeek((await getJson('/runs?language=ko', deps)) as { runs: Run[] });
  const targets: [string, string][] = [
    ...QUESTIONS.map((slug): [string, string] => [`${slug}.json`, `/questions/${slug}/results?language=ko&week=${week}`]),
    [`rankings-${CATEGORY}.json`, `/categories/${CATEGORY}/rankings?language=ko&week=${week}&limit=100`],
  ];
  const dir = join(deps.rawDir, 'genrank', week);
  mkdirSync(dir, { recursive: true });
  let fetched = 0;
  for (const [file, path] of targets) {
    if (existsSync(join(dir, file))) continue;
    writeFileSync(join(dir, file), JSON.stringify(await getJson(path, deps), null, 2));
    fetched++;
  }
  return { week, fetched };
}
