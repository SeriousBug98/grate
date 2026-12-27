import { describe, expect, it } from 'vitest';
import data from '../data/condition-mentions.json';
import { SAID, tallyMentions, type Mention } from '../src/lib/mentions.ts';

const mention = (week: string, model: string, said: Mention['said']): Mention => ({ week, model, said, quote: said === '언급 없음' ? null : '글', note: null });

describe('tallyMentions', () => {
  const t = tallyMentions([
    mention('2027-01-10', 'a', '조건 이름만 적음'),
    mention('2027-01-03', 'a', '조건의 몫을 적음'),
    mention('2027-01-03', 'b', '빼면 알 수 있음'),
    mention('2027-01-03', 'c', '우대조건만 언급'),
    mention('2027-01-10', 'b', '언급 없음'),
  ]);
  it('조건 이름을 든 답은 몫을 적은 답과 이름만 적은 답을 모두 센다', () => {
    expect(t.total).toBe(5);
    expect(t.named).toBe(3);
  });
  it('빼야 알 수 있는 답은 몫을 직접 적은 답으로 세지 않는다', () => {
    expect(t.stated).toBe(1);
  });
  it('몇 주의 답인지와 처음, 마지막 주를 알려 준다', () => {
    expect(t.weeks).toEqual({ count: 2, from: '2027-01-03', to: '2027-01-10' });
  });
  it('모든 답을 한 묶음에만 넣고, 비어 있는 묶음은 뺀다', () => {
    expect(t.groups.map((g) => [g.said, g.items.length])).toEqual(SAID.map((said) => [said, 1]));
    expect(tallyMentions([mention('2027-01-03', 'a', '언급 없음')]).groups).toHaveLength(1);
  });
});

describe('data/condition-mentions.json', () => {
  it('정한 분류만 쓰고, 같은 주에 같은 AI의 답이 두 번 들어가지 않는다', () => {
    const items = data.items as Mention[];
    expect(items.filter((x) => !SAID.includes(x.said))).toEqual([]);
    expect(new Set(items.map((x) => `${x.week} ${x.model}`)).size).toBe(items.length);
  });
  it('우대조건을 말한 답에는 모두 인용문이 있다', () => {
    expect(data.items.filter((x) => (x.said === '언급 없음') !== (x.quote === null))).toEqual([]);
  });
});
