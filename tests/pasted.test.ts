import { describe, expect, it } from 'vitest';
import type { Option } from '../src/lib/finlife.ts';
import type { Listed } from '../src/lib/official.ts';
import { codeOf, interestOf, MAX_LENGTH, NONE, readAmount, readAnswer, readRate, resultText, summaryText, toRow, type Compared } from '../src/lib/pasted.ts';

// 회사, 상품, 금리는 모두 가상 값이다
const option = (over: Partial<Option> = {}): Option => ({ months: 12, base: 3, max: 3, interest: '단리', saving: null, ...over });
const listed = (over: Partial<Listed> = {}): Listed => ({
  type: '예금', finCoNo: '1', finPrdtCd: 'A', company: '가나은행', name: '별빛예금', month: '202701', conditions: '', limit: null, members: '', restricted: false, options: [option()], path: null, ...over,
});
const read = (text: string) => readAnswer(text)[0];
const row = (text: string, p = listed()) => toRow(read(text), [p]) as Compared;

describe('readAnswer', () => {
  it('표가 풀린 글, 윈도우 줄바꿈, 웹에서 복사한 빈칸도 읽는다', () => {
    expect(readAnswer('추천드려요.\r\n가나은행\u00a0별빛예금\t연 3.50%\r\n').map((i) => [i.bank, i.product, i.rates])).toEqual([['가나은행', '별빛예금', [{ kind: '모름', pct: 3.5 }]]]);
  });
  it('너무 긴 글은 앞부분만 읽는다', () => {
    expect(readAnswer(`${' '.repeat(MAX_LENGTH)}가나은행 별빛예금은 연 3.50%입니다.`)).toEqual([]);
  });
});

describe('toRow', () => {
  it('이름으로 이은 상품을 공시와 견준다', () => {
    expect(row('가나은행 별빛예금은 연 3.50%입니다.')).toMatchObject({ kind: '견줌', j: { verdict: '공시와 다름', ai: { pct: 3.5 }, official: { pct: 3 } } });
  });
  it('이름이 확실하지 않으면 묻고, 고르면 그 상품과 견준다', () => {
    const p = listed({ name: '별빛하나예금' });
    const item = read('가나은행 별빛둘예금은 연 3.00%입니다.');
    expect(toRow(item, [p])).toEqual({ kind: '물음', item, candidates: [p] });
    expect(toRow(item, [p], codeOf(p))).toMatchObject({ kind: '견줌', product: p, j: { verdict: '공시와 같음' } });
  });
  it('종류가 다른 상품을 골라도 고른 상품과 견준다', () => {
    const p = listed({ type: '적금', name: '달빛적금' });
    expect(toRow(read('가나은행 별빛예금은 연 3.00%입니다.'), [p], codeOf(p))).toMatchObject({ kind: '견줌', product: p });
  });
  it('은행이 공시에 없거나, 여기 없다고 고르면 없는 상품이라고 단정하지 않는다', () => {
    const item = read('가나은행 별빛예금은 연 3.00%입니다.');
    for (const r of [toRow(item, undefined), toRow(item, [listed()], NONE)]) expect(r).toMatchObject({ kind: '못 견줌', why: expect.stringContaining('없는 상품이라는 뜻은 아니에요') });
  });
  it('말한 기간의 금리가 공시에 없으면 다른 기간과 견주지 않는다', () => {
    expect(toRow(read('가나은행 별빛예금은 24개월 기준 연 3.00%입니다.'), [listed()])).toMatchObject({ kind: '못 견줌', why: '공시에 이 상품의 24개월 금리가 없어요.' });
  });
  it('증권사 상품은 견주지 않는다', () => {
    expect(toRow(read('가나증권 별빛발행어음은 연 3.00%입니다.'), undefined)).toMatchObject({ kind: '못 견줌', why: '증권사 상품이라 은행 예금과 달라요.' });
  });
});

describe('결과 문장', () => {
  it('예금이면 내 금액의 세후 이자 차이를 적는다', () => {
    expect(resultText(row('가나은행 별빛예금은 연 3.50%입니다.'), 10_000_000)).toBe('공시와 달라요. 1,000만 원이면 이자가 42,300원 적어요.');
    expect(resultText(row('가나은행 별빛예금은 연 2.50%입니다.'), 10_000_000)).toBe('공시와 달라요. 1,000만 원이면 이자가 42,300원 많아요.');
  });
  it('상품 한도까지만 계산한다', () => {
    const r = row('가나은행 별빛예금은 연 3.50%입니다.', listed({ limit: 1_000_000 }));
    expect(interestOf(r, 10_000_000)).toEqual({ principal: 1_000_000, months: 12, ai: 29_610, official: 25_380 });
  });
  it('최고금리와 견줬으면 그렇게 적는다', () => {
    const p = listed({ options: [option({ max: 3.2 })] });
    expect(resultText(row('가나은행 별빛예금은 최고 연 3.50%입니다.', p), 10_000_000)).toBe('공시 최고금리와 달라요. 1,000만 원이면 이자가 25,380원 적어요.');
    expect(resultText(row('가나은행 별빛예금은 최고 연 3.20%입니다.', p), 10_000_000)).toBe('3.20%는 우대조건을 모두 채워야 받는 최고금리예요.');
  });
  it('적금은 이자를 적지 않는다', () => {
    expect(resultText(row('가나은행 별빛적금은 연 3.50%입니다.', listed({ type: '적금', name: '별빛적금' })), 10_000_000)).toBe('공시와 달라요.');
  });
  it('공시와 다른 것만 세고, 최고금리만 말한 것은 넣지 않는다', () => {
    const wrong = row('가나은행 별빛예금은 연 3.50%입니다.');
    const same = row('가나은행 별빛예금은 연 3.00%입니다.');
    const none = toRow(read('가나은행 별빛예금은 연 3.00%입니다.'), undefined);
    expect(summaryText([wrong, same, none])).toBe('1개가 지금 공시와 달라요');
    expect(summaryText([same])).toBe('공시와 다른 금리는 없어요');
    expect(summaryText([none])).toBe('아직 견준 상품이 없어요');
  });
});

describe('적은 숫자 읽기', () => {
  it('금액은 1만 원부터 100억 원까지의 정수만 받는다', () => {
    expect([readAmount('1,000'), readAmount('1000000'), readAmount('0'), readAmount('1.5'), readAmount(''), readAmount('1000001')]).toEqual([10_000_000, 10_000_000_000, null, null, null, null]);
  });
  it('금리는 1%부터 20%까지만 받는다', () => {
    expect([readRate('4.05'), readRate('4.05%'), readRate('0.5'), readRate('21'), readRate(''), readRate('넷')]).toEqual([4.05, 4.05, null, null, null, null]);
  });
});
