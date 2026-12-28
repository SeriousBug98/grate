// 상품 페이지의 주소와 제목을 만든다.
import type { Product } from './finlife.ts';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** 금감원 회사 번호와 상품 코드로 만들어, 주가 바뀌어도 같은 상품이면 같은 주소가 된다. */
export function productPath(p: Pick<Product, 'type' | 'finCoNo' | 'finPrdtCd'>): string {
  return `/${p.type === '예금' ? 'deposit' : 'saving'}/${slug(`${p.finCoNo}-${p.finPrdtCd}`)}/`;
}

// 모델 버전은 주마다 바뀌어서 앞부분으로 찾는다
const AIS = [
  ['openai/', 'ChatGPT'],
  ['anthropic/', 'Claude'],
  ['google/', 'Gemini'],
  ['serpapi/google-ai-overview', 'Google AI 개요'],
  ['serpapi/google-ai-mode', 'Google AI 모드'],
  ['serpapi/naver-ai-mode', '네이버 AI 탭'],
  ['serpapi/naver-ai-overview', '네이버 AI 브리핑'],
  ['serpapi/bing-copilot', 'Copilot'],
];
/** 화면에 쓰는 AI 이름 */
export const aiName = (model: string) => AIS.find(([prefix]) => model.startsWith(prefix))?.[1] ?? model;

/**
 * 페이지 제목. 금리는 바뀔 수 있어 적지 않는다.
 * @param listed 지금 공시에 금리가 있는지
 */
export function productTitle(name: string, type: Product['type'], listed = true): string {
  return `${name}${!listed ? ', AI가 말했던 금리' : type === '예금' ? ' 금리와 세후 이자' : ' 금리'} | 그 금리`;
}

/** 회사와 상품 이름. "카카오뱅크 카카오뱅크 자유적금"처럼 되풀이하지 않는다. */
export const fullName = (company: string, name: string) => (name.startsWith(company) ? name : `${company} ${name}`);
