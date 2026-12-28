import { describe, expect, it } from 'vitest';
import { bankKey } from '../src/lib/link.ts';

// 은행 이름은 표기를 견주는 데만 쓴다

describe('bankKey', () => {
  it('흔히 부르는 이름과 공시의 회사 이름을 같게 본다', () => {
    for (const [called, company] of [
      ['SC제일은행', '한국스탠다드차타드은행'],
      ['SC제일', '한국스탠다드차타드은행'],
      ['Sh수협', '수협은행'],
      ['SH수협은행', '수협은행'],
      ['KB국민은행', '국민은행'],
      ['NH농협은행', '농협은행주식회사'],
      ['IBK기업은행', '중소기업은행'],
      ['KDB산업은행', '한국산업은행'],
      ['iM뱅크', '아이엠뱅크'],
      ['하나은행', '주식회사 하나은행'],
      ['DB저축은행', '디비저축은행'],
      ['NH저축은행', '엔에이치저축은행'],
      ['대명저축은행', '대명상호저축은행'],
    ])
      expect([called, bankKey(called)]).toEqual([called, bankKey(company)]);
  });
  it('이름이 비슷해도 다른 회사는 다르게 본다', () => {
    expect(bankKey('우리은행')).not.toBe(bankKey('우리저축은행'));
    expect(bankKey('우리저축은행')).not.toBe(bankKey('우리금융저축은행'));
    expect(bankKey('KB국민은행')).not.toBe(bankKey('KB저축은행'));
    expect(bankKey('키움저축은행')).not.toBe(bankKey('키움예스저축은행'));
  });
});
