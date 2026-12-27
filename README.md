# 그 금리 (grate)

AI가 말한 그 금리, 내 조건으로 검산합니다.

> GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작

출처: GenRank.com · 금융감독원 금융상품 한눈에

## 주소

https://grate-one.vercel.app

## 무엇인가

- 사람들이 AI에게 "예적금 금리 높은 은행 추천해 줘"라고 물으면, AI는 은행 이름과 상품명, 금리를 답합니다.
- 그 금리는 [GenRank.com](https://www.genrank.com)이 매주 AI 6곳에서 받은 답을 가져옵니다. 답에 나온 상품과 금리를 금융감독원 공시와 대조합니다.
- AI가 말한 금리와 지금 공시를 영수증 두 장으로 나란히 놓고, 왜 다른지와 내 금액의 세후 이자 차이를 보여 줍니다.
- 첫 거래, 마케팅 동의, 비대면 가입 가운데 해당하는 조건을 누르면 금리가 더 높은 예금을 다시 비교합니다.
- AI가 같은 상품의 금리를 주마다 어떻게 말해 왔는지 보여 줍니다.
- 상품마다 주소가 따로 있습니다. 예: `/deposit/0010002-00320342/` (금감원 회사 번호와 상품 코드). 이번 주 답에 나오지 않은 상품은 지금 공시와 지난 기록을 보여 줍니다. 공시에서 빠진 상품도 지난 기록은 남깁니다.
- 이자 계산과 조건 비교는 예금에만 있습니다. 적금은 금리만 비교합니다.

## 데이터 흐름

```
scripts/  수집: GenRank API 원본 응답 → raw/ (저장소에 올리지 않음)
          처리: AI 답에서 (상품, 금리) 추출, 금감원 상품과 매칭 → data/
빌드      금감원 API로 공시를 받아 판정 + 페이지 생성 (공시는 저장하지 않음)
          main이 바뀔 때, 그리고 매일 아침 한 번 (GitHub Actions → Vercel)
브라우저  내 금액과 조건으로 다시 계산
```

## 쓰는 GenRank.com API

| 경로 | 용도 |
|---|---|
| `/questions/{slug}/results` | 질문별 AI 답 원문과 인용 출처 |
| `/runs` | 주간 측정 완료 확인 |
| `/categories/{key}/rankings` | 은행 순위. 수집만 하고 화면에는 아직 쓰지 않음 |

## 실행 방법

Node 24 이상(짝수 버전)이 필요합니다.

```bash
npm install
cp .env.example .env   # 처음 한 번만. 키는 .env에만 넣고 커밋하지 않습니다
npm run dev      # http://localhost:4321
npm test         # 테스트
npm run build    # dist/ 에 정적 파일 생성
npm run collect  # GenRank 최신 주 응답 → raw/genrank/{주}/ (.env의 GENRANK_API_KEY 필요)
npm run extract -- 2026-12-20  # AI 답에서 상품과 금리 뽑기 → data/answers/{주}/ (사람이 확인하고 고침)
npm run match -- 2026-12-20    # 매칭표를 공시와 비교하고, 새 상품의 후보를 보여 줌 (.env의 FINLIFE_API_KEY 필요)
npm run judge -- 2026-12-20    # 판정 미리 보기. 화면에만 보여 주고 저장하지 않음
```

| 키 | 필요한 때 |
|---|---|
| `FINLIFE_API_KEY` (금융감독원) | `dev`, `build`, `match`, `judge`. 공시를 저장하지 않으므로 화면을 만들 때마다 받아 옵니다 |
| `GENRANK_API_KEY` | `collect` |

테스트는 키 없이 실행됩니다.

## 폴더

| 폴더 | 내용 |
|---|---|
| `scripts/` | 수집, 처리 스크립트 |
| `data/` | GenRank에서 뽑은 데이터와 상품 매칭표 (커밋함) |
| `raw/` | GenRank API 원본 응답 (커밋하지 않음) |
| `docs/` | 결정 기록, 데이터 약속, 협업 규칙 |

## 데이터 출처와 주의

- AI 추천 데이터: [GenRank.com](https://www.genrank.com)
- 금융상품 공시: [금융감독원 금융상품 한눈에](https://finlife.fss.or.kr). 화면의 공시 금리와 우대조건은 금융상품통합비교공시시스템(금융감독원) 금융회사 상품정보를 사용한 결과입니다. 이용약관에 따라 저장소에는 저장하지 않고 빌드할 때 받아 씁니다.
- 금융 조언이 아닙니다. 가입 전 금융회사 화면에서 다시 확인하세요.
