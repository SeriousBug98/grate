import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { banksIn } from '../scripts/extract.ts';
import { namedIn, namesOf, type NamedWeek } from '../src/lib/named.ts';

const weeks: NamedWeek[] = [
  { week: '2026-01-11', answers: 6, banks: ['OK저축은행', 'SC제일은행'] },
  { week: '2026-01-04', answers: 6, banks: ['하늘저축은행'] },
];

describe('namedIn', () => {
  const named = namedIn(weeks);
  it('가장 최근 주에 나왔는지, 지난 주에라도 나왔는지 나눈다', () => {
    expect(named('하늘저축은행')).toBe('이번 주에 안 나옴');
    expect(named('바다저축은행')).toBe('한 번도 안 나옴');
  });
  it('공시와 AI의 표기가 달라도 같은 은행으로 본다', () => {
    expect(named('오케이저축은행')).toBe('이번 주에 나옴');
    expect(named('한국스탠다드차타드은행')).toBe('이번 주에 나옴');
    expect(named('주식회사 하늘저축은행')).toBe('이번 주에 안 나옴');
  });
  it('이름이 바뀌었거나 앞에 그룹 이름이 붙은 은행도 잇는다', () => {
    const old = namedIn([{ week: '2026-01-11', answers: 6, banks: ['iM은행', 'JB전북은행', '한국SC은행'] }]);
    for (const company of ['아이엠뱅크', '전북은행', '한국스탠다드차타드은행']) expect(old(company)).toBe('이번 주에 나옴');
  });
});

it('같은 은행을 여러 이름으로 적었으면 가장 긴 이름 하나만 남긴다', () => {
  expect(namesOf(['하늘저축은행', 'SC제일', 'SC제일은행', 'Sh수협', 'SH수협은행'])).toEqual(['하늘저축은행', 'SC제일은행', 'SH수협은행']);
});

describe('banksIn', () => {
  it('여러 은행을 묶어 줄여 쓴 이름도 하나씩 뽑는다', () => {
    expect(banksIn('하늘·바다·구름저축은행 등이 높아요.')).toEqual(['구름저축은행', '바다저축은행', '하늘저축은행']);
    expect(banksIn('달·별은행이 있어요.')).toEqual(['달은행', '별은행']);
  });
  it('일반 은행과 저축은행을 섞어 묶었으면 "저축"이 붙은 것만 저축은행으로 본다', () => {
    expect(banksIn('제휴 은행: 달·별·하늘저축·바다저축은행')).toEqual(['달은행', '바다저축은행', '별은행', '하늘저축은행']);
  });
  it('시중은행 뒤 괄호 안의 이름도 뽑는다', () => {
    expect(banksIn('5대 시중은행(KB, 달빛, 별빛은행, NH 등)보다 높아요.')).toEqual(['달빛은행', '별빛은행', 'KB국민은행', 'NH농협은행']);
  });
  it('예금·적금처럼 은행이 아닌 말은 은행으로 만들지 않는다', () => {
    expect(banksIn('예금·적금·하늘은행 순서로 봤어요. 오픈뱅크 말고 뱅크도 있어요.')).toEqual(['하늘은행']);
    expect(banksIn('1금융권(시중·지방·인터넷은행)에서 기간·금액·은행을 고르고, 은행연합회·저축은행중앙회에서 확인하세요.')).toEqual([]);
  });
  it('답에 적힌 은행 이름을 한 번씩 뽑고, 은행 종류를 가리키는 말은 뺀다', () => {
    expect(banksIn('**하늘저축은행**과 바다은행이 높아요. 시중은행보다 저축은행이 높고, 하늘저축은행은 특판도 있어요.')).toEqual(['바다은행', '하늘저축은행']);
  });
});

describe('data/named-banks.json', () => {
  it('답을 넣은 가장 최근 주가 들어 있다', () => {
    const data = JSON.parse(readFileSync('data/named-banks.json', 'utf8'));
    expect(data.weeks.map((w: NamedWeek) => w.week)).toContain(readdirSync('data/answers').sort().at(-1));
  });
});
