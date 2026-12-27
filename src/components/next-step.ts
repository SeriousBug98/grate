// NextStep.astro를 움직이는 브라우저 코드. 비교 줄이 바뀔 때마다 Compare가 update를 부른다
import { askText } from '../lib/ask.ts';
import { googleUrl, icsFile, maturityDate, type Event } from '../lib/calendar.ts';
import type { Chip } from '../lib/conditions.ts';
import { fullName } from '../lib/address.ts';
import type { Offer } from '../lib/offers.ts';

type State = { offers: Offer[]; chips: Chip[]; principal: number; months: number };

export function setUpNextStep(): (state: State) => void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const select = $<HTMLSelectElement>('step-offer');
  const start = $<HTMLInputElement>('start');
  let state: State | undefined;
  let event: Event | null = null;

  const chosen = () => state!.offers.find((o) => o.id === select.value)!;

  function render() {
    const { chips, principal, months } = state!;
    const o = chosen();
    $('ask').textContent = askText(o, chips, principal, months, $('step').dataset.month!);
    $('copied').textContent = '';

    // 날짜를 지우거나 적는 중이면 값이 비어 있다
    const date = start.value && maturityDate(start.value, months);
    $('calendar').hidden = !date;
    $('maturity').textContent = date ? `${months}개월 뒤 만기일은 ${date.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일')}이에요.` : '날짜를 고르면 만기일을 알려 드려요.';
    event = date
      ? {
          title: `${fullName(o.company, o.name)} 만기`,
          date,
          details: `다시 맡기기 전에 지금 금리를 비교해 보세요.\n${location.origin}/`,
          uid: `${o.id}-${date}`,
        }
      : null;
    if (event) $<HTMLAnchorElement>('google').href = googleUrl(event);
  }

  const now = new Date();
  start.value = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  start.addEventListener('input', render);
  select.addEventListener('change', render);
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('ask').textContent!);
      $('copied').textContent = '복사했어요. 은행 상담 창에 붙여 넣으세요.';
    } catch {
      getSelection()!.selectAllChildren($('ask'));
      $('copied').textContent = '자동으로 복사하지 못했어요. 선택된 글을 직접 복사해 주세요.';
    }
  });
  $('ics').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([icsFile(event!, new Date())], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `만기일-${event!.date}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });

  return (next) => {
    // 조건이나 금액만 바뀌었으면 고른 예금을 그대로 두고, 상품(첫 줄)이 바뀌었으면 새 상품으로 되돌린다
    const before = state?.offers[0].id === next.offers[0].id ? select.value : '';
    state = next;
    select.replaceChildren(...next.offers.map((o) => new Option(`${o.company} ${o.name}`, o.id)));
    if (next.offers.some((o) => o.id === before)) select.value = before;
    render();
  };
}
