---
name: 지도 마스터 코리아
colors:
  sea: "#D6E6EE"
  land: "#F7F8F3"
  land-hover: "#E4ECD9"
  land-off: "#E9ECE6"
  unit-line: "#B8C2BD"
  group-line: "#3D4A52"
  ink: "#1F2A30"
  muted: "#5D6B72"
  panel: "#FFFFFF"
  panel-line: "#DDE4E7"
  chip: "#EEF3F5"
  accent: "#D4562A"
  accent-ink: "#FFFFFF"
  ok: "#3F9A6B"
  ok-soft: "#9FD0B4"
  mid: "#E7C35A"
  bad: "#D24B4B"
  bad-soft: "#F0B2AD"
typography:
  display:
    fontFamily: Black Han Sans
    fontSize: 1.75rem
  prompt-name:
    fontFamily: Black Han Sans
    fontSize: 2.4rem
  prompt-question:
    fontFamily: Noto Sans KR
    fontSize: 1.12rem
    fontWeight: 700
  body:
    fontFamily: Noto Sans KR
    fontSize: 15px
  label:
    fontFamily: Noto Sans KR
    fontSize: 0.78rem
    fontWeight: 700
rounded:
  md: 10px
  pill: 999px
components:
  button-primary:
    backgroundColor: "#D4562A"
    textColor: "#FFFFFF"
  prompt-card:
    backgroundColor: "#1F2A30"
    textColor: "#FFFFFF"
  panel:
    backgroundColor: "#FFFFFF"
    textColor: "#1F2A30"
---

## Overview

사회과부도처럼 **옅은 바다, 흰 땅, 찾을 곳은 주홍**. 왼쪽(휴대폰은 위)에 흰 진행판, 오른쪽에 큰 지도.
지도가 주인공이고, 진행판은 밝고 단순하게 둔다. 이 디자인은 선생님이 직접 해 보고 고른 기준이다(2026-11-17).

## 이 디자인으로 정한 까닭 (11-17 비교 결과)

한 번 「깔끔한 디자인 시스템」으로 바꿔 봤다가(버전 7) 되돌렸다. 다시 하지 않을 것:
- **어두운 진행판(남색)**: 화면이 무겁고 글씨 대비가 떨어져 가시성이 나빠짐. 진행판은 흰색.
- **시도 경계 점선(일점쇄선)**: 경계를 알아보기 힘듦. 시도 경계는 진한 실선, 시군구 경계는 옅은 실선.
- **경위선과 눈금**: 지도 보는 데 방해. 기본 지도에는 그리지 않는다. 지도 파일(`grat`)에는 남겨 두고, 위도·경도를 배우는 게임을 만들 때 그 게임에서만 켠다.
- **목록 줄·작은 글씨·무채색 위주**: 게임다운 힘이 빠짐. 카드, 굵은 제목 글꼴, 주황 단추를 쓴다.

## Colors

- 바다 `sea`, 땅 `land`, 마우스를 올린 땅 `land-hover`, 고르지 않은 시도 `land-off`.
- 시도 경계 `group-line`(진한 실선 1.4px), 시군구 경계 `unit-line`(옅은 실선 0.6px). 시도 단위 문제에서는 시군구 경계를 숨긴다.
- 강조색 `accent`(주홍): 시작·다음 단추, 고른 단계, 정답 깜빡임.
- 상태색: 한 번에 `ok-soft`, 두세 번 만에 `mid`, 놓침 `bad-soft`, 방금 틀린 곳 `bad`. 지도와 결과 화면이 같은 값.
- 어두운 화면은 같은 토큰을 바꿔서 지원(`prefers-color-scheme`).

## Typography

- 제목·찾을 이름·큰 숫자: Black Han Sans.
- 본문·문제 문장·단추: Noto Sans KR. 긴 문제 문장은 본문 글꼴 굵게.
- 학생이 보는 글은 해요체.

## Layout

- 진행판: 게임 목록(묶음 제목 + 설명 + 카드) → 게임 설정(뒤로 가기, 묶음 이름, 제목, 설명, 고르기, 시작) → 문제(숫자 칸 3개, 진행 막대, 어두운 문제 카드, 피드백, 단추) → 결과.
- 지도: 오른쪽 아래 확대 단추 3개, 왼쪽 아래 범례(문제 중에만), 독도 이름표는 늘 보임.
- 휴대폰: 진행판이 위(최대 64vh, 문제 중 50vh), 지도가 아래.

## Components

- 카드(`card`): 흰 바탕 + 테두리, 오른쪽 위에 지도·문제 수, 준비 중이면 점선 테두리·흐린 글씨.
- 단계(`stage`): 큰 번호 네모 + 이름 + 설명, 고르면 주홍 테두리·번호 주홍 바탕.
- 칩(`chip`): 알약 모양, 고르면 진한 바탕. 둘 중 하나 고르기(지도: 우리나라/세계)는 반반 나눈 칩(`seg`).
- 문제 카드(`prompt`): 어두운 바탕에 흰 글씨, 기회 막대 3개.
- 지도 이름표: 확대와 상관없이 화면 기준 같은 크기, 바다색 테두리로 지도 위에서도 읽힘.

## 앞으로 디자인을 바꿀 때

- 바꾸기 전에 지금 화면과 나란히 놓은 비교 사진을 먼저 보여 주고, 선생님이 고른 뒤에 적용한다.
- 정답 이펙트·효과음은 이 디자인 위에 더한다(한 순간에 하나, 「동작 줄이기」 존중).
