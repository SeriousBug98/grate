// 상품을 담는 버튼과, 첫 화면의 담아 둔 상품(Kept.astro)을 움직이는 브라우저 코드
import { keptLines, readKept, toggleKept, type Kept, type KeptProduct } from '../lib/kept.ts';
import { amountText } from '../lib/screen.ts';

const KEY = 'kept';

/** 지금 보는 상품이나 금액이 바뀔 때마다 부를 함수를 돌려준다 */
export function setUpKept(): (path: string, amount: number) => void {
  const button = document.querySelector<HTMLButtonElement>('#keep')!;
  const note = document.querySelector<HTMLElement>('#keep-note')!;
  const panel = document.querySelector<HTMLElement>('#kept');
  const products: Record<string, KeptProduct> = JSON.parse(document.querySelector('#kept-data')?.textContent ?? '{}');
  const week = document.querySelector<HTMLElement>('#stale')!.dataset.week!;
  let current = { path: '', amount: 0 };

  const read = () => {
    try {
      return readKept(localStorage.getItem(KEY));
    } catch {
      return [];
    }
  };
  /** 저장을 막아 둔 브라우저면 false */
  const toggle = (item: Kept) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(toggleKept(read(), item)));
      return true;
    } catch {
      return false;
    }
  };

  function render() {
    const list = read();
    button.textContent = list.some((k) => k.path === current.path) ? '담아 둔 상품에서 빼기' : '이 상품 담아 두기';
    if (!panel) return;
    const rows = list.filter((k) => products[k.path]);
    panel.hidden = !rows.length;
    const template = panel.querySelector('template')!.content.firstElementChild!;
    panel.querySelector('ul')!.replaceChildren(
      ...rows.map((k) => {
        const li = template.cloneNode(true) as HTMLElement;
        const { name } = products[k.path];
        const link = li.querySelector('a')!;
        link.href = k.path;
        link.textContent = `${name} · ${amountText(k.amount)}`;
        const remove = li.querySelector('button')!;
        remove.setAttribute('aria-label', `${name} 빼기`);
        remove.addEventListener('click', () => {
          toggle(k);
          render();
        });
        for (const text of keptLines(k, products[k.path], week)) {
          const p = document.createElement('p');
          p.className = 'line';
          p.textContent = text;
          li.append(p);
        }
        return li;
      }),
    );
  }

  button.addEventListener('click', () => {
    const saved = toggle({ ...current, week });
    render();
    const kept = read().some((k) => k.path === current.path);
    note.textContent = !saved
      ? '이 브라우저는 저장을 막아 두어서 담을 수 없어요.'
      : kept
        ? '담았어요. 다음에 첫 화면을 열면 새로 모은 AI 답과 지금 공시를 견줘 드려요.'
        : '뺐어요.';
  });

  return (path, amount) => {
    if (path !== current.path) note.textContent = '';
    current = { path, amount };
    render();
  };
}
