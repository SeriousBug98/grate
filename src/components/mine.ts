// 고른 조건, 원하는 금리, 맡길 금액. 페이지를 옮겨 다녀도 잊지 않게 이 탭에만 적어 둔다
import { CHIPS, type Chip } from '../lib/conditions.ts';

/** want가 null이면 아직 고르지 않은 것이다. amount는 만 원 단위이고, 안 적었으면 0 */
export type Mine = { chips: Chip[]; want: number | null; amount: number };
const KEY = 'find';
let mine: Mine = { chips: [], want: null, amount: 1000 };

export function recall(): Mine {
  try {
    mine = { ...mine, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') };
  } catch {} // 저장을 막아 둔 브라우저에서는 이 페이지에서만 기억한다
  return mine;
}

export function change(next: Partial<Mine>) {
  mine = { ...mine, ...next };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(mine));
  } catch {}
}

/** 조건 단추를 잇는다. 누를 때마다, 그리고 뒤로 와서 옛 화면이 살아날 때마다 draw를 부른다 */
export function setUp(draw: () => void) {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-chip]')];
  const all = () => {
    recall();
    for (const b of buttons) b.setAttribute('aria-pressed', String(mine.chips.includes(b.dataset.chip as Chip)));
    draw();
  };
  for (const b of buttons)
    b.addEventListener('click', () => {
      const chip = b.dataset.chip as Chip;
      change({ chips: CHIPS.filter((c) => (c === chip) !== mine.chips.includes(c)) });
      all();
    });
  addEventListener('pageshow', (e) => e.persisted && all());
  all();
  document.documentElement.dataset.ready = '';
}

/** 금리 숫자를 지금 값에서 새 값으로 굴린다 */
export function roll(el: HTMLElement, to: number) {
  const from = Number(el.dataset.rate);
  el.dataset.rate = String(to);
  const text = (n: number) => `${n.toFixed(2)}%`;
  if (from === to || document.documentElement.dataset.ready === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = text(to);
    return;
  }
  const start = performance.now();
  requestAnimationFrame(function step(now) {
    if (Number(el.dataset.rate) !== to) return; // 그사이 또 바뀌었다
    const t = Math.min(1, Math.max(0, now - start) / 420);
    el.textContent = text(t < 1 ? from + (to - from) * (1 - (1 - t) ** 3) : to);
    if (t < 1) requestAnimationFrame(step);
  });
}
