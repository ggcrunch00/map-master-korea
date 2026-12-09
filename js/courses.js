// 교과서 탐구: 수업 코스 — 학년·단원에 맞춰 '게임 + 미리 고른 설정'을 차례로 묶음
// 2022 개정 사회과 성취기준(3~4학년군 지역, 5~6학년군 국토·세계 지리, 5학년 역사)을 코스를 짜는 기준으로만 씀(화면에 코드는 안 보임)
// 단계 꼴: { g: 게임 id, t: 단계 이름, p: 미리 고를 설정(주소 #게임?키=값 과 같음: atlas, lv, grp, theme, cat, ans, metric, pmode) }
window.COURSES = [
  { id: "c34", grade: "3~4학년", title: "지도와 우리 고장", desc: "우리 시도와 시군구, 읍면동의 위치를 익히고 거리 감각을 길러요.", steps: [
    { g: "find", t: "우리 시도 안 시군구 찾기", p: { atlas: "korea", lv: 2 } },
    { g: "find", t: "우리 시군구 안 읍면동 찾기", p: { atlas: "dong", lv: 2 } },
    { g: "quiz", t: "선생님이 만든 우리 고장 문제", p: { theme: "local" } },
    { g: "route", t: "이웃 시군구 따라 여행", p: { atlas: "korea", lv: 2 } },
    { g: "dist", t: "두 고장 사이 거리 어림하기", p: { atlas: "korea" } },
  ] },
  { id: "c51a", grade: "5학년", title: "국토의 위치와 영역", desc: "우리 국토의 위치와 시도, 바다와 섬을 지도에서 확인해요.", steps: [
    { g: "find", t: "16개 시도 찾기", p: { atlas: "korea", lv: 1 } },
    { g: "fill", t: "빈 지도에 시도 이름 채우기", p: { atlas: "korea", lv: 1 } },
    { g: "quiz", t: "바다·섬·갯벌 문제", p: { theme: "geo", cat: "바다·섬·갯벌" } },
    { g: "latlon", t: "위도·경도로 우리 국토 위치 짚기", p: { atlas: "korea" } },
    { g: "shape", t: "모양 보고 시도 맞히기", p: { atlas: "korea", lv: 1, ans: "pick" } },
  ] },
  { id: "c51b", grade: "5학년", title: "국토의 자연환경", desc: "산과 강, 기후, 지역마다 다른 특산물을 지도에서 찾아요.", steps: [
    { g: "quiz", t: "산·강·호수 문제", p: { theme: "geo", cat: "산·강·호수" } },
    { g: "climate", t: "기후 그래프로 우리나라 도시 찾기", p: { atlas: "korea" } },
    { g: "quiz", t: "가장 ~한 곳 문제", p: { theme: "geo", cat: "가장 ~한 곳" } },
    { g: "quiz", t: "특산물 고향 찾기(고장 이름 가리기)", p: { theme: "product", pmode: "hide" } },
  ] },
  { id: "c51c", grade: "5학년", title: "인구와 도시, 교통", desc: "사람이 많이 사는 곳과 도시, 고장 사이의 거리를 견줘요.", steps: [
    { g: "bigger", t: "인구가 더 많은 시도 고르기", p: { atlas: "korea", metric: "pop" } },
    { g: "quiz", t: "도시·행정 문제", p: { theme: "geo", cat: "도시·행정" } },
    { g: "dist", t: "도시 사이 거리 어림하기", p: { atlas: "korea" } },
    { g: "route", t: "시군구 이어 여행하기", p: { atlas: "korea", lv: 3 } },
    { g: "hot", t: "거리 단서로 숨은 고장 찾기", p: { atlas: "korea", lv: 3 } },
  ] },
  { id: "c52h", grade: "5학년", title: "우리 역사 여행", desc: "선사 시대부터 광복 이후까지 역사의 현장을 시대 차례로 찾아가요.", steps: [
    { g: "quiz", t: "선사 시대", p: { theme: "hist", cat: "선사" } },
    { g: "quiz", t: "삼국·가야", p: { theme: "hist", cat: "삼국·가야" } },
    { g: "quiz", t: "남북국", p: { theme: "hist", cat: "남북국" } },
    { g: "quiz", t: "고려", p: { theme: "hist", cat: "고려" } },
    { g: "quiz", t: "조선", p: { theme: "hist", cat: "조선" } },
    { g: "quiz", t: "개항·일제 강점기", p: { theme: "hist", cat: "개항·일제 강점기" } },
    { g: "quiz", t: "광복 이후", p: { theme: "hist", cat: "광복 이후" } },
  ] },
  { id: "c62a", grade: "6학년", title: "세계 여러 나라", desc: "대륙과 나라의 위치, 국기와 수도를 익혀요.", steps: [
    { g: "find", t: "6대륙 찾기", p: { atlas: "world", lv: 1 } },
    { g: "fill", t: "빈 지도에 대륙 이름 채우기", p: { atlas: "world", lv: 1 } },
    { g: "find", t: "세계 나라 찾기", p: { atlas: "world", lv: 3 } },
    { g: "flag", t: "국기 보고 나라 맞히기", p: { atlas: "world", lv: 3, ans: "pick" } },
    { g: "capital", t: "수도 보고 나라 맞히기", p: { atlas: "world", lv: 3, ans: "pick" } },
    { g: "latlon", t: "위도·경도로 세계 위치 짚기", p: { atlas: "world" } },
  ] },
  { id: "c62b", grade: "6학년", title: "세계의 자연과 생활", desc: "세계 여러 곳의 기후와 땅의 크기, 거리를 견줘요.", steps: [
    { g: "climate", t: "기후 그래프로 세계 도시 찾기", p: { atlas: "world" } },
    { g: "bigger", t: "더 넓은 나라 고르기", p: { atlas: "world", metric: "area" } },
    { g: "dist", t: "나라 사이 거리 어림하기", p: { atlas: "world" } },
    { g: "shape", t: "모양 보고 나라 맞히기", p: { atlas: "world", lv: 3, ans: "pick" } },
  ] },
  { id: "c62c", grade: "6학년", title: "이웃 나라와 아시아", desc: "우리나라와 가까운 나라들의 위치와 이웃 관계를 살펴요.", steps: [
    { g: "find", t: "아시아 나라 찾기", p: { atlas: "world", lv: 2, grp: "as" } },
    { g: "nbr", t: "이웃 나라 모두 찾기(아시아)", p: { atlas: "world", lv: 2, grp: "as" } },
    { g: "route", t: "아시아 나라 이어 여행하기", p: { atlas: "world", lv: 2, grp: "as" } },
    { g: "capital", t: "아시아 나라 수도", p: { atlas: "world", lv: 2, grp: "as", ans: "pick" } },
  ] },
];
