// 조건과 금리를 바꿀 때마다 달라지는 글과 목록. 빌드와 브라우저가 같은 코드로 만든다.
import { CHIP_LABEL, CHIPS, type Chip } from './conditions.ts';
import { atLeast, bestByBank, byRate, type Found } from './find.ts';
import type { Rate } from './judge.ts';
import type { Named } from './named.ts';
import { applied, rateFor, type Offer } from './offers.ts';
import { pct } from './screen.ts';

/** AI가 말한 금리의 종류 */
export const KIND: Record<Rate['kind'], string> = { 기본: '기본금리', 최고: '최고금리', 모름: '종류 안 적힘' };

/** 목록에 처음부터 보여 줄 은행 수. 나머지는 "더 보기"를 누르면 펼친다 */
export const SHOWN = 11;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const headline = (banks: number, want: number) =>
  banks ? `지금 ${pct(want)} 이상 받을 수 있는 은행이 ${banks}곳 있어요` : `${pct(want)} 이상 받을 수 있는 곳은 지금 공시에 없어요`;

const added = (o: Offer, chips: Chip[]) => applied(o, chips).map((b) => `${CHIP_LABEL[b.chip]} +${b.pct.toFixed(2)}%p`).join(', ');
export const condition = (o: Offer, chips: Chip[]) => (added(o, chips) ? `${added(o, chips)} 포함` : '조건 없이 받는 금리');

/** 버튼을 다 눌러도 닿지 않는 최고금리. 다른 조건이 더 있거나 조건을 읽지 못한 예금이다 */
export const rest = (o: Offer) => (o.max > rateFor(o, [...CHIPS]) ? o.max : null);

export const namedText = (named: Named, weeks: number) =>
  `이 은행은 ${named === '한 번도 안 나옴' ? `${weeks}주 동안` : '이번 주'} AI 답에 ${named === '이번 주에 나옴' ? '나왔어요' : '안 나왔어요'}`;

/** @param list 조건 없이 want 이상 받는 은행 */
export function unnamedText(list: Found[], want: number): string {
  const out = list.filter(({ offer }) => offer.named !== '이번 주에 나옴').length;
  const banks = `조건 없이 ${pct(want)} 이상 주는 은행 ${list.length}곳`;
  if (!out) return `${banks}은 모두 이번 주 AI 답에 나왔어요`;
  return `${banks}${out === list.length ? '은 모두' : ` 중 ${out}곳은`} 이번 주 AI 답에 안 나왔어요`;
}

function row(o: Offer, chips: Chip[], extra: boolean): string {
  const small = [
    `<small>${escape(o.name)}</small>`,
    o.named === '이번 주에 나옴' && '<small class="up">이번 주 AI 답에 나옴</small>',
    added(o, chips) && `<small class="up">${added(o, chips)} 포함</small>`,
    rest(o) && `<small>조건을 모두 채우면 최고 ${pct(rest(o)!)}</small>`,
  ];
  return `<li${extra ? ' class="extra"' : ''}><a class="row" href="${o.path}"><span><b>${escape(o.company)}</b>${small.filter(Boolean).join('')}</span></a></li>`;
}

/** 원하는 금리 이상인 은행을 금리별로 묶은 목록. 없으면 가장 가까운 세 곳 */
export function listHtml(offers: Offer[], chips: Chip[], want: number, shown: number): string {
  const all = bestByBank(offers, chips);
  const fit = atLeast(all, want);
  const list = fit.length ? fit : all.slice(0, 3);
  let n = 0;
  const groups = byRate(list).map((g) => {
    const hidden = n >= shown;
    const rows = g.list.map(({ offer }) => row(offer, chips, n++ >= shown && !hidden)).join('');
    return `<section${hidden ? ' class="extra"' : ''}><h2>${pct(g.rate)}<span>${g.list.length}곳</span></h2><ul>${rows}</ul></section>`;
  });
  const note = list.some(({ offer }) => offer.named === '이번 주에 나옴')
    ? '"AI 답에 나옴" 표시가 없으면 이번 주 AI 답에 안 나온 은행이에요.'
    : `아래 ${list.length}곳은 모두 이번 주 AI 답에 안 나온 은행이에요.`;
  return [
    fit.length ? '' : '<p class="near"><b>가장 가까운 곳</b></p>',
    `<p class="note why">${note}</p>`,
    ...groups,
    list.length > shown ? `<button type="button" class="lnk" data-more>${list.length - shown}곳 더 보기</button>` : '',
  ].join('');
}
