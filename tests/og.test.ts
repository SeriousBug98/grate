import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import matches from '../data/matches.json';
import { imagePath, ogImages } from '../src/lib/og.ts';

// 회사와 상품은 모두 가상 값이다
const match = (bank: string, product: string, code: string | null) => ({ bank, product, type: '예금', fin_co_no: code && '가1', fin_prdt_cd: code });

it('공시와 이어진 상품마다 하나씩, 페이지 주소와 짝이 맞는 그림을 만든다', () => {
  expect(imagePath('/deposit/a-1/')).toBe('/og/deposit/a-1.png');
  const images = ogImages([match('가나은행', '하늘예금', 'A-1'), match('가나은행', '하늘 예금', 'A-1'), match('가나은행', '바다예금', null)]);
  expect(images).toEqual([{ path: '/og/deposit/1-a-1.png', name: '가나은행 하늘예금' }]);
});

it('매칭표의 모든 상품에 그림이 있다. 없으면 npm run og', () => {
  expect(ogImages(matches).filter(({ path }) => !existsSync(`public${path}`))).toEqual([]);
});
