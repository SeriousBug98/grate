// pages/my-answer.astro를 움직이는 브라우저 코드. 붙여 넣은 글은 읽기만 하고 어디로도 보내지 않는다
import type { Item } from '../../scripts/extract.ts';
import { bankKey } from '../lib/link.ts';
import type { Listed } from '../lib/official.ts';
import { codeOf, interestOf, MAX_LENGTH, NONE, readAmount, readAnswer, readRate, resultText, summaryText, toRow, type Compared, type Row } from '../lib/pasted.ts';
import { amountText, explain, pct, readable, won } from '../lib/screen.ts';

type Bank = { no: string; name: string };
/** 직접 고른 상품. 공시 값은 남기지 않고 회사 번호와 상품 코드만 적는다 */
type Added = { no: string; code: string; pct: number };
/** 이 탭에만 적어 두는 것. picks는 줄 번호마다 사람이 고른 상품 */
type State = { text: string; example: boolean; added: Added[]; picks: Record<number, string> };
type View = 'paste' | 'loading' | 'failed' | 'result' | 'manual';

const KEY = 'pasted';
const START = 'AI에게 받은 답, 지금 공시와 맞춰 보세요';
const SAID = { 기본: '기본금리', 최고: '최고금리', 모름: '기본인지 최고인지 안 적힘' };

export function setUpMyAnswer(): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const { banks, example }: { banks: Bank[]; example: { ai: string; text: string } } = JSON.parse($('my-answer-data').textContent!);
  const numbers = new Map(banks.map(({ no, name }) => [bankKey(name), no]));
  const title = $('title');
  const area = $<HTMLTextAreaElement>('answer');
  const amount = $<HTMLInputElement>('amount');
  const bank = $<HTMLSelectElement>('bank');
  const listed = $<HTMLSelectElement>('listed');
  const files = new Map<string, Listed[]>();
  let state: State = { text: '', example: false, added: [], picks: {} };
  let principal = 10_000_000;
  let rows: Row[] = [];
  let turn = 0;

  function view(name: View, heading = START, focus = true) {
    for (const id of ['paste', 'loading', 'failed', 'result', 'manual']) $(id).hidden = id !== name;
    title.textContent = heading;
    if (!focus) return;
    title.focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  function remember() {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(state));
    } catch {} // 저장을 막아 둔 브라우저에서는 그냥 넘어간다
  }

  /** 그 은행의 공시를 받는다. 브라우저의 임시 저장에도 남기지 않는다 */
  async function load(no: string): Promise<Listed[]> {
    const got = files.get(no);
    if (got) return got;
    const res = await fetch(`/official/${no}.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`공시 파일 ${res.status}`);
    const products: Listed[] = await res.json();
    files.set(no, products);
    return products;
  }

  const byHand = ({ no, code, pct: rate }: Added): Item => {
    const p = files.get(no)!.find((x) => codeOf(x) === code)!;
    return { model: '', bank: p.company, product: p.name, type: p.type, months: null, asOf: null, rates: [{ kind: '모름', pct: rate }], quote: '', sources: [] };
  };

  /** 적어 둔 글과 직접 고른 상품으로 결과를 만든다 */
  async function render({ focus = true, open }: { focus?: boolean; open?: number } = {}) {
    const mine = ++turn;
    const items = readAnswer(state.text);
    const count = items.length + state.added.length;
    if (!count) return showManual(true, focus);
    const numberOf = (item: Item) => numbers.get(bankKey(item.bank));
    view('loading', START, false);
    try {
      const needed = [...items.map(numberOf), ...state.added.map((a) => a.no)].filter((no) => no !== undefined);
      await Promise.all([...new Set(needed)].map(load));
    } catch {
      if (mine === turn) view('failed', START, focus);
      return;
    }
    if (mine !== turn) return;
    // 탭을 열어 둔 사이에 공시에서 빠진 상품은 뺀다
    state.added = state.added.filter((a) => files.get(a.no)!.some((p) => codeOf(p) === a.code));
    if (!items.length && !state.added.length) return showManual(false, focus);
    rows = [
      ...items.map((item, n) => toRow(item, files.get(numberOf(item) ?? ''), state.picks[n])),
      ...state.added.map((a) => toRow(byHand(a), files.get(a.no), a.code)),
    ];
    draw(open);
    const products = new Set(items.map((i) => `${i.bank} ${i.product}`)).size;
    view('result', products ? `받은 답에서 상품 ${products}개를 찾았어요` : '고른 상품을 지금 공시와 맞춰 봤어요', focus);
  }

  function choose(n: number, code: string | undefined) {
    if (code) state.picks[n] = code;
    else delete state.picks[n];
    remember();
    const { item } = rows[n];
    rows[n] = toRow(item, files.get(numbers.get(bankKey(item.bank)) ?? ''), code);
    draw(n);
    $('rows').children[n].querySelector<HTMLElement>('summary, button, select')?.focus();
  }

  function draw(open?: number) {
    const from = [
      ...(state.example ? [`이번 주 ${example.ai}의 답에서 가져온 예시예요.`] : []),
      ...(state.text.length > MAX_LENGTH ? [`글이 길어서 앞의 ${MAX_LENGTH.toLocaleString('ko-KR')}자만 읽었어요.`] : []),
    ];
    $('from').textContent = from.join(' ');
    $('from').hidden = !from.length;
    $('summary').textContent = summaryText(rows);
    $('rows').replaceChildren(...rows.map((row, n) => (row.kind === '견줌' ? compared(row, n, n === open) : unsettled(row, n))));
  }

  /** 틀을 복사하고, 이름표(data-f)가 같은 곳을 모두 채우는 함수를 함께 돌려준다 */
  function copy(id: string) {
    const li = $<HTMLTemplateElement>(id).content.firstElementChild!.cloneNode(true) as HTMLElement;
    const all = <T extends HTMLElement>(name: string) => [...li.querySelectorAll<T>(`[data-f="${name}"]`)];
    /** 빈 글이면 그 자리를 감춘다 */
    const put = (name: string, text: string) => {
      for (const el of all(name)) {
        el.textContent = text;
        el.hidden = !text;
      }
    };
    return { li, all, put };
  }
  const nameOf = ({ bank: b, product }: Item) => (product ? (product.startsWith(b) ? product : `${b} ${product}`) : b);

  function compared(row: Compared, n: number, open: boolean): HTMLElement {
    const { item, product, j } = row;
    const { li, all, put } = copy('row-compared');
    const same = j.verdict === '공시와 같음';
    const flat = j.option.base === j.option.max;
    const deposit = product.type === '예금';
    li.querySelector('details')!.open = open;
    put('name', nameOf(item));
    put('listed', item.product === product.name ? '' : `공시 이름: ${product.name}`);
    put('ai', pct(j.ai.pct));
    put('official', pct(j.official.pct));
    if (!same) for (const el of all('official')) el.classList.add('pen');
    put('official-label', flat ? '지금 공시' : `지금 공시 ${SAID[j.official.kind]}`);
    put('ai-kind', SAID[j.ai.kind]);
    put('official-kind', flat ? '조건 없이 받는 금리' : SAID[j.official.kind]);
    put('as-of', item.asOf ?? '안 적힘');
    put('why-title', same ? '맞춰 봤어요' : '왜 다른가요?');
    put('why', explain(j, item.asOf));
    put('quote', item.quote && `받은 답에서 읽은 문장: ${readable(item.quote)}`);
    for (const a of all<HTMLAnchorElement>('path')) {
      a.hidden = !product.path;
      if (product.path) a.href = product.path;
    }
    for (const el of all('deposit')) el.hidden = !deposit;
    for (const el of all('gap')) el.hidden = !deposit || same;
    for (const b of all('repick')) {
      b.hidden = !state.picks[n];
      b.addEventListener('click', () => choose(n, undefined));
    }

    const { principal: capped, months, ai, official } = interestOf(row, principal);
    put('result', resultText(row, principal));
    put('ai-won', won(ai));
    put('official-won', won(official));
    const needsAll = j.verdict === '공시와 다름' && j.official.kind === '최고' && !flat;
    put('gap-start', `${amountText(capped)}을 ${months}개월 넣${needsAll ? '고 우대조건을 모두 채우' : '으'}면 AI가 말한 것보다`);
    put('gap-won', won(Math.abs(ai - official)));
    put('gap-end', `${official < ai ? '적게' : '많이'} 받아요.`);
    put(
      'note',
      [
        ...(item.months ? [] : [`기간이 적혀 있지 않아 ${months}개월 금리와 비교했어요.`]),
        ...(deposit ? [] : ['적금은 매달 나눠 넣어서 이자 금액을 다르게 계산해야 해요. 지금은 금리만 비교해요.']),
        ...(deposit && product.limit && principal > product.limit ? [`이 상품은 ${won(product.limit)}까지만 넣을 수 있어서, 이자도 그만큼만 계산했어요.`] : []),
      ].join(' '),
    );
    return li;
  }

  function unsettled(row: Exclude<Row, Compared>, n: number): HTMLElement {
    const { item } = row;
    const said = `받은 답은 ${item.rates.map((r) => pct(r.pct)).join(', ')}예요.`;
    if (row.kind === '못 견줌') {
      const { li, all, put } = copy('row-none');
      put('name', nameOf(item));
      put('why', `${said} ${row.why}`);
      for (const b of all('repick')) {
        b.hidden = !state.picks[n];
        b.addEventListener('click', () => choose(n, undefined));
      }
      return li;
    }
    const { li, all, put } = copy('row-ask');
    put('name', nameOf(item));
    put('why', `${said} ${!item.product ? '상품 이름이 적혀 있지 않아요.' : row.candidates.length ? '공시에 똑같은 이름이 없어요.' : '공시에서 비슷한 이름을 찾지 못했어요.'} 어느 상품인가요?`);
    all('choices')[0].replaceChildren(
      ...row.candidates.map((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${p.name} (${p.type})`;
        b.addEventListener('click', () => choose(n, codeOf(p)));
        return b;
      }),
    );
    const [select] = all<HTMLSelectElement>('all');
    fill(select, files.get(numbers.get(bankKey(item.bank))!)!);
    select.addEventListener('change', () => select.value && choose(n, select.value));
    all('none')[0].addEventListener('click', () => choose(n, NONE));
    return li;
  }

  /** 상품을 예금과 적금으로 나눠 고르는 칸에 넣는다 */
  function fill(select: HTMLSelectElement, products: Listed[]) {
    const groups = (['예금', '적금'] as const).flatMap((type) => {
      const list = products.filter((p) => p.type === type);
      if (!list.length) return [];
      const group = document.createElement('optgroup');
      group.label = type;
      group.append(...list.map((p) => new Option(p.name, codeOf(p))));
      return [group];
    });
    select.replaceChildren(new Option('상품을 골라 주세요', ''), ...groups);
    select.disabled = false;
  }

  function start(text: string, isExample = false) {
    area.value = text;
    label();
    say('');
    state = { text, example: isExample, added: [], picks: {} };
    remember();
    render();
  }
  function restart() {
    turn++;
    rows = [];
    state = { text: '', example: false, added: [], picks: {} };
    remember();
    area.value = '';
    label();
    view('paste');
  }
  const say = (text: string) => ($('paste-note').textContent = text);
  const label = () => ($('read').textContent = area.value.trim() ? '공시와 맞춰 보기' : '복사한 답 붙여 넣기');

  function showManual(nothing: boolean, focus = true) {
    $('manual-why').hidden = !nothing;
    $('manual-note').textContent = '';
    $('back').textContent = rows.length ? '목록으로 돌아가기' : '다른 답 붙여 넣기';
    view('manual', '직접 고르면 맞춰 볼 수 있어요', focus);
  }

  area.addEventListener('input', label);
  // 붙여 넣은 글이 칸에 들어간 다음에 읽는다
  area.addEventListener('paste', () => setTimeout(() => area.value.trim() && start(area.value)));
  $('read').addEventListener('click', async () => {
    if (area.value.trim()) return start(area.value);
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) start(text);
      else say('복사한 글이 없어요. AI 답을 복사한 뒤에 눌러 주세요.');
    } catch {
      area.focus();
      say('자동으로 붙여 넣지 못했어요. 글 칸을 길게 눌러 붙여 넣어 주세요.');
    }
  });
  $('example').addEventListener('click', () => start(example.text, true));
  $('retry').addEventListener('click', () => render());
  for (const id of ['again', 'leave']) $(id).addEventListener('click', restart);
  $('add').addEventListener('click', () => showManual(false));
  $('back').addEventListener('click', () => (rows.length ? render() : restart()));

  bank.addEventListener('change', async () => {
    const no = bank.value;
    listed.disabled = true;
    listed.replaceChildren(new Option(no ? '상품을 받아 오는 중이에요' : '은행을 먼저 골라 주세요', ''));
    $('manual-note').textContent = '';
    if (!no) return;
    try {
      const products = await load(no);
      if (bank.value === no) fill(listed, products);
    } catch {
      if (bank.value !== no) return;
      bank.value = '';
      listed.replaceChildren(new Option('은행을 먼저 골라 주세요', ''));
      $('manual-note').textContent = '공시를 받지 못했어요. 인터넷 연결을 확인하고 은행을 다시 골라 주세요.';
    }
  });
  $('manual').addEventListener('submit', (e) => {
    e.preventDefault();
    const rate = readRate($<HTMLInputElement>('rate').value);
    const missing = !listed.value ? '은행과 상품을 골라 주세요.' : rate === null ? 'AI가 말한 금리를 1%부터 20%까지 숫자로 적어 주세요.' : '';
    $('manual-note').textContent = missing;
    if (missing) return;
    state.added.push({ no: bank.value, code: listed.value, pct: rate! });
    remember();
    render({ open: readAnswer(state.text).length + state.added.length - 1 });
  });

  /** 첫 화면과 함께 쓰는 금액. 고른 조건과 펼쳤는지는 그대로 둔다 */
  function readMine(): { amount: number; chips: string[]; seen: boolean } {
    try {
      return JSON.parse(sessionStorage.getItem('mine') ?? 'null') ?? { amount: principal / 10_000, chips: [], seen: false };
    } catch {
      return { amount: principal / 10_000, chips: [], seen: false };
    }
  }
  function recallAmount() {
    principal = readAmount(String(readMine().amount)) ?? principal;
    amount.value = (principal / 10_000).toLocaleString('ko-KR');
  }
  amount.addEventListener('input', () => {
    const value = readAmount(amount.value);
    $('amount-error').hidden = value !== null;
    amount.setAttribute('aria-invalid', String(value === null));
    if (value === null) return;
    principal = value;
    try {
      sessionStorage.setItem('mine', JSON.stringify({ ...readMine(), amount: value / 10_000 }));
    } catch {}
    const open = [...$('rows').children].findIndex((li) => li.querySelector('details')?.open);
    draw(open);
  });
  amount.addEventListener('blur', () => {
    if ($('amount-error').hidden) amount.value = (principal / 10_000).toLocaleString('ko-KR');
  });
  // 뒤로 와서 옛 화면이 그대로 살아나면, 다른 페이지에서 바꾼 금액을 다시 읽는다
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    recallAmount();
    if (rows.length) draw();
  });

  recallAmount();
  try {
    const saved: State | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (saved && typeof saved.text === 'string' && Array.isArray(saved.added) && saved.picks && (saved.text || saved.added.length)) {
      state = saved;
      area.value = saved.text;
      label();
      render({ focus: false });
    }
  } catch {} // 망가진 값이면 처음부터 시작한다
}
