// ───────── 학교 찾기(선생님이 학급을 만들 때) ─────────
// 학교 목록(data/schools.js: 전국 초·중·고 1만 2천여 곳, 공공데이터포털 전국초중등학교위치표준데이터)은
// 무거워서 이 칸을 처음 쓸 때만 불러요. 학생 화면에서는 불리지 않아요.
//   SCHOOL.mount(칸, { value: 고른 학교 | null, none: 처음부터 '학교 없음'으로, onChange(학교 | null, "picked" | "none") })  → 찾기 칸·결과·'직접 쓰기'를 그 안에 그림
//     돌려주는 것의 resolve(): 지금 화면에 '고른 학교'나 '학교 없음'으로 보이면 { ok: true, value }, 찾다가 만 상태면 { ok: false, msg }.
//     양식을 보낼 때는 꼭 resolve() 로 물어보세요(찾기 칸으로 바꿔 놓고 고르지 않은 채 보내면 안 보이는 예전 학교가 쓰이던 일이 있었음).
//   학교 꼴(server/CONTRACT.md): { id, name, sido, sgg } / 직접 쓴 학교는 { name, custom: true }(id 는 서버가 정함)
(() => {
  "use strict";
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SUF = { e: "초등학교", m: "중학교", h: "고등학교" }, LVN = { e: "초등", m: "중등", h: "고등" };
  const SHORT = { 서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종", 경기도: "경기", 강원특별자치도: "강원",
    충청북도: "충북", 충청남도: "충남", 전북특별자치도: "전북", 전남광주통합특별시: "전남광주", 경상북도: "경북", 경상남도: "경남", 제주특별자치도: "제주" };
  const short = (sido) => SHORT[sido] || sido || "";
  const region = (s) => (s && !s.custom ? [short(s.sido), s.sgg].filter(Boolean).join(" ") : "");
  let list = null, loading = null, asof = "";

  // 줄글로 묶인 자료를 풀기(꼴은 tools/schools/build.py)
  function unpack(S) {
    const sgg = S.sgg.map((x) => { const i = x.indexOf("|"); return [+x.slice(0, i), x.slice(i + 1)]; });
    asof = S.asof || "";
    return S.rows.split("\n").map((ln) => {
      const [id, nm, t] = ln.split("\t"), c = t.slice(-1), lv = c.toLowerCase(), [si, gg] = sgg[parseInt(t.slice(0, -1), 36)];
      const name = c === lv ? nm + SUF[lv] : nm, sido = S.sido[si][0];
      // plain: 이름에 '초등학교' 같은 학교급 말이 없는 곳(국제학교·영재학교·분교장 등). 찾은 줄에 학교급을 따로 적어 줘요(이름·지역이 같은 초·중·고를 가리게)
      return { id: "B0000" + String(parseInt(id, 36)).padStart(5, "0"), name, sido, sgg: gg, lv, plain: c !== lv, key: (name + "\n" + sido + S.sido[si][1] + gg).replace(/ /g, "") };
    });
  }
  function load() {
    if (list) return Promise.resolve(list);
    return loading || (loading = new Promise((ok, no) => {
      const done = () => { try { list = unpack(window.SCHOOLS); ok(list); } catch (e) { loading = null; no(e); } };
      if (window.SCHOOLS) return done();
      const s = document.createElement("script"); s.src = "data/schools.js"; s.onload = done;
      s.onerror = () => { loading = null; s.remove(); no(new Error("학교 목록을 불러오지 못했어요. 인터넷을 확인하고 다시 해 봐요.")); };
      document.head.appendChild(s);
    }));
  }
  // 찾기: 띄어 쓴 낱말이 모두 들어 있는 학교(이름·시도·시군구). 이름이 그 말로 시작하는 곳 먼저, 초·중·고 순, near(시도)가 같으면 먼저
  function search(q, near) {
    const ts = String(q || "").trim().split(/\s+/).filter(Boolean);
    if (!list || ts.join("").length < 2) return { rows: [], more: 0 };
    const hit = list.filter((s) => ts.every((t) => s.key.includes(t)));
    const rank = (s) => (ts.some((t) => s.name.startsWith(t)) ? 0 : ts.some((t) => s.name.includes(t)) ? 1 : 2) * 100 + (near && s.sido === near ? 0 : 10) + "emh".indexOf(s.lv);
    hit.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "ko") || a.sido.localeCompare(b.sido, "ko"));
    return { rows: hit.slice(0, 30), more: Math.max(0, hit.length - 30) };
  }

  let uid = 0;
  function mount(el, o) {
    o = o || {};
    // mode: picked(학교를 고름) · none(학교 없이 하기로 함) · find(찾는 중) · custom(직접 쓰는 중). 뒤의 둘은 아직 정하지 않은 상태
    let value = o.value || null, mode = value ? "picked" : o.none ? "none" : "find", rows = [];
    const id = "sch" + ++uid, near = () => (value && value.sido) || o.near || "";
    const set = (v, none) => { value = v || null; mode = value ? "picked" : none ? "none" : "find"; paint(); if (o.onChange) o.onChange(value, mode); };
    function paint(focus) {
      if (mode === "picked" || mode === "none") {
        el.innerHTML = `<div class="sch-picked">${icon("buildings")}<div><b>${mode === "none" ? "학교 없음" : esc(value.name)}</b><small>${mode === "none" ? "학교 안 순위·학교 순위에는 나오지 않아요" : value.custom ? "직접 쓴 학교 · 학교 순위에는 나오지 않아요" : esc(region(value))}</small></div>
          <button class="ghost sm" type="button" data-act="change">바꾸기</button></div>`;
      } else if (mode === "custom") {
        el.innerHTML = `<label class="field"><span class="label">학교 이름 직접 쓰기</span>
            <input class="text-in" id="${id}C" maxlength="30" placeholder="예: ○○초등학교" autocomplete="off"></label>
          <p class="hint">목록에 없는 학교(새로 연 학교, 특수학교·대안학교 등)예요. 직접 쓴 학교는 ‘학교 순위’에 나오지 않고, 우리 학급끼리만 묶여요.</p>
          <div class="row"><button class="ghost sm" type="button" data-act="useCustom">${icon("check")}이 이름으로</button><button class="ghost sm" type="button" data-act="find">목록에서 찾기</button></div>`;
        if (focus) el.querySelector("input").focus();
      } else {
        el.innerHTML = `<label class="field"><span class="label">학교 <small>이름으로 찾아서 골라요</small></span>
            <span class="sch-in">${icon("magnifying-glass")}<input class="text-in" id="${id}Q" placeholder="예: 서경초, 청주 서경" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="${id}L" aria-autocomplete="list"></span></label>
          <ul class="sch-list" id="${id}L" role="listbox" aria-label="찾은 학교" hidden></ul>
          <p class="hint" id="${id}H" aria-live="polite">학교 이름을 두 글자 이상 적어요. 같은 이름이 많으면 지역을 함께 적어요.</p>
          <div class="row"><button class="link-btn" type="button" data-act="custom">목록에 없는 학교예요</button><button class="link-btn" type="button" data-act="none">학교 없이 만들기</button></div>`;
        const inp = el.querySelector("input"), ul = el.querySelector("ul"), hint = el.querySelector(".hint");
        let asking = false; // 목록을 기다리는 중(못 불러왔으면 글자를 칠 때 다시 불러 봄)
        const fetch = () => { if (asking) return; asking = true; load().then(() => { asking = false; show(); }, (e) => { asking = false; hint.textContent = e.message; }); };
        const show = () => {
          const q = inp.value.trim();
          if (!list) { hint.textContent = "학교 목록을 불러오는 중이에요…"; fetch(); return; }
          const r = search(q, near()); rows = r.rows;
          ul.hidden = !rows.length; inp.setAttribute("aria-expanded", String(!!rows.length));
          ul.innerHTML = rows.map((s, i) => `<li role="option"><button type="button" data-i="${i}"><b>${esc(s.name)}</b><small>${esc(region(s))}${s.plain ? " · " + LVN[s.lv] : ""}</small></button></li>`).join("");
          hint.textContent = q.replace(/\s/g, "").length < 2 ? "학교 이름을 두 글자 이상 적어요. 같은 이름이 많으면 지역을 함께 적어요."
            : !rows.length ? "찾는 학교가 없어요. 이름을 줄여 적거나(예: 서경) ‘목록에 없는 학교예요’를 눌러요."
            : r.more ? `${rows.length}곳을 보여 줘요. ${r.more}곳이 더 있으니 지역을 함께 적어 봐요(예: 청주 서경).` : `${rows.length}곳을 찾았어요.`;
        };
        inp.oninput = show;
        inp.onfocus = () => (list ? show() : fetch());
        inp.onkeydown = (e) => {
          if (e.key === "Enter") { e.preventDefault(); if (rows.length) set(pub(rows[0])); } // 학급 만들기 양식이 함께 보내지지 않게
          if (e.key === "ArrowDown" && rows.length) { e.preventDefault(); ul.querySelector("button").focus(); }
        };
        ul.onkeydown = (e) => {
          const b = e.target.closest("button"); if (!b || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
          e.preventDefault(); const li = b.parentElement, to = e.key === "ArrowDown" ? li.nextElementSibling : li.previousElementSibling;
          (to ? to.querySelector("button") : e.key === "ArrowUp" ? inp : b).focus();
        };
        if (focus) inp.focus();
      }
    }
    const pub = (s) => ({ id: s.id, name: s.name, sido: s.sido, sgg: s.sgg });
    el.classList.add("sch");
    el.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.i != null) return set(pub(rows[+b.dataset.i]));
      const act = b.dataset.act;
      if (act === "change" || act === "find") { mode = "find"; paint(true); }
      if (act === "custom") { mode = "custom"; paint(true); }
      if (act === "none") set(null, true);
      if (act === "useCustom") { const name = el.querySelector("input").value.replace(/[\r\n<>]/g, "").trim().slice(0, 30); if (name) set({ name, custom: true }); else el.querySelector("input").focus(); }
    };
    el.onkeydown = (e) => { if (mode === "custom" && e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); el.querySelector('[data-act="useCustom"]').click(); } };
    // 지금 정해진 학교를 물음. 찾다가 만 상태면 안 된다고 알려 줌(직접 쓰던 이름은 그대로 받아들임)
    function resolve() {
      if (mode === "picked") return { ok: true, value };
      if (mode === "none") return { ok: true, value: null };
      const inp = el.querySelector("input"), q = inp ? inp.value.trim() : "";
      if (mode === "custom") {
        const name = q.replace(/[\r\n<>]/g, "").trim().slice(0, 30);
        if (name) { set({ name, custom: true }); return { ok: true, value }; }
        if (inp) inp.focus();
        return { ok: false, msg: "학교 이름을 적어 주세요. 목록에서 고르려면 ‘목록에서 찾기’를 눌러요." };
      }
      if (inp) inp.focus();
      return { ok: false, msg: q ? "찾은 학교 가운데 하나를 눌러서 골라 주세요. 목록에 없으면 ‘목록에 없는 학교예요’를 눌러요." : "학교를 찾아서 골라 주세요. 학교를 정하지 않으려면 ‘학교 없이 만들기’를 눌러요." };
    }
    paint();
    return { get value() { return mode === "picked" ? value : null; }, get mode() { return mode; }, resolve, set: (v) => { value = v || null; mode = value ? "picked" : "find"; paint(); } };
  }

  window.SCHOOL = { load, search, mount, short, region, get asof() { return asof; } };
})();
