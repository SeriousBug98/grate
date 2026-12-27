// 만기일을 계산하고 달력에 넣을 일정을 만든다. 날짜는 모두 "2027-01-05" 모양이다.
export type Event = { title: string; date: string; details: string; uid: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const compact = (date: string) => date.replaceAll('-', '');
const nextDay = (date: string) => iso(new Date(Date.parse(date) + 86_400_000));

/** 보는 사람의 시간대로 적은 날짜 */
export const localDate = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** 맡긴 날에서 몇 달 뒤 같은 날. 그 달에 같은 날이 없으면 그 달의 마지막 날이다. */
export function maturityDate(start: string, months: number): string {
  const [year, month, day] = start.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return iso(new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))));
}

/** 한 줄이 75바이트를 넘으면 나눠 적는다 (RFC 5545). 글자 중간은 자르지 않는다. */
function fold(line: string): string {
  const parts = [''];
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 75) {
      parts.push('');
      size = 1; // 이어지는 줄 앞의 빈칸
    }
    parts[parts.length - 1] += char;
    size += bytes;
  }
  return parts.join('\r\n ');
}

const escape = (s: string) => s.replace(/[\\,;]/g, '\\$&').replace(/\n/g, '\\n');

/** 하루 종일 일정 하나. 일주일 전 아침 9시에 알린다. */
export function icsFile({ title, date, details, uid }: Event, now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//grate//KO',
    'BEGIN:VEVENT',
    `UID:${uid}@grate`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(date)}`,
    `DTEND;VALUE=DATE:${compact(nextDay(date))}`,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(details)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(title)}`,
    'TRIGGER:-P6DT15H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map((line) => `${fold(line)}\r\n`).join('');
}

export function googleUrl({ title, date, details }: Event): string {
  const query = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${compact(date)}/${compact(nextDay(date))}`, details });
  return `https://calendar.google.com/calendar/render?${query}`;
}
