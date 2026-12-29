import { describe, expect, it } from 'vitest';
import type { Offer } from '../src/lib/offers.ts';
import { condition, headline, listHtml, namedText, rest, unnamedText } from '../src/lib/view.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const offer = (bank: string, base: number, over: Partial<Offer> = {}): Offer => ({
  id: bank, bank, company: `${bank}은행`, name: '하늘예금', base, max: base, bonuses: [], limit: null, members: null, path: `/deposit/${bank}/`, named: '이번 주에 안 나옴', ...over,
});
const first = (pct: number) => ({ chip: '첫 거래' as const, pct });
const count = (html: string, part: string) => html.split(part).length - 1;

it('제목에 원하는 금리와 은행 수를 적고, 없으면 없다고 적는다', () => {
  expect(headline(30, 4.1)).toBe('지금 4.10% 이상 받을 수 있는 은행이 30곳 있어요');
  expect(headline(0, 4.5)).toBe('4.50% 이상 받을 수 있는 곳은 지금 공시에 없어요');
});

it('더한 조건을 적고, 없으면 조건 없이 받는 금리라고 적는다', () => {
  const o = offer('가', 1, { max: 1.5, bonuses: [first(0.2)] });
  expect(condition(o, [])).toBe('조건 없이 받는 금리');
  expect(condition(o, ['첫 거래'])).toBe('처음 거래 +0.20%p 포함');
});

it('버튼으로 고를 수 없는 조건이 남아 있을 때만 최고금리를 알린다', () => {
  expect(rest(offer('가', 1, { max: 1.5, bonuses: null }))).toBe(1.5);
  expect(rest(offer('가', 1, { max: 1.5, bonuses: [first(0.2)] }))).toBe(1.5);
  expect(rest(offer('가', 1, { max: 1.2, bonuses: [first(0.2)] }))).toBeNull();
  expect(rest(offer('가', 1))).toBeNull();
});

it('AI 답에 나왔는지는 상품이 아니라 은행을 두고 말한다', () => {
  expect(namedText('이번 주에 나옴', 10)).toBe('이 은행은 이번 주 AI 답에 나왔어요');
  expect(namedText('이번 주에 안 나옴', 10)).toBe('이 은행은 이번 주 AI 답에 안 나왔어요');
  expect(namedText('한 번도 안 나옴', 10)).toBe('이 은행은 10주 동안 AI 답에 안 나왔어요');
});

it('원하는 금리 이상인 은행 중 이번 주 AI 답에 안 나온 곳을 센다', () => {
  const found = (...named: Offer['named'][]) => named.map((n, i) => ({ offer: offer(String(i), 1.5, { named: n }), rate: 1.5 }));
  expect(unnamedText(found('이번 주에 나옴', '이번 주에 안 나옴', '한 번도 안 나옴'), 1.5)).toBe('조건 없이 1.50% 이상 주는 은행 3곳 중 2곳은 이번 주 AI 답에 안 나왔어요');
  expect(unnamedText(found('한 번도 안 나옴', '이번 주에 안 나옴'), 1.5)).toBe('조건 없이 1.50% 이상 주는 은행 2곳은 모두 이번 주 AI 답에 안 나왔어요');
  expect(unnamedText(found('이번 주에 나옴', '이번 주에 나옴'), 1.5)).toBe('조건 없이 1.50% 이상 주는 은행 2곳은 모두 이번 주 AI 답에 나왔어요');
});

describe('listHtml', () => {
  const all = [offer('가', 1.5, { named: '이번 주에 나옴' }), offer('나', 1.5), offer('다', 1.3, { max: 1.6, bonuses: [first(0.3)] }), offer('라', 1.1)];
  it('원하는 금리 이상인 은행을 금리별로 묶는다', () => {
    const html = listHtml(all, [], 1.3, 11);
    expect([...html.matchAll(/<h2>([\d.]+%)<span>(\d+)곳/g)].map((m) => [m[1], m[2]])).toEqual([['1.50%', '2'], ['1.30%', '1']]);
    expect(html).not.toContain('라은행');
    expect(count(html, '이번 주 AI 답에 나옴<')).toBe(1);
  });
  it('조건을 고르면 더한 까닭을 줄에 적는다', () => {
    const html = listHtml(all, ['첫 거래'], 1.3, 11);
    expect(html.indexOf('다은행')).toBeLessThan(html.indexOf('가은행'));
    expect(html).toContain('처음 거래 +0.30%p 포함');
  });
  it('정한 수를 넘는 줄은 접어 두고 몇 곳인지 알린다', () => {
    const html = listHtml(all, [], 1, 1);
    expect(count(html, 'class="extra"')).toBe(1 + 2); // 줄 하나와, 통째로 접힌 묶음 둘
    expect(html).toContain('3곳 더 보기');
    expect(listHtml(all, [], 1, 11)).not.toContain('더 보기');
  });
  it('맞는 곳이 없으면 가장 가까운 세 곳을 보여 준다', () => {
    const html = listHtml(all, [], 2, 11);
    expect(html).toContain('가장 가까운 곳');
    expect(count(html, '<li')).toBe(3);
  });
  it('공시에서 온 이름의 기호를 그대로 태그로 쓰지 않는다', () => {
    expect(listHtml([offer('가', 1, { name: '<b>A&B' })], [], 1, 11)).toContain('&lt;b&gt;A&amp;B');
  });
});
