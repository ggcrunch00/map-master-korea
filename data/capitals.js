// 수도 보고 맞히기 자료 — 나라 코드(data/world.js의 c) → 대표 수도(cap), 함께 받을 이름(alt), 위치(lat·lon), 메모(note)
// 표기 기준: 외교부 '국가·지역 정보'의 수도 표기(2026-12 조사). 다른 표기는 alt에. 좌표는 Natural Earth(주바·기테가는 위키데이터)
// skip: 문제로 내지 않음 — 이스라엘(수도 지위 논란), 적도기니(2026년 수도 이전 진행 중이라 정답이 애매)
window.CAPITALS = {
  GHA: {"cap":"아크라","alt":["Accra"],"lat":5.55,"lon":-0.22},  // 가나
  GAB: {"cap":"리브르빌","alt":["Libreville"],"lat":0.39,"lon":9.46},  // 가봉
  GUY: {"cap":"조지타운","alt":["Georgetown"],"lat":6.8,"lon":-58.17},  // 가이아나
  GMB: {"cap":"반줄","alt":["Banjul"],"lat":13.45,"lon":-16.59},  // 감비아
  GTM: {"cap":"과테말라시티","alt":["과테말라시","Guatemala City"],"lat":14.62,"lon":-90.53},  // 과테말라
  GRC: {"cap":"아테네","alt":["Athens"],"lat":37.98,"lon":23.73},  // 그리스
  GIN: {"cap":"코나크리","alt":["Conakry"],"lat":9.53,"lon":-13.68},  // 기니
  GNB: {"cap":"비사우","alt":["Bissau"],"lat":11.87,"lon":-15.6},  // 기니비사우
  NAM: {"cap":"빈트훅","alt":["빈트후크","Windhoek"],"lat":-22.57,"lon":17.08,"note":"외교부 국가정보 표기는 '빈트훅', 외교부 공공데이터·위키데이터 등은 '빈트후크'"},  // 나미비아
  NGA: {"cap":"아부자","alt":["Abuja"],"lat":9.09,"lon":7.53,"note":"1991년 라고스에서 아부자로 수도 이전(라고스는 옛 수도라 alt에서 뺌)"},  // 나이지리아
  SDS: {"cap":"주바","alt":["Juba"],"lat":4.85,"lon":31.58,"note":"좌표: Natural Earth 후보 없음 → 위키데이터(Q1947) 값"},  // 남수단
  ZAF: {"cap":"프리토리아","alt":["케이프타운","블룸폰테인","Pretoria","Cape Town","Bloemfontein"],"lat":-25.7,"lon":28.23,"note":"행정 수도 프리토리아, 입법 수도 케이프타운, 사법 수도 블룸폰테인"},  // 남아프리카 공화국
  NLD: {"cap":"암스테르담","alt":["헤이그","Amsterdam","The Hague"],"lat":52.35,"lon":4.92,"note":"헌법상 수도 암스테르담, 정부·의회 소재지 헤이그"},  // 네덜란드
  NPL: {"cap":"카트만두","alt":["Kathmandu"],"lat":27.72,"lon":85.31},  // 네팔
  NOR: {"cap":"오슬로","alt":["Oslo"],"lat":59.92,"lon":10.75},  // 노르웨이
  NZL: {"cap":"웰링턴","alt":["Wellington"],"lat":-41.3,"lon":174.78},  // 뉴질랜드
  NER: {"cap":"니아메","alt":["Niamey"],"lat":13.52,"lon":2.12},  // 니제르
  NIC: {"cap":"마나과","alt":["Managua"],"lat":12.15,"lon":-86.27},  // 니카라과
  KOR: {"cap":"서울","alt":["서울특별시","Seoul"],"lat":37.57,"lon":127},  // 대한민국
  DNK: {"cap":"코펜하겐","alt":["Copenhagen","København"],"lat":55.68,"lon":12.56},  // 덴마크
  DOM: {"cap":"산토도밍고","alt":["Santo Domingo"],"lat":18.47,"lon":-69.9},  // 도미니카 공화국
  DEU: {"cap":"베를린","alt":["Berlin"],"lat":52.52,"lon":13.4},  // 독일
  TLS: {"cap":"딜리","alt":["Dili"],"lat":-8.56,"lon":125.58},  // 동티모르
  LAO: {"cap":"비엔티안","alt":["비엔티엔","Vientiane"],"lat":17.97,"lon":102.6},  // 라오스
  LBR: {"cap":"몬로비아","alt":["Monrovia"],"lat":6.32,"lon":-10.8},  // 라이베리아
  LVA: {"cap":"리가","alt":["Riga"],"lat":56.95,"lon":24.1},  // 라트비아
  RUS: {"cap":"모스크바","alt":["Moscow"],"lat":55.75,"lon":37.61},  // 러시아
  LBN: {"cap":"베이루트","alt":["Beirut"],"lat":33.87,"lon":35.51},  // 레바논
  LSO: {"cap":"마세루","alt":["Maseru"],"lat":-29.32,"lon":27.48},  // 레소토
  ROU: {"cap":"부쿠레슈티","alt":["부카레스트","Bucharest"],"lat":44.44,"lon":26.1,"note":"'부카레스트'는 영어식 옛 표기(외교부 공공데이터 구판)"},  // 루마니아
  LUX: {"cap":"룩셈부르크","alt":["Luxembourg"],"lat":49.61,"lon":6.13,"note":"나라 이름과 수도 이름이 같음"},  // 룩셈부르크
  RWA: {"cap":"키갈리","alt":["Kigali"],"lat":-1.95,"lon":30.06},  // 르완다
  LBY: {"cap":"트리폴리","alt":["Tripoli"],"lat":32.89,"lon":13.18},  // 리비아
  LTU: {"cap":"빌뉴스","alt":["Vilnius"],"lat":54.68,"lon":25.32},  // 리투아니아
  MDG: {"cap":"안타나나리보","alt":["Antananarivo"],"lat":-18.91,"lon":47.52},  // 마다가스카르
  MWI: {"cap":"릴롱궤","alt":["Lilongwe"],"lat":-13.98,"lon":33.78},  // 말라위
  MYS: {"cap":"쿠알라룸푸르","alt":["푸트라자야","Kuala Lumpur","Putrajaya"],"lat":3.17,"lon":101.7,"note":"헌법상 수도 쿠알라룸푸르, 행정 중심지(연방 정부 청사) 푸트라자야"},  // 말레이시아
  MLI: {"cap":"바마코","alt":["Bamako"],"lat":12.65,"lon":-8},  // 말리
  MEX: {"cap":"멕시코시티","alt":["멕시코시","Mexico City"],"lat":19.44,"lon":-99.13},  // 멕시코
  MAR: {"cap":"라바트","alt":["Rabat"],"lat":34.02,"lon":-6.84,"note":"Natural Earth의 alt 후보 엘아이운(Laayoune)은 서사하라 지역 도시라 넣지 않음"},  // 모로코
  MUS: {"cap":"포트루이스","alt":["Port Louis"],"lat":-20.17,"lon":57.5},  // 모리셔스
  MRT: {"cap":"누악쇼트","alt":["누아크쇼트","Nouakchott"],"lat":18.09,"lon":-15.97},  // 모리타니
  MOZ: {"cap":"마푸투","alt":["마푸토","Maputo"],"lat":-25.95,"lon":32.59},  // 모잠비크
  MNE: {"cap":"포드고리차","alt":["포드고리짜","Podgorica"],"lat":42.47,"lon":19.27},  // 몬테네그로
  MDA: {"cap":"키시나우","alt":["키시너우","Chisinau","Chișinău"],"lat":47.01,"lon":28.86,"note":"외교부 국가정보 표기는 '키시나우', 외교부 공공데이터·국립국어원 루마니아어 표기법(ă→어)·위키데이터는 '키시너우'"},  // 몰도바
  MNG: {"cap":"울란바타르","alt":["울란바토르","Ulaanbaatar","Ulan Bator"],"lat":47.92,"lon":106.92,"note":"외교부 국가정보 표기는 '울란바타르', 예전 자료·사회과부도에는 '울란바토르'도 많음"},  // 몽골
  USA: {"cap":"워싱턴 D.C.","alt":["워싱턴","워싱턴 DC","Washington, D.C.","Washington"],"lat":38.9,"lon":-77.01},  // 미국
  MMR: {"cap":"네피도","alt":["네이피도","Naypyidaw","Nay Pyi Taw"],"lat":19.77,"lon":96.12,"note":"2005~2006년 양곤에서 네피도로 수도 이전(양곤은 옛 수도라 alt에서 뺌). 외교부 표기는 '네피도(행정수도)'"},  // 미얀마
  VUT: {"cap":"포트빌라","alt":["Port Vila"],"lat":-17.73,"lon":168.32},  // 바누아투
  BHS: {"cap":"나소","alt":["낫소","Nassau"],"lat":25.08,"lon":-77.35},  // 바하마
  BGD: {"cap":"다카","alt":["Dhaka"],"lat":23.73,"lon":90.41,"note":"세네갈 수도 '다카르'와 헷갈리기 쉬움"},  // 방글라데시
  BEN: {"cap":"포르토노보","alt":["코토누","Porto-Novo","Cotonou"],"lat":6.48,"lon":2.62,"note":"공식 수도 포르토노보, 경제 수도(정부 기관 다수 소재) 코토누"},  // 베냉
  VEN: {"cap":"카라카스","alt":["Caracas"],"lat":10.5,"lon":-66.92},  // 베네수엘라
  VNM: {"cap":"하노이","alt":["Hanoi","Ha Noi"],"lat":21.04,"lon":105.85},  // 베트남
  BEL: {"cap":"브뤼셀","alt":["Brussels"],"lat":50.84,"lon":4.33},  // 벨기에
  BLR: {"cap":"민스크","alt":["Minsk"],"lat":53.9,"lon":27.57},  // 벨라루스
  BLZ: {"cap":"벨모판","alt":["Belmopan"],"lat":17.25,"lon":-88.77,"note":"최대 도시 벨리즈시티와 다름"},  // 벨리즈
  BIH: {"cap":"사라예보","alt":["Sarajevo"],"lat":43.85,"lon":18.38},  // 보스니아 헤르체고비나
  BWA: {"cap":"가보로네","alt":["Gaborone"],"lat":-24.65,"lon":25.91},  // 보츠와나
  BOL: {"cap":"라파스","alt":["수크레","La Paz","Sucre"],"lat":-16.5,"lon":-68.15,"note":"행정 수도(정부·의회 소재지) 라파스, 헌법상 수도 수크레. 외교부가 라파스를 먼저 적음"},  // 볼리비아
  BDI: {"cap":"기테가","alt":["부줌부라","Gitega","Bujumbura"],"lat":-3.43,"lon":29.93,"note":"2019년 부줌부라에서 기테가로 정치 수도 이전, 부줌부라는 경제 수도. 좌표: Natural Earth 후보는 부줌부라뿐이라 위키데이터(Q167551) 값"},  // 부룬디
  BFA: {"cap":"와가두구","alt":["Ouagadougou"],"lat":12.37,"lon":-1.53},  // 부르키나파소
  BTN: {"cap":"팀푸","alt":["팀부","Thimphu"],"lat":27.47,"lon":89.64},  // 부탄
  MKD: {"cap":"스코페","alt":["Skopje"],"lat":42,"lon":21.43},  // 북마케도니아
  PRK: {"cap":"평양","alt":["Pyongyang"],"lat":39.02,"lon":125.75,"note":"외교부 국가·지역 정보에 북한 페이지 없음(통일부 소관)"},  // 북한
  BGR: {"cap":"소피아","alt":["Sofia"],"lat":42.69,"lon":23.32},  // 불가리아
  BRA: {"cap":"브라질리아","alt":["Brasília","Brasilia"],"lat":-15.78,"lon":-47.92},  // 브라질
  BRN: {"cap":"반다르스리브가완","alt":["반다르세리베가완","Bandar Seri Begawan"],"lat":4.88,"lon":114.93},  // 브루나이
  WSM: {"cap":"아피아","alt":["Apia"],"lat":-13.84,"lon":-171.74},  // 사모아
  SAU: {"cap":"리야드","alt":["Riyadh"],"lat":24.64,"lon":46.77},  // 사우디아라비아
  STP: {"cap":"상투메","alt":["São Tomé","Sao Tome"],"lat":0.33,"lon":6.73},  // 상투메 프린시페
  SEN: {"cap":"다카르","alt":["Dakar"],"lat":14.72,"lon":-17.48,"note":"방글라데시 수도 '다카'와 헷갈리기 쉬움"},  // 세네갈
  SRB: {"cap":"베오그라드","alt":["Belgrade"],"lat":44.82,"lon":20.47},  // 세르비아
  SOM: {"cap":"모가디슈","alt":["Mogadishu"],"lat":2.07,"lon":45.37},  // 소말리아
  SLB: {"cap":"호니아라","alt":["Honiara"],"lat":-9.44,"lon":159.95},  // 솔로몬 제도
  SDN: {"cap":"카르툼","alt":["하르툼","Khartoum"],"lat":15.59,"lon":32.53,"note":"외교부 국가정보 표기는 '카르툼', 외교부 공공데이터 구판·위키데이터 등은 '하르툼'. 2023년 내전 이후 정부 기능 일부가 포트수단으로 옮겨 갔으나 공식 수도는 카르툼"},  // 수단
  SUR: {"cap":"파라마리보","alt":["Paramaribo"],"lat":5.83,"lon":-55.17},  // 수리남
  LKA: {"cap":"스리자야와르데네푸라코테","alt":["콜롬보","스리자야와르데네푸라","Sri Jayawardenepura Kotte","Colombo"],"lat":6.9,"lon":79.95,"note":"행정 수도(국회 소재지) 스리자야와르데네푸라코테, 상업 수도 콜롬보"},  // 스리랑카
  SWE: {"cap":"스톡홀름","alt":["Stockholm"],"lat":59.35,"lon":18.09},  // 스웨덴
  CHE: {"cap":"베른","alt":["Bern","Berne"],"lat":46.92,"lon":7.47},  // 스위스
  ESP: {"cap":"마드리드","alt":["Madrid"],"lat":40.4,"lon":-3.69},  // 스페인
  SVK: {"cap":"브라티슬라바","alt":["Bratislava"],"lat":48.15,"lon":17.12},  // 슬로바키아
  SVN: {"cap":"류블랴나","alt":["Ljubljana"],"lat":46.05,"lon":14.52},  // 슬로베니아
  SYR: {"cap":"다마스커스","alt":["다마스쿠스","Damascus"],"lat":33.5,"lon":36.3,"note":"외교부 국가정보 표기는 '다마스커스', 외교부 공공데이터·표준국어대사전·교과서 등은 '다마스쿠스'"},  // 시리아
  SLE: {"cap":"프리타운","alt":["Freetown"],"lat":8.47,"lon":-13.24},  // 시에라리온
  ARE: {"cap":"아부다비","alt":["Abu Dhabi"],"lat":24.47,"lon":54.37},  // 아랍에미리트
  ARM: {"cap":"예레반","alt":["Yerevan"],"lat":40.18,"lon":44.51},  // 아르메니아
  ARG: {"cap":"부에노스아이레스","alt":["Buenos Aires"],"lat":-34.6,"lon":-58.4},  // 아르헨티나
  ISL: {"cap":"레이캬비크","alt":["Reykjavik","Reykjavík"],"lat":64.15,"lon":-21.95},  // 아이슬란드
  HTI: {"cap":"포르토프랭스","alt":["Port-au-Prince"],"lat":18.54,"lon":-72.34},  // 아이티
  IRL: {"cap":"더블린","alt":["Dublin"],"lat":53.34,"lon":-6.25},  // 아일랜드
  AZE: {"cap":"바쿠","alt":["Baku"],"lat":40.4,"lon":49.86},  // 아제르바이잔
  AFG: {"cap":"카불","alt":["Kabul"],"lat":34.52,"lon":69.18},  // 아프가니스탄
  ALB: {"cap":"티라나","alt":["Tirana"],"lat":41.33,"lon":19.82},  // 알바니아
  DZA: {"cap":"알제","alt":["Algiers"],"lat":36.77,"lon":3.05},  // 알제리
  AGO: {"cap":"루안다","alt":["Luanda"],"lat":-8.84,"lon":13.23},  // 앙골라
  ERI: {"cap":"아스마라","alt":["Asmara"],"lat":15.33,"lon":38.93},  // 에리트레아
  SWZ: {"cap":"음바바네","alt":["로밤바","Mbabane","Lobamba"],"lat":-26.32,"lon":31.13,"note":"행정 수도 음바바네, 입법·왕실 수도 로밤바"},  // 에스와티니
  EST: {"cap":"탈린","alt":["Tallinn"],"lat":59.43,"lon":24.73},  // 에스토니아
  ECU: {"cap":"키토","alt":["Quito"],"lat":-0.21,"lon":-78.5},  // 에콰도르
  ETH: {"cap":"아디스아바바","alt":["Addis Ababa"],"lat":9.04,"lon":38.7},  // 에티오피아
  SLV: {"cap":"산살바도르","alt":["San Salvador"],"lat":13.71,"lon":-89.2},  // 엘살바도르
  GBR: {"cap":"런던","alt":["London"],"lat":51.5,"lon":-0.12},  // 영국
  YEM: {"cap":"사나","alt":["아덴","사나아","Sanaa","Sana'a","Aden"],"lat":15.36,"lon":44.2,"note":"헌법상 수도 사나는 후티 반군이 장악. 국제적으로 인정받는 정부는 아덴을 임시 수도로 씀"},  // 예멘
  OMN: {"cap":"무스카트","alt":["마스카트","Muscat"],"lat":23.61,"lon":58.59},  // 오만
  AUS: {"cap":"캔버라","alt":["Canberra"],"lat":-35.28,"lon":149.13,"note":"최대 도시 시드니와 다름"},  // 오스트레일리아
  AUT: {"cap":"빈","alt":["비엔나","Vienna","Wien"],"lat":48.2,"lon":16.36},  // 오스트리아
  HND: {"cap":"테구시갈파","alt":["Tegucigalpa"],"lat":14.1,"lon":-87.22},  // 온두라스
  JOR: {"cap":"암만","alt":["Amman"],"lat":31.95,"lon":35.93},  // 요르단
  UGA: {"cap":"캄팔라","alt":["Kampala"],"lat":0.32,"lon":32.58},  // 우간다
  URY: {"cap":"몬테비데오","alt":["Montevideo"],"lat":-34.86,"lon":-56.17},  // 우루과이
  UZB: {"cap":"타슈켄트","alt":["Tashkent"],"lat":41.31,"lon":69.29},  // 우즈베키스탄
  UKR: {"cap":"키이우","alt":["키예프","Kyiv","Kiev"],"lat":50.44,"lon":30.52,"note":"2022년 외교부가 러시아어식 '키예프'에서 우크라이나어식 '키이우'로 표기 변경"},  // 우크라이나
  IRQ: {"cap":"바그다드","alt":["Baghdad"],"lat":33.34,"lon":44.39},  // 이라크
  IRN: {"cap":"테헤란","alt":["Tehran"],"lat":35.67,"lon":51.42},  // 이란
  ISR: {"skip":true,"note":"이스라엘은 예루살렘을 수도로 정했지만 국제사회 다수는 인정하지 않음(대사관 대부분은 텔아비브 일대). 외교부 페이지도 '예루살렘 지위 문제에 대해 논란이 있음'이라고 적음. 교실 퀴즈에서 뺌"},  // 이스라엘
  EGY: {"cap":"카이로","alt":["Cairo"],"lat":30.05,"lon":31.25,"note":"카이로 동쪽에 '신행정수도'를 짓고 정부 부처가 옮겨 가고 있으나 공식 수도는 카이로"},  // 이집트
  ITA: {"cap":"로마","alt":["Rome"],"lat":41.9,"lon":12.48},  // 이탈리아
  IND: {"cap":"뉴델리","alt":["New Delhi"],"lat":28.6,"lon":77.2,"note":"델리(대도시권)와 구분: 수도는 뉴델리"},  // 인도
  IDN: {"cap":"자카르타","alt":["Jakarta"],"lat":-6.17,"lon":106.83,"note":"누산타라(동칼리만탄) 이전 사업 중. 이전을 확정하는 대통령령이 아직 없어 2026-12 기준 공식 수도는 자카르타"},  // 인도네시아
  JPN: {"cap":"도쿄","alt":["동경","Tokyo"],"lat":35.69,"lon":139.75,"note":"Natural Earth의 alt 후보 교토는 옛 수도라 넣지 않음"},  // 일본
  JAM: {"cap":"킹스턴","alt":["Kingston"],"lat":17.98,"lon":-76.77},  // 자메이카
  ZMB: {"cap":"루사카","alt":["Lusaka"],"lat":-15.41,"lon":28.28},  // 잠비아
  GNQ: {"skip":true,"cap":"말라보","note":"2026-01 대통령령으로 수도를 시우다드데라파스로 옮기는 중이라 문제에서 뺌"},  // 적도 기니
  GEO: {"cap":"트빌리시","alt":["Tbilisi"],"lat":41.73,"lon":44.79},  // 조지아
  CHN: {"cap":"베이징","alt":["북경","Beijing","Peking"],"lat":39.93,"lon":116.39},  // 중국
  CAF: {"cap":"방기","alt":["Bangui"],"lat":4.37,"lon":18.56},  // 중앙아프리카 공화국
  DJI: {"cap":"지부티","alt":["Djibouti","Djibouti City"],"lat":11.6,"lon":43.15,"note":"나라 이름과 수도 이름이 같음"},  // 지부티
  ZWE: {"cap":"하라레","alt":["Harare"],"lat":-17.82,"lon":31.04},  // 짐바브웨
  TCD: {"cap":"은자메나","alt":["N'Djamena","Ndjamena"],"lat":12.12,"lon":15.05},  // 차드
  CZE: {"cap":"프라하","alt":["Prague","Praha"],"lat":50.09,"lon":14.46},  // 체코
  CHL: {"cap":"산티아고","alt":["Santiago"],"lat":-33.45,"lon":-70.67,"note":"국회는 발파라이소에 있으나 수도는 산티아고(발파라이소는 수도가 아니라 alt에서 뺌)"},  // 칠레
  CMR: {"cap":"야운데","alt":["Yaoundé","Yaounde"],"lat":3.87,"lon":11.52,"note":"최대 도시 두알라와 다름"},  // 카메룬
  CPV: {"cap":"프라야","alt":["프라이아","Praia"],"lat":14.92,"lon":-23.52,"note":"외교부 국가정보 표기는 '프라야', 외교부 공공데이터·국립국어원 포르투갈어 표기법·위키데이터는 '프라이아'"},  // 카보베르데
  KAZ: {"cap":"아스타나","alt":["누르술탄","Astana","Nur-Sultan"],"lat":51.18,"lon":71.43,"note":"1997년 알마티에서 천도. 2019~2022년 '누르술탄'으로 불리다가 2022년 다시 '아스타나'"},  // 카자흐스탄
  QAT: {"cap":"도하","alt":["Doha"],"lat":25.29,"lon":51.53},  // 카타르
  KHM: {"cap":"프놈펜","alt":["Phnom Penh"],"lat":11.55,"lon":104.92},  // 캄보디아
  CAN: {"cap":"오타와","alt":["Ottawa"],"lat":45.42,"lon":-75.7,"note":"최대 도시 토론토와 다름"},  // 캐나다
  KEN: {"cap":"나이로비","alt":["Nairobi"],"lat":-1.28,"lon":36.81},  // 케냐
  COM: {"cap":"모로니","alt":["Moroni"],"lat":-11.7,"lon":43.24},  // 코모로
  KOS: {"cap":"프리슈티나","alt":["프리스티나","Pristina","Prishtina"],"lat":42.67,"lon":21.17,"note":"코소보의 국가 승인 여부는 나라마다 다르나(대한민국은 2008년 승인) 수도 위치 자체는 논쟁 대상이 아님"},  // 코소보
  CRI: {"cap":"산호세","alt":["San José","San Jose"],"lat":9.94,"lon":-84.09},  // 코스타리카
  CIV: {"cap":"야무수크로","alt":["아비장","Yamoussoukro","Abidjan"],"lat":6.82,"lon":-5.28,"note":"공식 수도 야무수크로, 경제 수도(최대 도시) 아비장"},  // 코트디부아르
  COL: {"cap":"보고타","alt":["Bogotá","Bogota"],"lat":4.6,"lon":-74.08},  // 콜롬비아
  COG: {"cap":"브라자빌","alt":["Brazzaville"],"lat":-4.26,"lon":15.28},  // 콩고 공화국
  COD: {"cap":"킨샤사","alt":["Kinshasa"],"lat":-4.33,"lon":15.31},  // 콩고 민주 공화국
  CUB: {"cap":"아바나","alt":["하바나","Havana","La Habana"],"lat":23.13,"lon":-82.37},  // 쿠바
  KWT: {"cap":"쿠웨이트시","alt":["쿠웨이트시티","Kuwait City"],"lat":29.37,"lon":47.98,"note":"외교부 국가정보 표기는 '쿠웨이트시', 흔히 '쿠웨이트시티'라고도 씀"},  // 쿠웨이트
  HRV: {"cap":"자그레브","alt":["Zagreb"],"lat":45.8,"lon":16},  // 크로아티아
  KGZ: {"cap":"비슈케크","alt":["Bishkek"],"lat":42.88,"lon":74.58},  // 키르기스스탄
  CYP: {"cap":"니코시아","alt":["Nicosia"],"lat":35.17,"lon":33.37,"note":"도시가 남북으로 나뉘어 있으나 키프로스 공화국의 수도는 니코시아"},  // 키프로스
  TWN: {"cap":"타이베이","alt":["타이페이","Taipei"],"lat":25.04,"lon":121.57,"note":"대한민국은 대만을 국가로 승인하지 않아 외교부 페이지에 수도 항목이 없음. 타이베이는 사실상 수도이자 중심 도시"},  // 타이완
  TJK: {"cap":"두샨베","alt":["Dushanbe"],"lat":38.56,"lon":68.77},  // 타지키스탄
  TZA: {"cap":"도도마","alt":["다르에스살람","Dodoma","Dar es Salaam"],"lat":-6.18,"lon":35.75,"note":"공식 수도 도도마(1996년 지정, 정부 이전 진행), 옛 수도이자 최대·경제 도시 다르에스살람"},  // 탄자니아
  THA: {"cap":"방콕","alt":["Bangkok"],"lat":13.75,"lon":100.52},  // 태국
  TGO: {"cap":"로메","alt":["Lomé","Lome"],"lat":6.13,"lon":1.22},  // 토고
  TKM: {"cap":"아시가바트","alt":["아슈하바트","Ashgabat"],"lat":37.95,"lon":58.38,"note":"외교부 국가정보 표기는 '아시가바트', 외교부 공공데이터 구판은 '아슈하바트'(러시아어식)"},  // 투르크메니스탄
  TUN: {"cap":"튀니스","alt":["Tunis"],"lat":36.8,"lon":10.18,"note":"나라 이름 '튀니지'와 한 글자 다름"},  // 튀니지
  TUR: {"cap":"앙카라","alt":["Ankara"],"lat":39.93,"lon":32.86,"note":"최대 도시 이스탄불과 다름"},  // 튀르키예
  TTO: {"cap":"포트오브스페인","alt":["Port of Spain","Port-of-Spain"],"lat":10.65,"lon":-61.52},  // 트리니다드 토바고
  PAN: {"cap":"파나마시티","alt":["파나마시","Panama City"],"lat":8.97,"lon":-79.53},  // 파나마
  PRY: {"cap":"아순시온","alt":["Asunción","Asuncion"],"lat":-25.29,"lon":-57.64},  // 파라과이
  PAK: {"cap":"이슬라마바드","alt":["Islamabad"],"lat":33.7,"lon":73.17},  // 파키스탄
  PNG: {"cap":"포트모르즈비","alt":["Port Moresby"],"lat":-9.46,"lon":147.19},  // 파푸아뉴기니
  PER: {"cap":"리마","alt":["Lima"],"lat":-12.05,"lon":-77.05},  // 페루
  PRT: {"cap":"리스본","alt":["Lisbon","Lisboa"],"lat":38.73,"lon":-9.15},  // 포르투갈
  POL: {"cap":"바르샤바","alt":["Warsaw","Warszawa"],"lat":52.25,"lon":21},  // 폴란드
  FRA: {"cap":"파리","alt":["Paris"],"lat":48.87,"lon":2.33},  // 프랑스
  FJI: {"cap":"수바","alt":["Suva"],"lat":-18.13,"lon":178.44},  // 피지
  FIN: {"cap":"헬싱키","alt":["Helsinki"],"lat":60.18,"lon":24.93},  // 핀란드
  PHL: {"cap":"마닐라","alt":["Manila"],"lat":14.61,"lon":120.98,"note":"Natural Earth의 alt 후보 바기오는 '여름 수도'라는 별칭일 뿐이라 넣지 않음"},  // 필리핀
  HUN: {"cap":"부다페스트","alt":["Budapest"],"lat":47.5,"lon":19.08},  // 헝가리
};
