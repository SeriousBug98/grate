import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collect, getJson, latestCompletedWeek } from '../scripts/genrank.ts';

type Call = { url: string; headers: Record<string, string> };

/** 정해 둔 응답을 차례로 돌려주는 가짜 fetch. 받은 요청을 calls에 남긴다 */
function fakeFetch(responses: Response[]) {
  const calls: Call[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: Object.fromEntries(new Headers(init?.headers)) });
    const res = responses.shift();
    if (!res) throw new Error('예상보다 요청이 많음');
    return res;
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const noSleep = async () => {};

describe('latestCompletedWeek', () => {
  it('진행 중인 측정은 건너뛰고, 완료된 전국·한국어 측정 중 가장 최근 주를 고른다', () => {
    const runs = {
      runs: [
        { week_start: '2026-12-27', status: 'running', scope: 'national', language: 'ko' },
        { week_start: '2026-12-20', status: 'completed', scope: 'regional', language: 'ko' },
        { week_start: '2026-12-13', status: 'completed', scope: 'national', language: 'ko' },
        { week_start: '2026-12-20', status: 'completed', scope: 'national', language: 'ko' },
      ],
    };
    expect(latestCompletedWeek(runs)).toBe('2026-12-20');
  });

  it('완료된 전국 측정이 없으면 오류를 낸다', () => {
    const runs = { runs: [{ week_start: '2026-12-27', status: 'running', scope: 'national', language: 'ko' }] };
    expect(() => latestCompletedWeek(runs)).toThrow('완료된 전국 측정이 없습니다');
  });
});

describe('getJson', () => {
  it('키와 User-Agent를 헤더에 담아 요청하고 JSON을 돌려준다', async () => {
    const { fetch, calls } = fakeFetch([json({ ok: 1 })]);
    const body = await getJson('/runs?language=ko', { fetch, sleep: noSleep, apiKey: 'grk_test' });
    expect(body).toEqual({ ok: 1 });
    expect(calls[0].url).toBe('https://www.genrank.com/api/v2/runs?language=ko');
    expect(calls[0].headers['authorization']).toBe('Bearer grk_test');
    expect(calls[0].headers['user-agent']).toMatch(/grate/);
  });

  it('오류 응답이면 상태 코드와 서버 메시지로 실패하고, 메시지에 키를 넣지 않는다', async () => {
    const { fetch } = fakeFetch([json({ error: 'Unknown key', code: 'UNAUTHORIZED' }, 401)]);
    const err = await getJson('/runs?language=ko', { fetch, sleep: noSleep, apiKey: 'grk_secret' }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain('401');
    expect(err.message).toContain('Unknown key');
    expect(err.message).not.toContain('grk_secret');
  });

  it('429를 받으면 Retry-After 초만큼 기다린 뒤 다시 요청한다', async () => {
    const { fetch, calls } = fakeFetch([
      json({ error: 'Too many requests this minute', code: 'RATE_LIMITED' }, 429, { 'retry-after': '3' }),
      json({ ok: 1 }),
    ]);
    const slept: number[] = [];
    const body = await getJson('/runs?language=ko', {
      fetch,
      sleep: async (ms) => void slept.push(ms),
      apiKey: 'k',
    });
    expect(body).toEqual({ ok: 1 });
    expect(slept).toEqual([3000]);
    expect(calls).toHaveLength(2);
  });

  it('429가 네 번 연속이면 세 번까지만 다시 시도하고 429 오류로 멈춘다', async () => {
    const limited = () => json({ error: 'Daily limit reached', code: 'RATE_LIMITED' }, 429, { 'retry-after': '1' });
    const { fetch, calls } = fakeFetch([limited(), limited(), limited(), limited()]);
    const err = await getJson('/runs?language=ko', { fetch, sleep: noSleep, apiKey: 'k' }).catch((e) => e);
    expect(calls).toHaveLength(4);
    expect(err.message).toContain('429');
    expect(err.message).toContain('Daily limit reached');
  });
});

const RUNS = { runs: [{ week_start: '2026-12-20', status: 'completed', scope: 'national', language: 'ko' }] };

/** 요청 주소에 맞는 가짜 응답. /runs 말고는 요청 경로를 그대로 돌려준다 */
function fakeApi() {
  const calls: string[] = [];
  const fetch = async (url: string | URL | Request) => {
    const path = String(url).replace('https://www.genrank.com/api/v2', '');
    calls.push(path);
    return json(path.startsWith('/runs') ? RUNS : { path });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

describe('collect', () => {
  it('최신 주의 질문 2개 결과와 은행 순위를 그 주를 지정해 받아 raw/genrank/{주}/에 저장한다', async () => {
    const rawDir = mkdtempSync(join(tmpdir(), 'grate-raw-'));
    const { fetch } = fakeApi();
    const result = await collect({ fetch, sleep: noSleep, apiKey: 'k', rawDir });

    expect(result).toEqual({ week: '2026-12-20', fetched: 3 });
    const read = (name: string) => JSON.parse(readFileSync(join(rawDir, 'genrank', '2026-12-20', name), 'utf8'));
    expect(read('financial-banks-transactional-general.json')).toEqual({
      path: '/questions/financial-banks-transactional-general/results?language=ko&week=2026-12-20',
    });
    expect(read('financial-banks-transactional-general-2.json')).toEqual({
      path: '/questions/financial-banks-transactional-general-2/results?language=ko&week=2026-12-20',
    });
    expect(read('rankings-services-financial-banks.json')).toEqual({
      path: '/categories/services-financial-banks/rankings?language=ko&week=2026-12-20&limit=100',
    });
  });

  it('이미 저장한 파일은 다시 요청하지 않는다', async () => {
    const rawDir = mkdtempSync(join(tmpdir(), 'grate-raw-'));
    await collect({ ...fakeApi(), sleep: noSleep, apiKey: 'k', rawDir });

    const second = fakeApi();
    const result = await collect({ fetch: second.fetch, sleep: noSleep, apiKey: 'k', rawDir });
    expect(second.calls).toEqual(['/runs?language=ko']);
    expect(result).toEqual({ week: '2026-12-20', fetched: 0 });
  });
});
