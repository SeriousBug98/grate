import { describe, expect, it } from 'vitest';
import { readBonuses } from '../src/lib/conditions.ts';

// 조건 문장과 금리는 모두 가상으로 지은 것이다
const read = (text: string, base: number, max: number, months = 12) => readBonuses(text, { months, base, max });
const chips = (text: string, base: number, max: number) => read(text, base, max)?.map((b) => [b.chip, b.pct]);

describe('readBonuses: 숫자가 맞을 때만 읽는다', () => {
  it('모든 조건의 합이 최고금리와 맞으면 칩에 해당하는 것을 돌려준다', () => {
    expect(chips('① 첫거래 고객 : 0.30%p\n② 마케팅 동의 : 0.10%p\n③ 급여이체 : 0.20%p', 1, 1.6)).toEqual([['첫 거래', 0.3], ['마케팅 동의', 0.1]]);
  });
  it('합이 더 커도 적어 둔 상한이 최고금리와 맞으면 읽는다', () => {
    expect(chips('* 최대우대금리 : 0.40%\n1. 신규고객 0.30%\n2. 마케팅전체동의 0.20%', 1, 1.4)).toEqual([['첫 거래', 0.3], ['마케팅 동의', 0.2]]);
  });
  it('칩 조건만 더해 최고금리와 맞아도 읽는다', () => {
    expect(chips('1. 최초 거래 고객 (0.20%)\n2. 펀드 보유 시 0.10%', 1, 1.2)).toEqual([['첫 거래', 0.2]]);
  });
  it('어느 쪽으로도 맞지 않으면 null', () => {
    expect(read('① 비대면 가입 0.30%\n② 매달 로그인 0.20%', 1, 3)).toBeNull();
    expect(read('해당 없음', 1, 1.5)).toBeNull();
  });
  it('우대가 없는 상품은 빈 배열', () => expect(read('없음', 1, 1)).toEqual([]));
  it('소수 계산 오차 때문에 틀리지 않는다', () => {
    expect(chips('첫거래 0.10%\n마케팅 동의 0.20%', 3.6, 3.9)).toEqual([['첫 거래', 0.1], ['마케팅 동의', 0.2]]);
  });
});

describe('readBonuses: 조건 나누기', () => {
  it('첫 거래, 마케팅 동의, 비대면 가입을 알아본다', () => {
    const chip = (line: string) => chips(`${line} 0.10%`, 1, 1.1)?.[0]?.[0];
    for (const s of ['첫예금거래', '최초신규고객', '최근 12개월 정기예금 미보유 고객', '6개월 동안 예금 보유이력이 없는 경우']) expect(chip(s)).toBe('첫 거래');
    for (const s of ['마케팅동의고객', '개인(신용)정보 수집/이용 동의', '혜택알림 동의']) expect(chip(s)).toBe('마케팅 동의');
    for (const s of ['비대면 채널 가입', '인터넷/모바일뱅킹을 통해 가입 :']) expect(chip(s)).toBe('비대면 가입');
  });
  it('다른 조건이 함께 붙거나 뜻이 다른 줄은 칩에 넣지 않는다', () => {
    for (const s of ['거래기간 5년이상 + 마케팅동의', '비대면 재예치', '다시 거래하는 고객(12개월 미보유)', '만 65세이상 신규고객', '인터넷뱅킹 가입 후 창구 신규']) {
      expect(chips(`${s} 0.10%\n급여이체 0.10%`, 1, 1.2)).toEqual([]);
    }
  });
  it('기간마다 금리가 다르면 그 기간의 숫자를 쓴다', () => {
    const text = '①비대면금리 최대 0.50% (3개월 0.20% / 6, 9개월 0.30% / 12개월 0.50%)';
    expect(read(text, 1, 1.5, 12)?.[0].pct).toBe(0.5);
    expect(read(text, 1, 1.3, 9)?.[0].pct).toBe(0.3);
    expect(read(text, 1, 1.2, 3)?.[0].pct).toBe(0.2);
  });
  it('조건 원문을 함께 준다', () => {
    expect(read('① 첫거래   고객 : 0.10%p', 1, 1.1)?.[0].text).toBe('첫거래 고객 : 0.10%p');
  });
});
