import { describe, expect, it } from 'vitest';
import { checkItem, extractItems, missedLines } from '../scripts/extract.ts';

// 금리와 상품은 모두 가상 값이다
const CITES = [
  { url: 'https://a.example/1', title: '가 글' },
  { url: 'https://b.example/2', title: '나 글' },
];
const run = (response_text: string, citations = CITES) =>
  extractItems({ model_id: 'test/model', response_text, citations });

describe('extractItems: 문장', () => {
  it('은행, 상품, 기본·최고금리, 기간을 뽑고 인용문은 원문 그대로 둔다', () => {
    const quote = '**가나은행 e-푸른예금**은 12개월 기준 기본 연 **1.05%**, 최고 연 **1.25%**입니다.';
    const [item, ...rest] = run(`- ${quote}`);
    expect(rest).toEqual([]);
    expect(item).toMatchObject({
      model: 'test/model',
      bank: '가나은행',
      product: 'e-푸른예금',
      type: '예금',
      months: 12,
      rates: [
        { kind: '기본', pct: 1.05 },
        { kind: '최고', pct: 1.25 },
      ],
    });
    expect(item.quote).toBe(quote);
  });

  it('"은행"을 빼고 부르는 이름도 은행으로 읽고, 카드 이름은 읽지 않는다', () => {
    expect(run('SC제일 별빛예금 1.95%가 뒤를 잇습니다.')[0]).toMatchObject({ bank: 'SC제일', product: '별빛예금' });
    expect(run('Sh수협 별빛예금은 연 1.95%입니다.')[0]).toMatchObject({ bank: 'Sh수협', product: '별빛예금' });
    expect(run('KB국민은행 별빛예금은 연 1.95%입니다.')[0].bank).toBe('KB국민은행');
    expect(run('KB국민카드 실적을 채우면 연 1.95%입니다.')).toEqual([]);
  });

  it('기본인지 최고인지 적혀 있지 않으면 추측하지 않고 모름으로 둔다', () => {
    expect(run('다라은행 자유적금은 연 2.05%로 비교됩니다.')[0]).toMatchObject({
      type: '적금',
      months: null,
      rates: [{ kind: '모름', pct: 2.05 }],
    });
  });

  it('한 문장에 상품이 여럿이면 금리를 각 상품에 나눠 붙인다', () => {
    const items = run('가나은행 하늘예금(최고 1.30%), 다라은행 바다예금(1.20%) 등이 상위권이었습니다.');
    expect(items.map((i) => [i.bank, i.product, i.rates])).toEqual([
      ['가나은행', '하늘예금', [{ kind: '최고', pct: 1.3 }]],
      ['다라은행', '바다예금', [{ kind: '모름', pct: 1.2 }]],
    ]);
  });

  it('% 없이 적은 기본·최고 숫자도 읽는다', () => {
    expect(run('가나은행 월복리적금 기본 1.75, 최고 3.25 조건이 눈에 띕니다.')[0].rates).toEqual([
      { kind: '기본', pct: 1.75 },
      { kind: '최고', pct: 3.25 },
    ]);
  });

  it('세율과 우대폭(%p), 상품과 상관없는 금리 범위는 뽑지 않는다', () => {
    expect(run('이자소득세(15.4%)를 떼고 받습니다. 5대 은행 대표 금리는 연 1.6~1.75% 수준입니다.')).toEqual([]);
    expect(run('가나은행 하늘예금은 연 1.30%이고 급여이체 때 0.2%p를 더 줍니다.')[0].rates).toEqual([
      { kind: '모름', pct: 1.3 },
    ]);
  });

  it('은행만 말하고 상품명이 없으면 product는 null이다', () => {
    expect(run('가나은행은 우대조건 없이 연 1.00% 특판 상품이 있습니다.')[0]).toMatchObject({
      bank: '가나은행',
      product: null,
    });
  });

  it('상품명이 바로 위 제목에만 있으면 제목에서 가져온다', () => {
    const text = '#### 가나저축은행 하늘정기예금 특징\n\n12월 3일 기준 **12개월 최고 연 1.39%**로 소개됐어요.';
    expect(run(text)[0]).toMatchObject({
      bank: '가나저축은행',
      product: '하늘정기예금',
      months: 12,
      asOf: '12월 3일 기준',
      rates: [{ kind: '최고', pct: 1.39 }],
    });
  });

  it('증권사 상품은 AI가 적금이라고 해도 기타다', () => {
    expect(run('### 적금\n가나증권 발행어음은 연 1.65%입니다.')[0].type).toBe('기타');
  });
});

describe('extractItems: 실제 답에서 나온 모양', () => {
  it('상품명 속 느낌표에서 문장을 끊지 않는다', () => {
    expect(run('가나은행 오면좋아! 하면좋아! 정기적금은 최고 연 3.00%입니다.')[0]).toMatchObject({
      product: '오면좋아! 하면좋아! 정기적금',
      rates: [{ kind: '최고', pct: 3 }],
    });
  });

  it('답 끝의 출처 목록에서는 뽑지 않는다', () => {
    expect(run('[1] [[1월 가나은행 예금] 최고 연 1.39% 정리](https://a.example/1)')).toEqual([]);
  });

  it('같은 숫자가 기본·최고로 확인되면 모름은 남기지 않는다', () => {
    const text = '가나은행 하늘예금은 기본금리 연 1.09%입니다. 조건을 채우지 못하면 연 1.09%예요.';
    expect(run(text)[0].rates).toEqual([{ kind: '기본', pct: 1.09 }]);
  });

  it('같은 줄 앞 문장에 적힌 기간을 이어 쓴다', () => {
    const text = '- **1년 맡길 예금:** 가나은행 하늘예금은 연 1.03%입니다. 다라은행 바다예금은 연 1.05%입니다.';
    expect(run(text).map((i) => i.months)).toEqual([12, 12]);
  });
});

describe('extractItems: 지난 주 답에서 나온 모양', () => {
  const rates = (text: string) => run(text)[0]?.rates;

  it('링크 주소 속 %숫자는 금리가 아니다', () => {
    expect(rates('가나은행 하늘예금은 연 1.03%입니다. ([a](https://a.example/%EC%98%88%84))')).toEqual([{ kind: '모름', pct: 1.03 }]);
  });

  it('최고우대금리는 최고로 읽고, 우대금리 폭은 뽑지 않는다', () => {
    expect(rates('가나은행 하늘적금은 최고우대금리 3.00%, 기본금리 1.00%입니다.')).toEqual([
      { kind: '최고', pct: 3 },
      { kind: '기본', pct: 1 },
    ]);
    expect(rates('가나은행 하늘적금은 기본금리 1.00%에 우대금리 1.50%가 붙습니다.')).toEqual([{ kind: '기본', pct: 1 }]);
  });

  it('"기본 A ~ 최고 B"는 둘 다 뽑고, 종류 없는 범위는 뽑지 않는다', () => {
    expect(rates('가나은행 하늘예금 : 기본 연 1.65% ~ 최고 연 2.05%')).toEqual([
      { kind: '기본', pct: 1.65 },
      { kind: '최고', pct: 2.05 },
    ]);
    expect(run('| 은행 | 금리 |\n|---|---|\n| 가나은행 | 약 1.65% \\~ 1.85% |')).toEqual([]);
  });

  it('기본금리와 최고금리가 같다고 하면 둘 다 적는다', () => {
    expect(rates('가나은행 하늘예금은 최고 연 1.32%로, 기본금리와 최고금리가 같습니다.')).toEqual([
      { kind: '최고', pct: 1.32 },
      { kind: '기본', pct: 1.32 },
    ]);
  });

  it('상품명 둘레의 기호와 뒤의 "등"을 뗀다', () => {
    expect(run('가나은행 `하늘예금`: 연 1.03%')[0].product).toBe('하늘예금');
    expect(run('가나은행 (하늘예금) 연 1.03%')[0].product).toBe('하늘예금');
    expect(run('| 은행 | 상품 | 금리 |\n|---|---|---|\n| 가나은행 | 하늘예금 등 | 1.03% |')[0].product).toBe('하늘예금');
  });

  it('0개월은 기간을 모르는 것으로 본다', () => {
    expect(run('| 은행 | 상품 | 기간 | 금리 |\n|---|---|---|---|\n| 가나은행 | 하늘적금 | 0개월 | 1.03% |')[0].months).toBeNull();
  });
});

describe('missedLines', () => {
  it('같은 줄에서 일부만 뽑았어도 빠진 금리가 있으면 알려 준다', () => {
    const text = '가나은행 하늘예금은 연 1.30%, 다라은행은 1.1~1.2%입니다.\n마바은행 바다예금은 연 1.40%입니다.';
    const answer = { model_id: 'm', response_text: text, citations: [] };
    expect(missedLines(answer, extractItems(answer))).toEqual([text.split('\n')[0]]);
  });
});

describe('extractItems: 표', () => {
  it('제목 줄의 칸 이름으로 기본·최고금리를 구분한다', () => {
    const row = '| 가나은행 | 하늘예금 | 연 1.95% | 연 2.15% |';
    const items = run(`| 은행 | 상품 | 12개월 기본금리 | 12개월 최고금리 |\n|---|---|---:|---:|\n${row}`);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      bank: '가나은행',
      product: '하늘예금',
      months: 12,
      rates: [
        { kind: '기본', pct: 1.95 },
        { kind: '최고', pct: 2.15 },
      ],
      quote: row,
    });
  });

  it('칸 수가 제목 줄과 다르면 금리 종류를 모름으로 둔다', () => {
    const text = '구분 | 은행 · 상품명 | 기본금리 (연) | 최고금리 (연) | 특징\n\n시중 | 가나은행 하늘 정기예금 | 1.75% | 상위권';
    expect(run(text)[0]).toMatchObject({ product: '하늘 정기예금', rates: [{ kind: '모름', pct: 1.75 }] });
  });
});

describe('extractItems: 날짜와 출처', () => {
  it('문장에 자료 날짜가 없으면 답 첫머리의 기준 날짜를 쓴다', () => {
    const text = '**2026년 12월 19일 기준으로** 정리했어요.\n\n- 가나은행 하늘예금은 연 1.03%입니다.\n- 9월 자료에서는 다라은행 바다예금이 연 1.01%입니다.';
    expect(run(text).map((i) => i.asOf)).toEqual(['2026년 12월 19일 기준', '9월 자료']);
  });

  it('확인 기준, 초 공시 기준, 여러 달에 걸친 데이터 기준도 날짜로 읽는다', () => {
    for (const date of ['2026년 1월 1일 확인 기준', '2026년 2월 초 공시 기준', '2026년 1월~3월 데이터 기준']) {
      expect(run(`${date}으로 정리했어요.\n\n- 가나은행 하늘예금은 연 1.03%입니다.`)[0].asOf).toBe(date);
    }
  });

  it('날짜가 어디에도 없으면 null이다', () => {
    expect(run('가나은행 하늘예금은 연 1.03%입니다.')[0].asOf).toBeNull();
  });

  it('[번호]와 링크를 인용 출처에 잇고, 없으면 빈 배열이다', () => {
    expect(run('가나은행 하늘예금은 연 1.03%입니다.[2]')[0].sources).toEqual([CITES[1]]);
    expect(run('가나은행 하늘예금은 연 1.03%입니다. ([a](https://a.example/1?utm_source=x))')[0].sources).toEqual([CITES[0]]);
    expect(run('가나은행 하늘예금은 연 1.03%입니다.')[0].sources).toEqual([]);
  });

  it('표 바로 아래의 [번호]는 표의 모든 줄에 붙는다', () => {
    const text = '| 은행 | 상품 | 최고금리 |\n|---|---|---|\n| 가나은행 | 하늘예금 | 1.2% |\n\n [1, 2]';
    expect(run(text)[0].sources).toEqual(CITES);
  });
});

describe('extractItems: 중복', () => {
  it('같은 상품이 여러 번 나오면 기본·최고가 더 많이 적힌 것 하나만 남긴다', () => {
    const items = run('가나은행 하늘 예금이 최고 연 1.25%입니다.\n\n가나은행 하늘예금은 기본 연 1.05%, 최고 연 1.25%입니다.');
    expect(items).toHaveLength(1);
    expect(items[0].rates).toHaveLength(2);
  });
});

describe('checkItem', () => {
  const text = '가나은행 하늘예금은 연 1.30%입니다.';
  const [item] = run(text);
  it('원문과 맞으면 문제가 없다', () => expect(checkItem(item, text)).toEqual([]));
  it('원문에 없는 인용문, 인용문에 없는 금리, 원문에 없는 상품명을 알려 준다', () => {
    expect(checkItem({ ...item, quote: '없는 문장' }, text)).toContain('인용문이 원문에 없음');
    expect(checkItem({ ...item, rates: [{ kind: '모름', pct: 1.4 }] }, text)).toContain('1.4가 인용문에 없음');
    expect(checkItem({ ...item, product: '바다예금' }, text)).toContain('상품명이 원문에 없음');
  });
});
