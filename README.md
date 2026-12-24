# 그 금리 (grate)

AI가 말한 그 금리, 내 조건으로 검산합니다.

> GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작 (개발 중)

출처: GenRank.com · 금융감독원 금융상품 한눈에

## 주소

https://grate-one.vercel.app

## 무엇인가

- 사람들이 AI에게 "예적금 금리 높은 은행 추천해 줘"라고 물으면, AI는 은행 이름과 상품명, 금리를 답합니다.
- 그 금리는 [GenRank.com](https://www.genrank.com)이 매주 AI 6곳에서 받은 답을 가져옵니다. 답에 나온 상품과 금리를 금융감독원 공시와 대조합니다.
- 내 금액, 기간, 우대조건으로 실제 받는 금리와 세후 이자를 영수증으로 보여 줍니다.

## 데이터 흐름

```
scripts/  수집: GenRank API 원본 응답 → raw/ (저장소에 올리지 않음)
          처리: AI 답에서 (상품, 금리) 추출, 금감원 상품과 매칭 → data/
빌드      금감원 API로 공시를 받아 판정 + 페이지 생성 (공시는 저장하지 않음)
브라우저  내 조건으로 다시 계산
```

## 쓰는 GenRank.com API

| 경로 | 용도 |
|---|---|
| `/questions/{slug}/results` | 질문별 AI 답 원문, 답에 나온 이름, 인용 출처 |
| `/categories/{key}/questions` | 카테고리 질문 목록 |
| `/categories/{key}/rankings` | 카테고리 순위 |
| `/entities/search`, `/entities/{id}/overview` | 은행 → GenRank 브랜드 페이지 연결 |
| `/runs` | 주간 측정 완료 확인 |

## 실행 방법

Node 24 이상(짝수 버전)이 필요합니다.

```bash
npm install
npm run dev      # http://localhost:4321
npm test         # 테스트
npm run build    # dist/ 에 정적 파일 생성
npm run collect  # GenRank 최신 주 응답 → raw/genrank/{주}/ (.env의 GENRANK_API_KEY 필요)
npm run extract -- 2026-12-20  # AI 답에서 상품과 금리 뽑기 → data/answers/{주}/ (사람이 확인하고 고침)
npm run match -- 2026-12-20    # 매칭표를 공시와 비교하고, 새 상품의 후보를 보여 줌 (.env의 FINLIFE_API_KEY 필요)
npm run judge -- 2026-12-20    # 판정 미리 보기. 화면에만 보여 주고 저장하지 않음
```

화면은 API 키 없이 실행됩니다. 공시 대조 기능이 들어간 뒤에는, 금감원 키가 없으면 가상 값 견본으로 실행되게 할 예정입니다.

데이터를 직접 수집할 때만 API 키가 필요합니다.

```bash
cp .env.example .env   # 키는 .env에만 넣고 커밋하지 않습니다
```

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
