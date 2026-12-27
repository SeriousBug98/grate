import { describe, expect, it } from 'vitest';
import { googleUrl, icsFile, localDate, maturityDate } from '../src/lib/calendar.ts';

describe('maturityDate', () => {
  it.each([
    ['2027-01-05', 12, '2028-01-05'],
    ['2027-11-20', 3, '2028-02-20'],
    ['2027-01-31', 1, '2027-02-28'],
    ['2027-08-31', 6, '2028-02-29'],
    ['2028-02-29', 12, '2029-02-28'],
    ['2027-12-31', 24, '2029-12-31'],
  ])('%s에 맡겨 %d개월이면 %s', (start, months, end) => {
    expect(maturityDate(start, months)).toBe(end);
  });
});

describe('localDate', () => {
  it('보는 사람의 시간대로 날짜를 적는다', () => {
    expect(localDate(new Date(2027, 0, 5, 0, 30))).toBe('2027-01-05');
    expect(localDate(new Date(2027, 10, 20, 23, 59))).toBe('2027-11-20');
  });
});

const event = { title: '가나은행 하늘예금 만기', date: '2028-01-05', details: '첫 줄, 둘; 셋\n다음 줄', uid: 'a-1' };

describe('icsFile', () => {
  const file = icsFile(event, new Date('2027-01-05T03:04:05Z'));
  it('하루 종일 일정과 일주일 전 아침 9시 알림을 넣는다', () => {
    expect(file).toContain('\r\nDTSTART;VALUE=DATE:20280105\r\n');
    expect(file).toContain('\r\nDTEND;VALUE=DATE:20280106\r\n');
    expect(file).toContain('\r\nTRIGGER:-P6DT15H\r\n');
    expect(file).toContain('\r\nDTSTAMP:20270105T030405Z\r\n');
  });
  it('쉼표, 쌍반점, 줄바꿈을 규격대로 적는다', () => {
    expect(file).toContain('DESCRIPTION:첫 줄\\, 둘\\; 셋\\n다음 줄');
  });
  it('모든 줄을 CRLF로 끝내고 75바이트를 넘기지 않으며, 이어 붙이면 원래 글이 된다', () => {
    const long = icsFile({ ...event, title: '가나다라마바사'.repeat(20) }, new Date(0));
    expect(long.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(long.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(long.replaceAll('\r\n ', '')).toContain(`SUMMARY:${'가나다라마바사'.repeat(20)}`);
  });
});

it('구글 캘린더 주소에 제목, 날짜, 설명을 담는다', () => {
  const url = new URL(googleUrl(event));
  expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
  expect(Object.fromEntries(url.searchParams)).toEqual({ action: 'TEMPLATE', text: event.title, dates: '20280105/20280106', details: event.details });
});
