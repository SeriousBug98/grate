// 매일 아침 다시 만들지 못하면 마지막 화면이 그대로 남는다. 보는 때에 오래된 자료인지 알려 준다
import { shortDate } from './screen.ts';

const DAY = 86_400_000;
/** 매일 받으므로, 이틀이 지났으면 적어도 한 번은 받지 못한 것이다 */
const OFFICIAL_DAYS = 2;
/** AI 답은 일요일마다 한 주가 시작된다. 다음 주 답을 확인해서 넣는 데 사흘까지는 기다린다 */
const ANSWER_DAYS = 10;

/** 지금 보여 주는 공시와 AI 답이 오래됐으면 알릴 문장. checkedAt은 공시를 받은 시각, week는 답을 모은 주 */
export function staleNotes(checkedAt: string, week: string, now: Date): string[] {
  const days = (from: string) => Math.floor((now.getTime() - new Date(from).getTime()) / DAY);
  const official = days(checkedAt);
  const notes: string[] = [];
  if (official >= OFFICIAL_DAYS)
    notes.push(`공시를 ${official}일 전에 받은 뒤로 새로 받지 못했어요. 그사이 금리가 바뀌었을 수 있으니 금융감독원에서 확인하세요.`);
  if (days(`${week}T00:00:00+09:00`) >= ANSWER_DAYS)
    notes.push(`AI 답은 ${shortDate(week)} 주에 모은 것이 마지막이에요. 그 뒤에 나온 답은 아직 넣지 못했어요.`);
  return notes;
}
