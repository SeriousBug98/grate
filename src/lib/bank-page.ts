// AI 답에 나온 은행을 GenRank의 은행 페이지로 잇는다. 그 은행이 어느 질문의 답에 몇 번 나왔는지 볼 수 있다.
import table from '../../data/bank-pages.json';

/** @param bank AI 답에 적힌 은행 이름. GenRank 순위에 없으면 undefined */
export function bankPage(bank: string): string | undefined {
  const slug = (table.pages as Record<string, string>)[bank];
  return slug && `https://www.genrank.com/ko-kr/e/${encodeURIComponent(slug)}`;
}
