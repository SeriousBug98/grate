// 상품 페이지의 주소와 제목을 만든다.
import type { Product } from './finlife.ts';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** 금감원 회사 번호와 상품 코드로 만들어, 주가 바뀌어도 같은 상품이면 같은 주소가 된다. */
export function productPath(p: Pick<Product, 'type' | 'finCoNo' | 'finPrdtCd'>): string {
  return `/${p.type === '예금' ? 'deposit' : 'saving'}/${slug(`${p.finCoNo}-${p.finPrdtCd}`)}/`;
}

// 모델 버전은 주마다 바뀌어서 앞부분으로 찾는다
const AIS = [
  ['openai/', 'ChatGPT', 'chatgpt'],
  ['anthropic/', 'Claude', 'claude'],
  ['google/', 'Gemini', 'gemini'],
  ['serpapi/google-ai-overview', 'Google AI 개요', 'google-overview'],
  ['serpapi/google-ai-mode', 'Google AI 모드', 'google-mode'],
  ['serpapi/naver-ai-mode', '네이버 AI 탭', 'naver-tab'],
  ['serpapi/naver-ai-overview', '네이버 AI 브리핑', 'naver-briefing'],
  ['serpapi/bing-copilot', 'Copilot', 'copilot'],
];

/** 화면에 쓰는 AI 이름과, 주소 뒤에 붙이는 조각 */
export function aiOf(model: string): { name: string; slug: string } {
  const found = AIS.find(([prefix]) => model.startsWith(prefix));
  return found ? { name: found[1], slug: found[2] } : { name: model, slug: slug(model) };
}

/** 답마다의 주소. 한 상품에 같은 AI의 답이 여럿이면 둘째부터 번호를 붙인다. */
export function answerUrls(answers: { path: string; model: string }[]): string[] {
  const seen = new Map<string, number>();
  return answers.map(({ path, model }) => {
    const url = `${path}#${aiOf(model).slug}`;
    const n = (seen.get(url) ?? 0) + 1;
    seen.set(url, n);
    return n === 1 ? url : `${url}-${n}`;
  });
}

/**
 * 페이지 제목. 답마다 금리와 판정이 다를 수 있어 금리는 적지 않는다.
 * @param listed 지금 공시에 금리가 있는지
 */
export function productTitle(name: string, answers: number, listed = true): string {
  const what = answers ? `AI 답 ${answers}개와 지금 공시 비교` : listed ? '지금 공시와 AI가 말했던 금리' : 'AI가 말했던 금리';
  return `${name} 금리, ${what} | 그 금리`;
}

/** 회사와 상품 이름. "카카오뱅크 카카오뱅크 자유적금"처럼 되풀이하지 않는다. */
export const fullName = (company: string, name: string) => (name.startsWith(company) ? name : `${company} ${name}`);
