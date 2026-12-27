import { describe, expect, it } from 'vitest';
import { tallyKinds } from '../src/lib/kinds.ts';

// 금리는 모두 가상 값이다
const answer = (kind: '기본' | '최고' | '모름', verdict: '공시와 같음' | '공시와 다름' | '최고금리만 말함', model = 'a/one') => ({
  model,
  rates: [{ kind, pct: 3 }],
  verdict,
});

describe('tallyKinds', () => {
  it('금리의 종류를 적은 답과 안 적은 답으로 나눠, 공시와 다른 것을 센다', () => {
    const t = tallyKinds([answer('모름', '공시와 다름'), answer('모름', '공시와 같음'), answer('기본', '공시와 같음'), answer('기본', '공시와 다름'), answer('기본', '공시와 같음')]);
    expect(t.unnamed).toEqual({ total: 2, wrong: 1 });
    expect(t.named).toEqual({ total: 3, wrong: 1 });
  });
  it('최고라고 밝힌 금리가 공시 최고금리와 같으면 다른 것으로 세지 않는다', () => {
    expect(tallyKinds([answer('최고', '최고금리만 말함')]).named).toEqual({ total: 1, wrong: 0 });
  });
  it('금리가 여럿이면 하나라도 종류를 안 적었을 때 안 적은 답으로 센다', () => {
    const mixed = { model: 'a/one', verdict: '공시와 같음' as const, rates: [{ kind: '기본' as const, pct: 3 }, { kind: '모름' as const, pct: 3.2 }] };
    expect(tallyKinds([mixed]).unnamed.total).toBe(1);
  });
  it('안 적은 답의 절반 넘게가 한 AI에서 나왔으면 어느 AI인지 알려 준다', () => {
    expect(tallyKinds([answer('모름', '공시와 다름'), answer('모름', '공시와 다름'), answer('모름', '공시와 같음', 'b/two')]).mostly).toEqual({ model: 'a/one', count: 2 });
    expect(tallyKinds([answer('모름', '공시와 다름'), answer('모름', '공시와 같음', 'b/two')]).mostly).toBeNull();
    expect(tallyKinds([answer('기본', '공시와 같음')]).mostly).toBeNull();
  });
});
