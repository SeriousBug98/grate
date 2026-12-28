// 은행마다의 공시 파일. 붙여 넣은 답에 나온 은행의 것만 브라우저가 받는다. 빌드 결과에만 있고 저장소에는 넣지 않는다
import type { APIContext } from 'astro';
import type { Listed } from '../../lib/official.ts';
import { loadWeek } from '../../lib/week.ts';

export async function getStaticPaths() {
  const { official } = await loadWeek();
  return [...official].map(([company, products]) => ({ params: { company }, props: { products } }));
}

export const GET = ({ props }: APIContext<{ products: Listed[] }>) => Response.json(props.products);
