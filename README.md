# 지도 마스터 코리아

우리나라 시도·시군구 이름과 지리 사실을 지도에서 찾는 초등 사회 지리 게임입니다.
서버 없이 돌아가는 정적 웹페이지이고, GitHub Pages로 배포합니다.

## 게임 목록
주소 끝에 `#게임이름`을 붙이면 그 게임 설정이 바로 열려요(예: `#quiz`, `#find`, `#fill`).

| 묶음 | 게임 | 지도 | 상태 |
|---|---|---|---|
| 지도 탐험 | 이름 찾기 `#find` | 우리나라(시도 16·시군구 230), 세계(대륙 6·나라 172) | 완성 |
| 지도 탐험 | 빈 지도 채우기 `#fill` | 우리나라, 세계 | 완성 |
| 지도 탐험 | 모양 보고 맞히기, 숨은 고장 찾기, 이웃 따라 여행 | | 준비 중 |
| 교과서 탐구 | 국토 지리 문제 `#quiz` (43문제) | 우리나라 | 완성 |
| 교과서 탐구 | 특산물 고향 찾기, 우리 고장 | | 준비 중 |
| 역사 탐방 | 역사의 현장 | | 준비 중 |

새 게임은 `index.html`의 `GAMES` 목록에 한 줄을 더하면 목록에 나타나요. 디자인 원칙은 `DESIGN.md`.

## 지도집 구조
우리나라와 세계 지도는 같은 꼴(`window.ATLAS.<이름>`)이에요: 묶음(`groups`: 시도·대륙) → 단위(`units`: 시군구·나라), 경계선(`uline`, `sline`). 경위선(`grat`)도 들어 있지만 기본 지도에는 그리지 않아요(나중에 위도·경도 게임에서 씀).
게임은 지도집 이름만 바꿔 끼우면 두 지도에서 똑같이 돌아가요. 세계 지도는 처음 쓸 때 불러와요.

| 지도 | 만들기 | 기준 |
|---|---|---|
| `data/korea.js` | `bash tools/make_map.sh` | 2026년 7월 1일 행정구역(전남광주통합특별시, 인천 제물포구·영종구·서해구·검단구) |
| `data/world.js` | `bash tools/make_world.sh` | Natural Earth 5.2 한국 시각판, 로빈슨 도법·태평양 중심(150°E) |

## 파일
| 파일 | 하는 일 |
|---|---|
| `index.html` | 게임 전체 |
| `data/korea.js`, `data/world.js` | 지도집(자동 생성, 직접 고치지 않음) |
| `data/geo.js` | 국토 지리 문제 은행(형식은 파일 위 설명 참고) |
| `tools/` | 지도집 만들기(`make_map.sh`, `make_world.sh`, `make_graticule.py` 등) |
| `tests/check_questions.js` | 문제 은행 점검 |
| `tests/play_test.js`, `quiz_test.js`, `fill_test.js`, `world_test.js` | 자동 플레이 점검 |
| `DESIGN.md` | 디자인 기준(색·글꼴·배치, 해 보고 버린 것) |

## 출처
- 우리나라 경계: 통계청 SGIS 행정동 경계를 [vuski/admdongkor](https://github.com/vuski/admdongkor)(MIT)가 정리한 ver20260701 자료를 가공
- 세계 경계: [Natural Earth](https://www.naturalearthdata.com/)(퍼블릭 도메인) 한국 시각판 `ne_10m_admin_0_countries_kor`
- 글꼴: Black Han Sans, Noto Sans KR(SIL OFL, Google Fonts)
