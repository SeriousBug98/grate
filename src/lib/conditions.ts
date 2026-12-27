// 공시의 우대조건 문장에서 칩에 해당하는 조건의 금리를 읽는다.
// 숫자가 공시 최고금리와 맞을 때만 쓰고, 맞지 않으면 추측하지 않는다(null).

export const CHIPS = ['첫 거래', '마케팅 동의', '비대면 가입'] as const;
export type Chip = (typeof CHIPS)[number];
/** 버튼에 보이는 말. 계산에는 CHIPS의 이름을 쓴다 */
export const CHIP_LABEL: Record<Chip, string> = {
  '첫 거래': '이 은행과 처음 거래해요',
  '마케팅 동의': '마케팅 알림에 동의할게요',
  '비대면 가입': '앱이나 인터넷으로 가입할게요',
};
export type Bonus = { chip: Chip; pct: number; text: string };

const PCT = /(\d+(?:\.\d+)?)\s*%/;
const NUMBERED = /^[\s\-*]*(?:[①-⑳]|\d+[.)]|[가-하]\.)\s*/;
/** "최대우대금리 : 0.4%"처럼 전체 상한을 적은 줄 */
const CAP = /최(?:고|대)[가-힣\s:(]*(\d+(?:\.\d+)?)\s*%/;
/** 다른 조건이 함께 붙거나 뜻이 달라 칩 하나로 볼 수 없는 줄 */
const MIXED = /\+(?!\s*\d)|재예치|다시|창구|만\s*\d+\s*세|\d+년\s*이상/;
const RULES: [Chip, RegExp][] = [
  ['첫 거래', /첫\s*(?:예금\s*)?거래|최초\s*(?:거래|신규)|신규\s*고객|미보유|보유\s*이력이?\s*없는/],
  ['마케팅 동의', /마케팅[가-힣()\s]*동의|(?:알림|정보)[^\d]*동의/],
  ['비대면 가입', /비대면|(?:인터넷|모바일)뱅킹을?\s*통해\s*가입/],
];

const cents = (n: number) => Math.round(n * 100);

export function readBonuses(conditions: string, option: { months: number; base: number; max: number }): Bonus[] | null {
  const extra = cents(option.max) - cents(option.base);
  if (extra === 0) return [];

  const all: number[] = [];
  const caps: number[] = [];
  const bonuses: Bonus[] = [];
  for (const line of conditions.split('\n')) {
    const cap = line.match(CAP);
    if (cap && !NUMBERED.test(line)) {
      caps.push(cents(Number(cap[1])));
      continue;
    }
    const pct = pctFor(line, option.months);
    if (pct === null) continue;
    all.push(cents(pct));
    const chip = MIXED.test(line) ? undefined : RULES.find(([, rule]) => rule.test(line))?.[0];
    if (chip && !bonuses.some((b) => b.chip === chip)) {
      bonuses.push({ chip, pct, text: line.replace(NUMBERED, '').replace(/^[\s\-*]+/, '').replace(/\s+/g, ' ').trim() });
    }
  }
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const total = sum(all);
  const fits = total === extra || (caps.includes(extra) && total >= extra) || sum(bonuses.map((b) => cents(b.pct))) === extra;
  return fits ? bonuses : null;
}

/** 한 줄의 금리. "3개월 0.2% / 6, 9개월 0.3%"처럼 기간마다 다르면 그 기간의 것을 쓴다. */
function pctFor(line: string, months: number): number | null {
  for (const m of line.matchAll(/((?:\d+\s*,\s*)*\d+)개월\s*(\d+(?:\.\d+)?)\s*%/g)) {
    if (m[1].split(',').map(Number).includes(months)) return Number(m[2]);
  }
  const m = line.match(PCT);
  return m ? Number(m[1]) : null;
}
