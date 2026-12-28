// AI 답 원문에서 (은행, 상품, 금리)를 규칙으로 뽑아 초안을 만든다. 사람이 확인하고 고친다.
// 답에서 알 수 없는 값은 추측하지 않고 '모름' 또는 null로 둔다.

export type Rate = { kind: '기본' | '최고' | '모름'; pct: number };
export type Source = { url: string; title: string };
export type Item = {
  model: string;
  bank: string;
  product: string | null;
  type: '예금' | '적금' | '기타';
  months: number | null;
  /** 답에 적힌 자료 날짜. 원문 그대로 */
  asOf: string | null;
  rates: Rate[];
  quote: string;
  sources: Source[];
};
export type Answer = { model_id: string; response_text: string; citations: Source[] };

type Entity = { bank: string; product: string | null; start: number; end: number };
type Found = { pct: number; kind: Rate['kind']; at: number };

const BANK =
  /[가-힣A-Za-z0-9]*(?:은행|뱅크|증권|신협|새마을금고|NH농협)(?!권|연합회|중앙회|별|들|명|업)|(?<![가-힣A-Za-z0-9])(?:SC제일|S[hH]수협|KB국민|IBK기업|KDB산업)(?![가-힣])/g;
/** 특정 회사가 아닌 말 */
const NOT_BANK = /^(?:(?:상호)?저축|시중|지방|지역|특수|대형|인터넷|인터넷전문|전문|전국|일반|주요|주거래|거래|타|각|국내|상위|해당|여러|다른|이|\d+대|\d*금융권?)?은행$|^(?:NH)?올원뱅크$|^(?:마이|비주얼|오픈)뱅크$|^증권$/;
const PRODUCT_END = '(?:예금통장|예금|적금|예탁금|통장|발행어음)(?![가-힣]*(?:예금|적금|통장))';
const PRODUCT = new RegExp(`^([가-힣A-Za-z0-9 ·\\-()!'’.&+/]{0,30}?${PRODUCT_END})`);
const PRODUCT_WORD = new RegExp(`^['‘"“*]*([^\\s,.*'’"”]+?${PRODUCT_END})`);
const GENERIC_PRODUCT = /^(?:일반|비대면|특판|\s)*(?:정기)?(?:예금|적금)$/;
const PARTICLE = /^\**(?:은|는|이|가|의|에서는|에서|도|에|과|와)\s/;

const AS_OF = /(?:20\d\d년\s?)?\d{1,2}월(?:~\d{1,2}월)?(?:\s?\d{1,2}일)?(?:\s(?:초|중순|말))?(?:\s(?:공시|조회|비교|확인|데이터))?\s?(?:기준|자료|공시|현재)|20\d\d[-.]\d{1,2}[-.]\d{1,2}\.?\s?기준/;
const CITE = /\[(\d+(?:\s*,\s*\d+)*)\](?!\()|\]\((https?:\/\/[^)\s]+)\)/g;
const BULLET = /^\s*(?:[-*•]\s+|\d+\.\s+)?/;
/** 문장 끝(뒤에 붙은 출처까지) 다음의 빈칸 */
const SENTENCE_GAP = /(?<=(?:[가-힣)*"']\.|[요다죠까][!?])\**(?:\s*(?:\[[\d, ]+\]|\(\[[^\]]*\]\([^)]*\)\)))*)\s+(?!\[\d|\(\[)/g;

/** 답 끝에 붙는 출처 목록: "[1] [제목](주소)" */
const REFERENCE = /^\s*\[\d+\]\s*\[/;

const plain = (s: string) => s.replace(/\*\*/g, '').replace(/_X\w+_\d+/g, ' ').replace(/\s+/g, ' ').trim();
const key = (s: string | null) => plain(s ?? '').replace(/\s/g, '').toLowerCase();

function findBanks(text: string): { name: string; start: number; end: number }[] {
  return [...text.matchAll(BANK)]
    .filter((m) => !NOT_BANK.test(m[0]))
    .map((m) => ({ name: m[0], start: m.index, end: m.index + m[0].length }));
}

/** "하늘·바다저축은행"처럼 묶어 줄여 쓴 이름 */
const LISTED = /((?:[가-힣A-Za-z]+·)+)[가-힣A-Za-z]+?((?:저축)?은행)(?!중앙회)/g;
/** "5대 시중은행(KB, 신한 등)" */
const MAJOR = /시중\s?은행\**\s?\\?\(([^)]*)\)/g;
const SHORT: Record<string, string> = { KB: 'KB국민은행', NH: 'NH농협은행' };
const NOT_NAME = /^(?:(?:시중|지방|저축|특수|인터넷|인터넷전문)?(?:은행)?|은행연합회|금융권|기간|금액|예금|적금|예적금|정기예금|특판|증권|신협|상호금융|새마을금고|우체국)$/;

/** 답에 적힌 은행 이름. 줄여 쓴 이름도 풀어서 한 번씩, 가나다순 */
export function banksIn(text: string): string[] {
  const names = findBanks(text).map((b) => b.name).filter((name) => name !== '뱅크');
  const add = (list: string, end: string) => {
    for (const part of list.split(/[·,/]/)) {
      const name = part.replace(/[*\\]|\s등$/g, '').trim();
      if (!/^[가-힣A-Za-z]+$/.test(name) || NOT_NAME.test(name)) continue;
      names.push(SHORT[name.toUpperCase()] ?? (/(?:은행|뱅크)$/.test(name) ? name : name + end));
    }
  };
  // "하나·웰컴저축·고려저축은행"처럼 섞여 있으면 앞의 이름은 저축은행이 아니다
  for (const m of text.matchAll(LISTED)) add(m[1], /저축·/.test(m[1]) ? '은행' : m[2]);
  for (const m of text.matchAll(MAJOR)) add(m[1], '은행');
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'ko'));
}

function productAfter(rest: string): { name: string; length: number } | null {
  const particle = rest.match(PARTICLE)?.[0] ?? '';
  const lead = particle + (rest.slice(particle.length).match(/^(?:_X\w+_\d+|[\s*:·'‘"“`(-])*(?:\d+개월\s)?/)?.[0] ?? '');
  const body = rest.slice(lead.length);
  const m = body.match(particle ? PRODUCT_WORD : PRODUCT);
  if (m) {
    const name = plain(m[1]);
    const generic = particle && GENERIC_PRODUCT.test(name);
    if (!generic && !/(?:^|\s)(?:등|및|기준|대비|수준)\s/.test(name)) return { name, length: lead.length + m[0].length };
  }
  // '예금'으로 끝나지 않는 이름: "가나은행 별빛 V6(최고 1.5%)"
  const named = particle ? null : body.match(/^([가-힣A-Za-z0-9 ]{2,20}?)\**\s?\((?:기본|최고|연|\d)/);
  return named ? { name: plain(named[1]), length: lead.length + named[1].length } : null;
}

function findEntities(text: string): Entity[] {
  const banks = findBanks(text);
  return banks.map((b, i) => {
    const product = productAfter(text.slice(b.end, banks[i + 1]?.start));
    return { bank: b.name, product: product?.name ?? null, start: b.start, end: b.end + (product?.length ?? 0) };
  });
}

function findRates(raw: string): Found[] {
  // 링크 주소의 %EC 같은 글자를 금리로 읽지 않게 같은 길이의 빈칸으로 가린다
  const text = raw.replace(/\]\([^)]*\)/g, (m) => ' '.repeat(m.length));
  const found: { pct: number; at: number; end: number }[] = [];
  const add = (pct: number, at: number, end: number) => {
    // 1% 미만은 우대폭, 15.4%는 세율로 본다
    if (pct >= 1 && pct !== 15.4) found.push({ pct, at, end });
  };
  for (const m of text.matchAll(/(?<![\d.~])(\d{1,2}(?:\.\d{1,2})?)\s*%(?!\s*(?:[pP]|포인트|대|\*{0,2}\s*\\?[~∼](?!\s*최고)))/g)) {
    const before = text.slice(0, m.index);
    if (/[~∼]\s*\**\s*(?:연\s*)?$/.test(before) || /(?<!최고\s?)우대(?:금리|이율)?\s*(?:최대\s*)?(?:연\s*)?\+?$/.test(before)) continue;
    add(Number(m[1]), m.index, m.index + m[0].length);
  }
  for (const m of text.matchAll(/(?:기본|최고)(?:금리)?\s*(?:연\s*)?(\d{1,2}\.\d{1,2})(?![\d%]|\s*[%~∼])/g)) {
    add(Number(m[1]), m.index + m[0].length - m[1].length, m.index + m[0].length);
  }
  found.sort((a, b) => a.at - b.at);
  const rates = found.map((r, i): Found => {
    const words = text.slice(found[i - 1]?.end ?? 0, r.at).match(/기본|최고/g);
    return { pct: r.pct, at: r.at, kind: (words?.at(-1) as Rate['kind']) ?? '모름' };
  });
  if (rates.length === 1 && /기본금리와 최고금리가 (?:같|동일)/.test(text)) {
    const [{ pct, at, kind }] = rates;
    return kind === '기본' ? [...rates, { pct, at, kind: '최고' }] : [{ pct, at, kind: '최고' }, { pct, at, kind: '기본' }];
  }
  return rates;
}

function findMonths(text: string): number | null {
  const m = text.match(/(?<!\d)(\d{1,2})\s*개월/);
  if (m) return Number(m[1]) || null;
  return /(?<!\d)1년\s*(?:만기|맡|기준|정기)/.test(text) ? 12 : null;
}

function typeOf(e: { bank: string; product: string | null }, ...contexts: string[]): Item['type'] {
  if (/증권$/.test(e.bank) || /발행어음/.test(e.product ?? '')) return '기타';
  for (const text of [e.product ?? '', ...contexts]) {
    const words = new Set(text.match(/적금|예금|예탁금/g)?.map((w) => (w === '적금' ? '적금' : '예금')));
    if (words.size === 1) return [...words][0] as Item['type'];
  }
  return '예금';
}

function findSources(text: string, citations: Source[]): Source[] {
  const base = (url: string) => url.replace(/[?&]utm_source=[^&]*/, '');
  const out = new Set<Source>();
  for (const m of text.matchAll(CITE)) {
    const hits = m[1]
      ? m[1].split(',').map((n) => citations[Number(n) - 1])
      : [citations.find((c) => base(c.url) === base(m[2]))];
    for (const hit of hits) if (hit) out.add(hit);
  }
  return [...out].map(({ url, title }) => ({ url, title }));
}

const toRates = (found: Found[]): Rate[] =>
  found
    .filter((r, i) => found.findIndex((o) => o.pct === r.pct && o.kind === r.kind) === i)
    .filter((r) => r.kind !== '모름' || !found.some((o) => o.pct === r.pct && o.kind !== '모름'))
    .map(({ kind, pct }) => ({ kind, pct }));

const cellsOf = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function extractItems(answer: Answer): Item[] {
  const { model_id: model, response_text: text, citations } = answer;
  const items: Item[] = [];
  let heading = '';
  let header: string[] | null = null;
  let tableItems: Item[] = [];
  // 첫 제목, 목록, 표가 나오기 전까지가 첫머리다
  const intro = text.split(/^\s*(?:#|[-*•]\s|\d+\.\s|\|)/m)[0];
  const introDate = intro.match(AS_OF)?.[0] ?? null;

  let offset = 0;
  for (const line of text.split('\n')) {
    const lineStart = offset;
    offset += line.length + 1;
    if (!line.trim() || REFERENCE.test(line)) continue;

    if ((line.match(/\|/g)?.length ?? 0) >= 2) {
      const cells = cellsOf(line);
      if (cells.every((c) => /^:?-*:?$/.test(c))) continue;
      if (!header) {
        header = cells;
        tableItems = [];
        if (!findRates(line).length) continue;
      }
      const item = fromRow(line, cells, header);
      if (item) {
        items.push(item);
        tableItems.push(item);
      }
      continue;
    }
    // 표 바로 아래에 출처 번호만 있는 줄
    if (header && /^\s*(?:\[[\d, ]+\]\s*)+$/.test(line)) {
      const sources = findSources(line, citations);
      for (const item of tableItems) if (!item.sources.length) item.sources = sources;
      header = null;
      continue;
    }
    header = null;

    const isHeading = /^\s*#/.test(line) || /^\s*(?:\d+\.\s*)?\*\*[^*]+\*\*:?\s*$/.test(line);
    if (isHeading && !findRates(line).length) {
      heading = line;
      continue;
    }
    items.push(...fromLine(line, lineStart));
  }
  return dedupe(items);

  function fromRow(line: string, cells: string[], head: string[]): Item | null {
    const bankCell = cells.findIndex((c) => findBanks(c).length);
    if (bankCell < 0) return null;
    const [entity] = findEntities(cells[bankCell]);
    const aligned = cells.length === head.length;
    const productCell = head.findIndex((h, i) => i !== bankCell && /상품/.test(h));
    const product = entity.product ?? (productCell >= 0 && cells[productCell] ? plain(cells[productCell]).replace(/\s등$/, '') : null);

    const rateCols = head.flatMap((h, i) => (/금리|이율|개월/.test(h) ? [i] : []));
    let cols = aligned && rateCols.length ? rateCols : cells.map((_, i) => i);
    const months = new Set(cols.map((i) => (aligned ? findMonths(head[i]) : null)));
    // 기간별로 칸이 나뉜 표는 12개월 칸만 쓴다
    if (months.size > 1 && months.has(12)) cols = cols.filter((i) => findMonths(head[i]) === 12);

    const found = cols.flatMap((i) => {
      const bare = aligned && rateCols.includes(i) && /^\D{0,6}\d{1,2}\.\d{1,2}$/.test(cells[i]);
      const headKind = aligned ? (head[i].match(/기본|최고/g) ?? []) : [];
      return findRates(bare ? `${cells[i]}%` : cells[i]).map((r) => ({
        ...r,
        kind: r.kind === '모름' && headKind.length === 1 ? (headKind[0] as Rate['kind']) : r.kind,
      }));
    });
    if (!found.length) return null;
    return {
      model,
      bank: entity.bank,
      product,
      type: typeOf({ bank: entity.bank, product }, line, heading),
      months: findMonths(line) ?? cols.map((i) => (aligned ? findMonths(head[i]) : null)).find((m) => m) ?? findMonths(heading),
      asOf: (line.match(AS_OF) ?? heading.match(AS_OF))?.[0] ?? introDate,
      rates: toRates(found),
      quote: line.trim(),
      sources: findSources(line, citations),
    };
  }

  function fromLine(line: string, lineStart: number): Item[] {
    const out: Item[] = [];
    const bullet = line.match(BULLET)![0].length;
    const starts = [bullet, ...[...line.matchAll(SENTENCE_GAP)].map((m) => m.index + m[0].length)];
    const headed = findEntities(heading);
    let carried: { entity: Entity; start: number; item: Item | null } | null =
      headed.length === 1 && headed[0].product ? { entity: headed[0], start: -1, item: null } : null;
    let date: string | null = null;
    let months: number | null = null;

    starts.forEach((start, n) => {
      const end = starts[n + 1] ?? line.length;
      const s = line.slice(start, end).trimEnd();
      date = s.match(AS_OF)?.[0] ?? date;
      months = findMonths(s) ?? months;
      const found = findRates(s);
      const entities = findEntities(s);
      // 출처가 줄 끝에만 있으면 그 줄 전체의 출처로 본다
      const sources = findSources(s, citations);
      const lineSources = sources.length ? sources : findSources(line.slice(start), citations);
      const make = (e: Entity, rates: Found[], from: number): Item => ({
        model,
        bank: e.bank,
        product: e.product,
        type: typeOf(e, s, heading),
        months: months ?? findMonths(heading),
        asOf: date ?? heading.match(AS_OF)?.[0] ?? introDate,
        rates: toRates(rates),
        quote: text.slice(lineStart + from, lineStart + start + s.length),
        sources: lineSources,
      });

      if (!entities.length) {
        if (!carried || !found.length) return;
        if (carried.item) {
          // 앞 문장에서 이어지는 금리는 같은 상품에 더한다
          const { item } = carried;
          item.rates = toRates([...item.rates.map((r) => ({ ...r, at: 0 })), ...found]);
          item.quote = text.slice(lineStart + carried.start, lineStart + start + s.length);
        } else {
          const from = carried.start < 0 ? start : carried.start;
          carried.item = make(carried.entity, found, from);
          carried.start = from;
          out.push(carried.item);
        }
        return;
      }

      const groups = entities.map((e, i) => ({
        e,
        rates: found.filter((r) => r.at >= e.end && r.at < (entities[i + 1]?.start ?? Infinity)),
      }));
      // "연 1.3%인 가나은행 하늘예금"
      const lead = found.filter((r) => r.at < entities[0].start && entities[0].start - r.at < 16);
      if (!groups[0].rates.length && lead.length) groups[0].rates = lead;
      // "가나은행 A적금과 다라은행 B적금은 연 2%": 이어진 상품은 뒤의 금리를 같이 쓴다
      for (let i = groups.length - 2; i >= 0; i--) {
        const gap = s.slice(groups[i].e.end, groups[i + 1].e.start);
        if (!groups[i].rates.length && groups[i].e.product && /^[\s*'’"”]*(?:과|와|및|,|·)[\s*]*$/.test(gap)) {
          groups[i].rates = groups[i + 1].rates;
        }
      }
      let last: Item | null = null;
      for (const g of groups) {
        last = g.rates.length ? make(g.e, g.rates, start) : null;
        if (last) out.push(last);
      }
      carried = entities.length === 1 && entities[0].product ? { entity: entities[0], start, item: last } : null;
    });
    return out;
  }
}

/** 같은 상품이 거듭 나오면 하나만 남긴다. 금리가 서로 다르면 둘 다 남겨 사람이 고른다. */
function dedupe(items: Item[]): Item[] {
  const known = (i: Item) => i.rates.filter((r) => r.kind !== '모름').length;
  const covers = (a: Item, b: Item) =>
    a.bank === b.bank &&
    (key(a.product) === key(b.product) || (!b.product && !!a.product)) &&
    b.rates.every((r) => a.rates.some((o) => o.pct === r.pct));
  const better = (a: Item, b: Item, first: boolean) =>
    Number(!!a.product) - Number(!!b.product) || a.rates.length - b.rates.length || known(a) - known(b) || (first ? 1 : -1);
  return items.filter(
    (b, i) => !items.some((a, j) => i !== j && covers(a, b) && (!covers(b, a) || better(a, b, j < i) > 0)),
  );
}

/** 은행과 금리가 함께 있는 줄 가운데 뽑지 못한 금리가 남은 줄. 사람이 볼 목록이다. */
export function missedLines(answer: Answer, items: Item[]): string[] {
  return answer.response_text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !REFERENCE.test(l) && findBanks(l).length)
    .filter((l) => {
      const banks = findBanks(l).map((b) => b.name);
      const got = items.filter((i) => l.includes(i.quote) || banks.includes(i.bank)).flatMap((i) => i.rates.map((r) => r.pct));
      return [...l.matchAll(/(\d{1,2}(?:\.\d{1,2})?)\s*%(?!\s*(?:[pP]|포인트|대))/g)]
        .map((m) => Number(m[1]))
        .some((pct) => pct >= 1 && pct !== 15.4 && !got.includes(pct));
    });
}

/** 뽑은 값이 원문과 맞는지 확인한다. 문제가 없으면 빈 배열. */
export function checkItem(item: Item, responseText: string): string[] {
  const problems: string[] = [];
  if (!responseText.includes(item.quote)) problems.push('인용문이 원문에 없음');
  const numbers = (item.quote.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  for (const { pct } of item.rates) if (!numbers.includes(pct)) problems.push(`${pct}가 인용문에 없음`);
  const all = plain(responseText);
  if (!all.includes(item.bank)) problems.push('은행이 원문에 없음');
  if (item.product && !all.includes(item.product)) problems.push('상품명이 원문에 없음');
  return problems;
}
