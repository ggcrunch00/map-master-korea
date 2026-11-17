---
name: 지도 마스터 코리아
colors:
  panel: "#0E2132"
  panel-2: "#153049"
  panel-3: "#1C3B58"
  panel-line: "#274762"
  panel-ink: "#E8EFF4"
  panel-muted: "#98AEBE"
  sea: "#D9E7EE"
  land: "#FBFBF8"
  land-hover: "#EDF1E4"
  unit-line: "#C2CCCD"
  group-line: "#2F3E48"
  graticule: "#A9C2CF"
  graticule-ink: "#4B6878"
  ink: "#12232E"
  accent: "#FF6A2B"
  accent-ink: "#1D0C03"
  ok: "#2F9C6A"
  ok-soft: "#A9D8BF"
  mid: "#E6B93F"
  bad: "#D8463A"
  bad-soft: "#F2B3AB"
typography:
  title:
    fontFamily: IBM Plex Sans KR
    fontSize: 1.75rem
    fontWeight: 700
  prompt:
    fontFamily: IBM Plex Sans KR
    fontSize: 2.5rem
    fontWeight: 700
  body:
    fontFamily: IBM Plex Sans KR
    fontSize: 0.9375rem
  label:
    fontFamily: IBM Plex Sans KR
    fontSize: 0.75rem
    fontWeight: 600
  data:
    fontFamily: IBM Plex Mono
    fontSize: 1.25rem
  graticule:
    fontFamily: IBM Plex Mono
    fontSize: 10.5px
rounded:
  sm: 6px
  md: 10px
spacing:
  1: 4px
  2: 8px
  3: 12px
  4: 16px
  5: 24px
  6: 32px
components:
  button-primary:
    backgroundColor: "#FF6A2B"
    textColor: "#1D0C03"
  panel-surface:
    backgroundColor: "#0E2132"
    textColor: "#E8EFF4"
  map-land:
    backgroundColor: "#FBFBF8"
    textColor: "#12232E"
---

## Overview

사회 지리 학습 도구다. 화면의 일은 **지도에서 찾고, 쓰고, 맞히는 것**이고, 디자인은 그 일을 방해하지 않는다(Impeccable의 Operate 모드: 표준 화면 틀·조작은 그대로, 개성은 글꼴·색·밀도·대표 장치 하나로만).

- 대상: 초등 5~6학년 중심, 교사가 전자칠판에 띄워 함께 쓰기도 한다.
- 이야기·캐릭터·칭호 같은 세계관 장치는 쓰지 않는다. 동기는 정확한 피드백과 기록으로 준다.
- 사용 장면이 밝은 교실과 전자칠판이라 **밝은 화면이 기본**, 어두운 화면은 같은 토큰으로 지원한다.

## 대표 장치: 지도는 진짜 지도처럼

꾸밈 대신 지도 제작의 관례를 쓴다. 모두 학습 내용(위도·경도로 위치 나타내기, 지도의 요소)과 이어진다.

- **경위선과 도곽 눈금**: 지도마다 경위선을 깔고(우리나라 1°, 세계 30°, 적도는 점선), 눈금 숫자(`37°N`, `127°E`)는 화면 가장자리에 붙어 확대·이동을 따라간다. 글꼴은 IBM Plex Mono.
- **행정 경계 일점쇄선**: 시도 경계는 지형도처럼 일점쇄선(`7 2.5 1.5 2.5`), 시군구 경계는 가는 실선.
- **세계 지도는 태평양 중심**: 로빈슨 도법, 가운데 경도 150°E(우리나라 교과서 세계지도와 같은 방향). 경계는 Natural Earth 한국 시각판(독도는 대한민국 영역).
- 지도 출처·기준일은 왼쪽 아래에 작은 Mono 글씨로(지도의 도곽 정보처럼).

## Colors

- **진행판은 해도실 남색**(`panel`), 지도는 **바다 `sea` + 종이 땅 `land`**. 회색 화면에 강조색 하나만 두는 기본값을 피하려고 진행판 색을 정했다.
- **강조색은 측량 주황(`accent`) 하나**: 시작·다음 같은 주요 단추, 선택 표시, 정답 깜빡임에만 쓴다. 목록의 부가 정보에는 쓰지 않는다.
- **상태색은 지도와 진행판이 같은 값**: 한 번에(`ok-soft`), 두세 번 만에(`mid`), 놓침(`bad-soft`), 방금 틀린 곳(`bad`).
- 브라우저 기본값을 남기지 않는다: 글자 선택색은 `accent`, 입력 커서도 `accent`, 진행판 스크롤바는 `panel-3`.

## Typography

- 한 가족(IBM Plex Sans KR)으로 굵기만 바꿔 위계를 만든다. 숫자·시간·점수·좌표는 IBM Plex Mono(자릿수 고정).
- 크기 단계: 12 / 14 / 16 / 20 / 28 / 40px. 문제로 찾을 이름은 40px 굵게, 긴 문제 문장은 20px.
- 학생이 보는 글은 짧은 해요체, 단추·라벨은 명사형(시작, 다음 문제, 결과 보기).

## Layout

- PC: 왼쪽 진행판(320~380px) + 오른쪽 지도. 휴대폰: 진행판 위(최대 62vh, 문제 중 50vh) + 지도 아래.
- 목록은 카드 대신 **구분선이 있는 줄**로. 선택된 줄은 왼쪽 2px 주황 선 + 한 단계 밝은 바탕.
- 숫자 칸(문제·점수·시간)은 테두리 한 줄로 나눈 표 모양.
- 확대 단추는 지도 오른쪽 아래, 출처·범례는 왼쪽 아래. 그 두 자리에는 경위선 눈금을 그리지 않는다.

## Components

- `button-primary`: 주황 바탕, 진한 글씨, 모서리 6px. 한 화면에 하나.
- 보조 단추(`ghost`): 투명 바탕 + `panel-line` 테두리.
- 고르기: 둘·셋 중 하나는 분할 단추(`seg`), 여러 개는 알약 칩(`chip`), 범위는 번호가 붙은 줄(`stage`).
- 지도 이름표: Sans 600, 바다색 테두리(3px)로 지도 위에서도 읽힘. 크기는 확대와 상관없이 화면 기준 14px.

## Do's and Don'ts

하지 말 것(Impeccable 금지 목록에서 이 게임에 해당하는 것):
- 제목 위의 작은 머리말(eyebrow), 01·02 같은 장식 번호(범위 단계 1·2·3은 실제 순서라 예외)
- 같은 크기 카드를 늘어놓는 구성, 카드 안의 카드
- 그라데이션 글자, 장식용 유리·흐림 효과, 굵은 왼쪽 색 테두리 카드, 그림자 없이 딱 떨어지는 두꺼운 그림자
- 이모지나 유니코드 기호를 아이콘 대신 쓰기(아이콘은 같은 굵기의 SVG 선)
- 기술 느낌을 내려고 Mono 글꼴을 아무 데나 쓰기(숫자·좌표·자료에만)

할 것:
- 글자 대비 4.5:1 이상, 키보드 포커스 표시, 「동작 줄이기」 설정 존중
- 정답 연출을 넣을 때는 한 순간에 하나(예: 맞힌 지역이 퍼지며 채워짐)만, 학교 기기에서 느려지지 않게

## 참고

- Impeccable(Paul Bakaus, Apache 2.0) — 금지 목록, Operate 모드, craft floor
- DESIGN.md 형식(google-labs-code/design.md)
