// AI 답에 적힌 은행 이름을 공시의 회사 이름과 잇는다.
const LETTERS = '에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 제트'.split(' ');
/** "OK" → "오케이". 공시에는 "디비저축은행"과 "HB저축은행"처럼 두 가지 표기가 섞여 있다 */
const spell = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => LETTERS[c.charCodeAt(0) - 65]);

/** 흔히 부르는 이름이 공시의 회사 이름과 다른 곳 */
const COMPANY: Record<string, string> = Object.fromEntries(
  [
    ['SC제일', '한국스탠다드차타드'],
    ['SC', '한국스탠다드차타드'],
    ['한국SC', '한국스탠다드차타드'],
    ['iM', '아이엠뱅크'],
    ['대구', '아이엠뱅크'],
    ['DGB대구', '아이엠뱅크'],
    ['JB전북', '전북'],
    ['KDB산업', '한국산업'],
    ['산업', '한국산업'],
    ['IBK기업', '중소기업'],
    ['기업', '중소기업'],
    ['KB국민', '국민'],
    ['NH농협', '농협'],
    ['Sh수협', '수협'],
    ['BNK부산', '부산'],
    ['BNK경남', '경남'],
    ['SBI저축', '교보SBI저축'],
  ].map(([called, listed]) => [spell(called), spell(listed)]),
);

/** 은행을 견줄 때 쓰는 이름. 표기가 달라도 같은 은행이면 같다 */
export function bankKey(name: string): string {
  const key = spell(name.replace(/주식회사|\(주\)|㈜|\s/g, ''))
    .replace('상호저축', '저축')
    .replace(/은행$/, '');
  return COMPANY[key] ?? key;
}
