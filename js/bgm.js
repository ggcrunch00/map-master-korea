// ───────── 배경음 + 소리 설정 창 ─────────
// 곡 두 개: 첫 화면·설정에서는 산뜻한 곡(hub), 놀이·결과에서는 차분한 곡(play). 화면이 바뀌면 부드럽게 넘어가요.
//  - 브라우저 규칙 때문에 화면을 한 번 누른 뒤부터 나와요. 탭을 가리면 멈추고 돌아오면 이어져요.
//  - 효과음·배경음을 따로 켜고 끌 수 있고(오른쪽 위 스피커 단추), 고른 값은 이 기기에 기억해요(store: sound, bgm, bgmVol).
//  - 처음 값은 js/config.js 의 bgm: { on, vol }. 데이터 절약 모드인 기기에서는 스스로 켜기 전까지 틀지 않아요.
//  - 곡 파일은 assets/bgm/(hub.mp3, play.mp3). 처음 필요할 때만 내려받아요.
(() => {
  "use strict";
  const $ = (q) => document.querySelector(q);
  const CFG = (window.MMK_CONFIG || {}).bgm || {};
  const TRACKS = { hub: "assets/bgm/hub.mp3", play: "assets/bgm/play.mp3" };
  const saver = !!(navigator.connection && navigator.connection.saveData);
  let on = store.get("bgm", CFG.on !== false && !saver), vol = +store.get("bgmVol", CFG.vol || 0.35) || 0.35;
  let unlocked = false; // 첫 누름 뒤에만 소리를 낼 수 있음
  const el = {}, gain = {}, level = {}, fadeT = {};
  // 아이폰·아이패드는 audio.volume 을 바꿀 수 없어요(늘 1) → 웹 오디오의 음량 조절기를 거쳐 틀어요
  const fixedVol = (() => { try { const t = new Audio(); t.volume = 0.5; return t.volume !== 0.5; } catch { return false; } })();

  function track(name) {
    if (el[name]) return el[name];
    const a = new Audio(); a.loop = true; a.preload = "auto"; a.src = TRACKS[name]; el[name] = a; level[name] = 0;
    if (fixedVol && window.SOUND) {
      try { const ctx = SOUND.ctx(), g = ctx.createGain(); g.gain.value = 0; ctx.createMediaElementSource(a).connect(g).connect(ctx.destination); gain[name] = g; } catch {}
    }
    apply(name);
    return a;
  }
  function apply(name) { const v = Math.max(0, Math.min(1, (level[name] || 0) * vol)); if (gain[name]) gain[name].gain.value = v; else if (el[name]) el[name].volume = v; }
  function fade(name, to, ms, then) {
    clearInterval(fadeT[name]);
    const from = level[name] || 0, t0 = performance.now();
    fadeT[name] = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms); level[name] = from + (to - from) * k; apply(name);
      if (k >= 1) { clearInterval(fadeT[name]); if (then) then(); }
    }, 40);
  }
  // 지금 화면에 어울리는 곡
  const want = () => { const s = document.body.dataset.screen; return s === "play" || s === "fill" || s === "result" ? "play" : "hub"; };
  function sync() {
    if (!unlocked) return;
    const w = on && !document.hidden ? want() : null;
    Object.keys(TRACKS).forEach((n) => {
      if (n === w) {
        const a = track(n);
        if (gain[n] && SOUND.ctx().state === "suspended") SOUND.ctx().resume().catch(() => {});
        if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
        if (level[n] < 1) fade(n, 1, 900);
      } else if (el[n] && (!el[n].paused || level[n] > 0)) fade(n, 0, 600, () => el[n].pause());
    });
  }
  // 화면이 바뀌면(누름으로 바뀌는 것은 그 누름 안에서 바로) 곡을 맞춤
  document.addEventListener("click", sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["data-screen"] });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) Object.keys(el).forEach((n) => { clearInterval(fadeT[n]); el[n].pause(); level[n] = 0; apply(n); });
    else sync();
  });
  const unlock = () => { if (unlocked) return; unlocked = true; $("#bgmNote").hidden = true; sync(); };
  // 누름이 끝날 때(pointerup·click)와 글쇠를 누를 때가 브라우저가 소리를 허락하는 순간이에요
  ["pointerup", "keydown", "click"].forEach((t) => document.addEventListener(t, unlock, { capture: true }));

  // ── 소리 설정 창(오른쪽 위 스피커 단추) ──
  const pop = $("#soundPop"), btn = $("#soundBtn");
  function paint() {
    const fx = !!SOUND.on;
    $("#sfxSw").setAttribute("aria-checked", String(fx)); $("#bgmSw").setAttribute("aria-checked", String(!!on));
    $("#soundIcon").setAttribute("href", fx || on ? "#i-speaker-high" : "#i-speaker-slash");
    btn.setAttribute("aria-label", `소리 설정(효과음 ${fx ? "켬" : "끔"}, 배경음 ${on ? "켬" : "끔"})`);
    const near = [...$("#bgmVolOpts").querySelectorAll("button")].reduce((b, x) => (Math.abs(+x.dataset.v - vol) < Math.abs(+b.dataset.v - vol) ? x : b));
    $("#bgmVolOpts").querySelectorAll("button").forEach((b) => { b.setAttribute("aria-checked", String(b === near)); b.disabled = !on; });
  }
  function openPop(open) { pop.hidden = !open; btn.setAttribute("aria-expanded", String(open)); if (open) $("#sfxSw").focus(); }
  btn.onclick = () => openPop(pop.hidden);
  $("#sfxSw").onclick = () => { SOUND.on = !SOUND.on; paint(); if (SOUND.on) SOUND.tap(); };
  $("#bgmSw").onclick = () => { on = !on; store.set("bgm", on); paint(); unlocked = true; $("#bgmNote").hidden = true; sync(); };
  $("#bgmVolOpts").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; vol = +b.dataset.v; store.set("bgmVol", vol); Object.keys(el).forEach(apply); paint(); };
  document.addEventListener("click", (e) => { if (!pop.hidden && !e.target.closest("#soundPop, #soundBtn")) openPop(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { openPop(false); btn.focus(); } });
  paint();

  window.BGM = { get on() { return on; }, get vol() { return vol; }, get playing() { return Object.keys(el).filter((n) => !el[n].paused && level[n] > 0); }, sync };
})();
