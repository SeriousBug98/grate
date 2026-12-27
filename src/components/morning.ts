// Morning.astro를 움직이는 브라우저 코드. 여는 일은 Compare가 부른다
import type { Morning } from '../lib/morning.ts';
import { pct, won } from '../lib/screen.ts';

/** 알림 사이의 간격(ms) */
const GAP = 850;

function element(tag: string, className: string, ...children: (string | Node)[]): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  e.append(...children);
  return e;
}

/** @param onClose 닫힌 뒤에 부른다. "왜 다른지 보기"로 닫았으면 true */
export function setUpMorning(onClose: (why: boolean) => void): (view: Morning & { date: string; put: string }) => void {
  const dialog = document.querySelector<HTMLDialogElement>('#morning')!;
  const slips = dialog.querySelector<HTMLElement>('#slips')!;
  const button = dialog.querySelector<HTMLButtonElement>('#morning-why')!;
  const source = dialog.querySelector<HTMLTemplateElement>('#slip-source')!;
  let timers: number[] = [];
  let why = false;

  // 만기일 화면에서 새로 고치면 방문 기록에 표시만 남는다
  if (history.state?.morning) {
    history.replaceState(null, '');
    history.scrollRestoration = 'auto';
  }

  button.addEventListener('click', () => {
    why = true;
    dialog.close();
  });
  window.addEventListener('popstate', () => {
    // 휴대폰의 뒤로 가기
    if (dialog.open) dialog.close();
    // 닫은 뒤 앞으로 가기를 누르면 빈 기록이 나온다. 있던 곳으로 되돌린다
    else if (history.state?.morning) history.back();
  });
  dialog.addEventListener('close', () => {
    timers.forEach(clearTimeout);
    const done = () => {
      history.scrollRestoration = 'auto';
      onClose(why);
      why = false;
    };
    if (!history.state?.morning) return done();
    // Esc나 버튼으로 닫았으면 열 때 더한 방문 기록을 되돌린다
    window.addEventListener('popstate', () => requestAnimationFrame(done), { once: true });
    history.back();
  });

  return ({ date, put, slips: items, last, note }) => {
    dialog.querySelector('#morning-date')!.textContent = date;
    dialog.querySelector('#morning-put')!.textContent = put;
    button.textContent = items.length > 1 ? '왜 다른지 보기' : '금리 자세히 보기';
    slips.replaceChildren();
    const arrivals = [
      ...items.map((s, n) => () =>
        slips.append(
          element(
            'div',
            'slip',
            element('b', '', s.label),
            element('strong', n ? 'other' : '', won(s.interest)),
            element('span', '', `세후 이자 · 연 ${pct(s.rate)}`),
            // 첫 장은 언제나 AI가 말한 금리다
            ...(n ? [] : [source.content.cloneNode(true)]),
          ),
        ),
      ),
      () => {
        slips.append(element('p', 'last', last.before, ...(last.amount ? [element('strong', '', last.amount)] : []), last.after));
        if (note) slips.append(element('p', 'fine', note));
      },
    ];
    // 되돌아올 때 브라우저가 옛 위치로 옮기면 영수증으로 내려가지 못한다
    history.scrollRestoration = 'manual';
    history.pushState({ morning: true }, '');
    dialog.showModal();
    dialog.scrollTop = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) for (const arrive of arrivals) arrive();
    const land = (arrive: () => void) => {
      arrive();
      // 낮은 화면에서는 새로 온 알림이 보이게 내려간다
      slips.lastElementChild!.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    timers = calm ? [] : arrivals.map((arrive, n) => window.setTimeout(() => land(arrive), 500 + GAP * n));
  };
}
