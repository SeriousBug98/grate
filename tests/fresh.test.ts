import { describe, expect, it } from 'vitest';
import { staleNotes } from '../src/lib/fresh.ts';

const checked = '2027-01-10T21:20:00.000Z';
const at = (iso: string) => staleNotes(checked, '2027-01-10', new Date(iso));

describe('staleNotes', () => {
  it('매일 다시 만들고 있으면 아무 말도 하지 않는다', () => {
    expect(at('2027-01-10T21:20:00Z')).toEqual([]);
    expect(at('2027-01-12T21:19:59Z')).toEqual([]);
  });

  it('공시를 이틀 넘게 새로 받지 못했으면 며칠 전 것인지 알린다', () => {
    expect(at('2027-01-12T21:20:00Z')).toEqual(['공시를 2일 전에 받은 뒤로 새로 받지 못했어요. 그사이 금리가 바뀌었을 수 있으니 금융감독원에서 확인하세요.']);
    expect(at('2027-01-15T22:00:00Z')[0]).toContain('5일 전');
  });

  it('다음 주 AI 답이 나올 때가 지났는데 넣지 못했으면 알린다', () => {
    const fresh = '2027-01-20T21:20:00.000Z';
    // 한국 시간으로 1월 20일이 되는 순간부터 (주 시작일에서 10일 뒤)
    expect(staleNotes(fresh, '2027-01-10', new Date('2027-01-19T14:59:59Z'))).toEqual([]);
    expect(staleNotes(fresh, '2027-01-10', new Date('2027-01-19T15:00:00Z'))).toEqual(['AI 답은 1월 10일 주에 모은 것이 마지막이에요. 그 뒤에 나온 답은 아직 넣지 못했어요.']);
  });

  it('둘 다 오래됐으면 둘 다 알린다', () => {
    expect(at('2027-02-01T00:00:00Z')).toHaveLength(2);
  });

  it('기기 시계가 빌드 시각보다 느리면 아무 말도 하지 않는다', () => {
    expect(at('2026-12-01T00:00:00Z')).toEqual([]);
  });
});
