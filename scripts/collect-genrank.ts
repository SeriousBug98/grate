// GenRank 수집 실행: npm run collect
// 최신 완료 주의 응답을 raw/genrank/{주}/에 저장한다. 이미 받은 파일은 다시 요청하지 않는다.
import { collect } from './genrank.ts';

process.loadEnvFile('.env');
const apiKey = process.env.GENRANK_API_KEY;
if (!apiKey) throw new Error('.env에 GENRANK_API_KEY가 없습니다');

const { week, fetched } = await collect({
  fetch,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  apiKey,
  rawDir: 'raw',
});
console.log(`GenRank ${week}: 새로 받은 파일 ${fetched}개 → raw/genrank/${week}/`);
