// 가입 전에 은행에 물어볼 글을 만든다. 공시에서 읽은 값은 단정하지 않고 맞는지 묻는다.
import { CHIP_LABEL, type Chip } from './conditions.ts';
import { fullName } from './address.ts';
import { applied, rateFor, type Offer } from './offers.ts';
import { amountText, pct } from './screen.ts';

/** @param principal 맡길 금액(원). 안 적었으면 0 */
export function askText(o: Offer, chips: Chip[], principal: number, months: number, officialMonth: string): string {
  const bonuses = applied(o, chips);
  const rate = rateFor(o, chips);
  const sum = bonuses.map((b) => `${CHIP_LABEL[b.chip]} +${b.pct.toFixed(2)}%p`).join(', ');
  const capped = Math.round((o.base + bonuses.reduce((n, b) => n + b.pct, 0)) * 100) > Math.round(o.max * 100);
  const over = o.limit !== null && principal > o.limit;
  const questions = [
    bonuses.length
      ? `기본금리 연 ${pct(o.base)}에 ${sum}를 ${capped ? `더하면 최고금리인 연 ${pct(rate)}까지만 받는 게` : `더해 연 ${pct(rate)}가`} 맞나요? 제가 그 조건에 해당하는지도 확인해 주세요.`
      : `지금 가입하면 연 ${pct(rate)}가 맞나요?`,
    rate < o.max && `최고금리 연 ${pct(o.max)}를 받으려면 어떤 조건을 채워야 하고, 조건마다 금리가 얼마씩 올라가나요?`,
    o.members !== null && `${o.members ? `가입 대상이 "${o.members}"인데` : '가입 대상에 제한이 있다고 되어 있는데'}, 제가 가입할 수 있나요?`,
    over && `한 사람이 ${amountText(o.limit!)}까지만 넣을 수 있나요?`,
    '만기 전에 해지하면 금리가 얼마인가요?',
    '만기가 지난 뒤에 그대로 두면 금리가 얼마인가요?',
  ].filter((q) => typeof q === 'string');
  return [
    `${fullName(o.company, o.name)} ${months}개월${principal ? `, ${amountText(principal)}을` : '에'} 맡기려고 해요.`,
    '',
    ...questions.map((q, n) => `${n + 1}. ${q}`),
    '',
    `(금리와 조건은 금융감독원 금융상품 한눈에, ${officialMonth} 공시에서 봤어요.)`,
  ].join('\n');
}
