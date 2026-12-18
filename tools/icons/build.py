#!/usr/bin/env python3
"""아이콘 묶음(js/icons.js) 만들기.
Phosphor Icons(MIT, https://phosphoricons.com) 채움(fill) 모양 가운데 쓰는 것만 골라 SVG 심벌로 묶어요.
쓰기: cd tools && npm i && python3 icons/build.py
화면에서는 icon("star") → <svg class="ic"><use href="#i-star"/></svg>
"""
import re, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "tools/node_modules/@phosphor-icons/core/assets/fill"
NAMES = """
magnifying-glass chat-circle-text crosshair mountains circles-three-plus pencil-simple-line polygon paint-bucket flag-banner flag bank
timer thermometer-hot path cloud-sun scales ruler sort-ascending compass globe-hemisphere-east circle-half tree-structure
hourglass-medium detective calendar-dots puzzle-piece calendar-star
star arrow-left speaker-high speaker-slash text-aa play check x clock trophy flame lightbulb info caret-right caret-down books scroll
map-trifold chalkboard-teacher house arrow-clockwise medal target sliders-horizontal users user plus minus corners-out lock-simple link copy
check-circle x-circle lightning map-pin student push-pin crown globe-simple question shuffle palette cloud-lightning camera
text-t intersect ranking list-magnifying-glass brain tag
sign-in sign-out user-circle seal-check footprints calendar-check binoculars identification-card key printer arrow-fat-up sparkle lock-key flag-checkered treasure-chest globe-stand handshake stack
music-notes buildings graduation-cap users-three caret-up trend-up chart-bar pencil-simple trash user-plus envelope-simple shield-check warning flask megaphone-simple paper-plane-tilt
""".split()
syms = []
for n in NAMES:
    s = (SRC / f"{n}-fill.svg").read_text()
    inner = re.search(r"<svg[^>]*>(.*)</svg>", s, re.S).group(1)
    syms.append(f'<symbol id="i-{n}" viewBox="0 0 256 256">{inner}</symbol>')
sprite = '<svg id="icon-sprite" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' + "".join(syms) + "</svg>"
js = ("// 자동으로 만든 파일이에요(tools/icons/build.py). 직접 고치지 않아요. 아이콘: Phosphor Icons(MIT)\n"
      f"document.body.insertAdjacentHTML('afterbegin', {json.dumps(sprite)});\n"
      "window.icon = (n, cls = '') => `<svg class=\"ic ${cls}\" aria-hidden=\"true\" focusable=\"false\"><use href=\"#i-${n}\"/></svg>`;\n")
(ROOT / "js/icons.js").write_text(js)
print(len(NAMES), "icons,", len(js), "bytes")
