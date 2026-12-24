#!/usr/bin/env python3
"""배포본 만들기: 올릴 파일만 dist/ 에 모으고, 설정(js/config.js)을 배포 값으로 다시 쓰고, 보안 머리말을 붙여요.

  python3 tools/make_deploy.py                                   # 서버 없이(시험용 서버 흉내) 올릴 때
  python3 tools/make_deploy.py --backend supabase \\
      --supabase-url https://<프로젝트>.supabase.co --supabase-key sb_publishable_… \\
      --privacy-file 내가_채운_처리방침.html                                          # 실제 서버에 이을 때

하는 일
  1. index.html·guide.html(이용 안내)·css·js·data·assets·flags·img 만 dist/ 로 복사(시험·도구·서버 규칙·문서는 올리지 않음)
  2. dist/js/config.js 를 배포 값으로 다시 씀. 공개용 키가 아니면(관리 키·service_role) 멈춤
     개인정보 처리방침 글(--privacy-file: 채운 글을 dist/privacy.html 로, --privacy-url: 이미 올려 둔 글의 주소)을 로그인 창에 이음
  3. dist/index.html 을 온전한 문서(<!doctype html><html lang="ko">)로 만들고 보안 머리말(CSP)을 <meta> 로 넣음
  4. dist/_headers 를 만듦 — Cloudflare Pages·Netlify 가 읽는 응답 머리말(CSP·HSTS·틀에 넣기 금지 등)
  5. 올리기 전 점검(node tests/csp_test.js)과 올린 파일 목록·크기 알림

GitHub Pages 는 응답 머리말을 못 정해서 4번이 듣지 않아요(3번의 <meta> 와 틀 막기 스크립트만 들음). 자세한 것은 server/DEPLOY.md.
"""
import argparse, base64, hashlib, json, os, re, shutil, subprocess, sys
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COPY_DIRS = ["css", "js", "data", "assets", "flags", "img"]
SKIP_EXT = {".map", ".py", ".sh", ".sql", ".psd", ".orig", ".bak"}


def die(msg):
    print("멈췄어요: " + msg, file=sys.stderr)
    sys.exit(1)


def check_key(key):
    """공개해도 되는 키인지 살핌. 관리 키는 브라우저에 들어가면 서버 전체가 열려요."""
    if not key:
        die("--supabase-key 가 비었어요. Supabase 대시보드 Settings > API Keys 의 Publishable key 를 넣어요.")
    if re.search(r"\s", key):
        die("키에 빈칸·줄바꿈이 섞였어요. 다시 복사해 주세요.")
    if key.startswith("sb_secret_"):
        die("이것은 관리 키(sb_secret_…)예요. 절대 올리면 안 돼요. Publishable key(sb_publishable_…)를 넣어요.\n"
            "      이 키를 어딘가에 붙여 넣었다면 대시보드에서 바로 없애고 새로 만드세요.")
    if key.startswith("sb_publishable_"):
        return "publishable"
    parts = key.split(".")
    if len(parts) == 3:  # 예전 꼴(JWT): 안에 적힌 역할을 봄
        try:
            pad = parts[1] + "=" * (-len(parts[1]) % 4)
            role = json.loads(base64.urlsafe_b64decode(pad)).get("role")
        except Exception:
            die("키를 읽지 못했어요. Publishable key(sb_publishable_…)를 넣어요.")
        if role == "anon":
            return "anon(예전 꼴)"
        die(f"이 키의 역할은 '{role}' 이에요. 공개용(anon·publishable)만 올릴 수 있어요."
            + (" service_role 키는 서버 전체를 여는 관리 키라 절대 올리면 안 돼요. 이미 어딘가에 붙여 넣었다면 바로 새로 만드세요." if role == "service_role" else ""))
    die("모르는 꼴의 키예요. Supabase 대시보드 Settings > API Keys 의 Publishable key(sb_publishable_…)를 넣어요.")


def check_url(url, allow_local):
    u = urlparse(url or "")
    if not u.scheme or not u.hostname:
        die("--supabase-url 이 주소 꼴이 아니에요. 예: https://abcdefgh.supabase.co")
    if u.path not in ("", "/") or u.query or u.fragment or u.username:
        die("--supabase-url 은 프로젝트 주소만 넣어요(뒤에 /rest/v1 같은 것을 붙이지 않아요).")
    local = u.hostname in ("127.0.0.1", "localhost")
    if u.scheme != "https" and not (allow_local and local and u.scheme == "http"):
        die("--supabase-url 은 https:// 로 시작해야 해요(비밀번호가 암호화되지 않은 채 오가면 안 돼요).")
    return f"{u.scheme}://{u.hostname}" + (f":{u.port}" if u.port else "")


def read_defaults():
    s = open(os.path.join(ROOT, "js", "config.js"), encoding="utf8").read()
    def pick(pat, cast, fallback):
        m = re.search(pat, s)
        return cast(m.group(1)) if m else fallback
    return {
        "testUntil": pick(r'testUntil:\s*"([0-9-]*)"', str, ""),
        "bgmOn": pick(r"bgm:\s*\{\s*on:\s*(true|false)", lambda v: v == "true", True),
        "bgmVol": pick(r"bgm:\s*\{[^}]*vol:\s*([0-9.]+)", float, 0.35),
        "idle": pick(r"idleLogoutMin:\s*([0-9]+)", int, 20),
        "teacherIdle": pick(r"teacherIdleMin:\s*([0-9]+)", int, 30),
        "privacy": pick(r'privacyUrl:\s*"([^"]*)"', str, ""),
    }


def check_privacy_url(url):
    """이미 올려 둔 처리방침 글의 주소. https 만."""
    u = urlparse(url or "")
    if u.scheme != "https" or not u.hostname or u.username or re.search(r"[\s\"'<>\\]", url):
        die("--privacy-url 은 https:// 로 시작하는 주소여야 해요. 예: https://우리학교.es.kr/privacy")
    return url


PRIVACY_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'"


def read_privacy_file(path):
    """채운 처리방침 글(server/privacy_template.html 을 베껴 채운 것)을 읽어 배포본에 넣을 꼴로 돌려줌."""
    if not os.path.isfile(path):
        die(f"--privacy-file: {path} 파일이 없어요.")
    if os.path.getsize(path) > 512 * 1024:
        die("--privacy-file: 글이 너무 커요(512 KB 까지). 그림을 빼 주세요.")
    try:
        s = open(path, encoding="utf8").read()
    except UnicodeDecodeError:
        die("--privacy-file: UTF-8 로 저장한 글이어야 해요.")
    left = sorted(set(re.findall(r"\{\{[^{}]*\}\}", s)))
    if left:
        die("처리방침 글에 아직 채우지 않은 자리가 있어요: " + ", ".join(left[:6]) + (f" 등 {len(left)}곳" if len(left) > 6 else "")
            + "\n      {{ }} 로 싸인 자리를 모두 우리 학교 사정에 맞게 바꾸거나 지운 뒤 다시 돌려요(server/PRIVACY.md).")
    if re.search(r"<\s*script|<\s*iframe|<\s*object|<\s*embed|<\s*form|\son\w+\s*=|javascript:", s, re.I):
        die("처리방침 글에는 스크립트·틀(iframe)·입력 양식을 넣을 수 없어요(글과 표만).")
    if re.search(r"<\s*(?:img|link|video|audio|source|track)\b[^>]*\b(?:src|href)\s*=\s*[\"']?\s*(?:[a-z][a-z0-9+.-]*:)?//", s, re.I) or re.search(r"@import|url\(\s*[\"']?\s*(?:[a-z][a-z0-9+.-]*:)?//", s, re.I):
        die("처리방침 글이 다른 사이트의 그림·글꼴·모양 파일을 불러와요. 빼 주세요(읽는 사람의 접속 기록이 그 사이트에 남아요).")
    head = '<meta charset="utf-8">'
    if not re.match(r"\s*<!doctype html>", s, re.I) or head not in s:
        die('처리방침 글은 <!doctype html> 로 시작하고 <meta charset="utf-8"> 이 있어야 해요(server/privacy_template.html 을 베껴 쓰면 돼요).')
    return s.replace(head, head + f'\n<meta http-equiv="Content-Security-Policy" content="{PRIVACY_CSP}">\n<meta name="referrer" content="no-referrer">', 1)


def csp(origin, frame_ok, for_meta):
    connect = "'self'" + (f" {origin}" if origin else "")
    rules = [
        "default-src 'none'",
        "script-src 'self'",                                  # 우리 파일만. 문서 안에 적은 스크립트·eval 은 막힘
        "style-src 'self' 'unsafe-inline'",  # 지도 무늬·막대 너비처럼 문서 안에 적는 모양이 있어 인라인 허용(스크립트는 아님)
        "font-src 'self'",                                    # 글꼴은 앱과 함께 실음(assets/fonts). 바깥 글꼴 서버에 접속하지 않아요
        "img-src 'self' data:",
        "media-src 'self'",
        f"connect-src {connect}",                             # 자료를 주고받는 곳: 우리 서버 하나뿐
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
        "worker-src 'none'",
        "manifest-src 'self'",
    ]
    if not for_meta and not frame_ok:
        rules.append("frame-ancestors 'none'")               # 남의 페이지 틀 안에 넣지 못하게(<meta> 로는 못 정해서 머리말에만)
    if not origin.startswith("http://"):
        rules.append("upgrade-insecure-requests")
    return "; ".join(rules)


PERMISSIONS = ("accelerometer=(), ambient-light-sensor=(), autoplay=(self), bluetooth=(), browsing-topics=(), camera=(), "
               "display-capture=(), geolocation=(), gyroscope=(), hid=(), magnetometer=(), microphone=(), midi=(), payment=(), "
               "serial=(), usb=(), xr-spatial-tracking=()")


def headers_file(policy, frame_ok):
    common = [
        f"Content-Security-Policy: {policy}",
        "X-Content-Type-Options: nosniff",
        "Referrer-Policy: no-referrer",
        f"Permissions-Policy: {PERMISSIONS}",
        "Cross-Origin-Opener-Policy: same-origin",
        "Cross-Origin-Resource-Policy: same-origin",
        "Strict-Transport-Security: max-age=31536000",
    ]
    if not frame_ok:
        common.append("X-Frame-Options: DENY")
    out = ["# tools/make_deploy.py 가 만든 파일이에요. 직접 고치지 말고 도구를 다시 돌려요.",
           "# Cloudflare Pages·Netlify 가 읽어요. GitHub Pages 는 이 파일을 쓰지 않아요.",
           "/*"] + ["  " + h for h in common] + [""]
    # 고친 것이 바로 보이게: 글 파일은 늘 새것인지 묻고(바뀌지 않았으면 다시 받지 않음), 그림·소리는 한 주 동안 둠
    for path in ["/", "/index.html", "/privacy.html", "/guide.html", "/js/*", "/css/*", "/data/*"]:
        out += [path, "  Cache-Control: no-cache", ""]
    for path in ["/assets/*", "/img/*", "/flags/*"]:
        out += [path, "  Cache-Control: public, max-age=604800", ""]
    text = "\n".join(out)
    longest = max(len(l) for l in out)
    if longest > 2000:
        die(f"_headers 의 한 줄이 {longest}자라 Cloudflare Pages 한도(2,000자)를 넘어요.")
    return text


def main():
    ap = argparse.ArgumentParser(description="지도 마스터 코리아 배포본 만들기")
    ap.add_argument("--out", default=os.path.join(ROOT, "dist"), help="배포본을 둘 폴더(기본 dist/). 있던 것은 지우고 새로 만들어요")
    ap.add_argument("--backend", choices=["mock", "supabase"], default="mock", help="mock = 서버 없이(이 브라우저 안에만 저장), supabase = 실제 서버")
    ap.add_argument("--supabase-url", default=os.environ.get("MMK_SUPABASE_URL", ""))
    ap.add_argument("--supabase-key", default=os.environ.get("MMK_SUPABASE_KEY", ""), help="공개용 키(Publishable key)만")
    ap.add_argument("--bgm", choices=["on", "off"], help="배경음을 처음에 켜 둘지(안 주면 js/config.js 값)")
    ap.add_argument("--idle-min", type=int, help="이 시간(분) 동안 안 쓰면 저절로 나가기(안 주면 js/config.js 값, 0 이면 끔)")
    ap.add_argument("--teacher-idle-min", type=int, help="선생님이 학급 관리를 이 시간(분) 동안 안 쓰면 저절로 나가기(안 주면 js/config.js 값, 0 이면 끔 — 권하지 않아요)")
    ap.add_argument("--privacy-file", default="", help="채운 개인정보 처리방침 글(.html). 배포본의 privacy.html 로 들어가고 로그인 창에 이어져요")
    ap.add_argument("--privacy-url", default=os.environ.get("MMK_PRIVACY_URL", ""), help="이미 올려 둔 처리방침 글의 주소(https://…). --privacy-file 과 함께 쓰지 않아요")
    ap.add_argument("--allow-frame", action="store_true", help="다른 페이지의 틀(iframe) 안에 넣을 수 있게 함(기본은 막음)")
    ap.add_argument("--allow-local", action="store_true", help="시험용: http://127.0.0.1 서버 주소를 받아 줌")
    ap.add_argument("--skip-check", action="store_true", help="올리기 전 점검(node tests/csp_test.js)을 건너뜀")
    a = ap.parse_args()

    out = os.path.abspath(a.out)
    if out == ROOT or ROOT.startswith(out + os.sep) or os.path.commonpath([out, ROOT]) == out:
        die("--out 이 저장소 폴더이거나 그 위 폴더예요. 다른 폴더를 골라요.")
    if os.path.exists(out) and os.listdir(out) and not os.path.exists(os.path.join(out, ".mmk-deploy")):
        die(f"{out} 에 이 도구가 만들지 않은 파일이 있어요. 지우지 않고 멈춰요. 빈 폴더나 새 이름을 골라요.")

    origin, kind = "", ""
    if a.backend == "supabase":
        origin = check_url(a.supabase_url, a.allow_local)
        kind = check_key(a.supabase_key)
    elif a.supabase_url or a.supabase_key:
        die("서버 주소·키를 줬는데 --backend supabase 가 없어요.")
    if a.privacy_file and a.privacy_url:
        die("--privacy-file 과 --privacy-url 은 하나만 골라요.")
    # 처리방침: 배포본 폴더를 만들기 전에 모두 살펴요(멈출 때 반쯤 만든 폴더가 남지 않게)
    dflt = read_defaults()
    privacy_html = read_privacy_file(a.privacy_file) if a.privacy_file else ""
    privacy = "privacy.html" if privacy_html else check_privacy_url(a.privacy_url) if a.privacy_url else dflt["privacy"]
    if privacy and not privacy_html and not privacy.startswith("https://"):
        die(f"js/config.js 의 privacyUrl({privacy})은 https:// 주소가 아니에요. 사이트 안의 글은 --privacy-file 로 넣어요.")

    if not a.skip_check:
        try:
            r = subprocess.run(["node", os.path.join(ROOT, "tests", "csp_test.js")], capture_output=True, text=True)
            if r.returncode != 0:
                die("올리기 전 점검에서 걸렸어요(보안 머리말과 어긋나는 코드):\n" + r.stdout[-1500:])
        except FileNotFoundError:
            print("알림: node 가 없어 올리기 전 점검(tests/csp_test.js)은 건너뛰었어요.")

    # 1. 복사
    if os.path.exists(out):
        shutil.rmtree(out)
    os.makedirs(out)
    open(os.path.join(out, ".mmk-deploy"), "w").write("tools/make_deploy.py 가 만든 폴더(다시 만들 때 지워져요)\n")
    open(os.path.join(out, ".nojekyll"), "w").write("")
    n, size = 0, 0
    for d in COPY_DIRS:
        for base, dirs, files in os.walk(os.path.join(ROOT, d)):
            dirs[:] = [x for x in dirs if not x.startswith(".") and x != "node_modules"]
            for f in files:
                if f.startswith(".") or os.path.splitext(f)[1].lower() in SKIP_EXT:
                    continue
                src = os.path.join(base, f)
                dst = os.path.join(out, os.path.relpath(src, ROOT))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copyfile(src, dst)
                n += 1
                size += os.path.getsize(src)

    # 2. 설정
    bgm_on = dflt["bgmOn"] if a.bgm is None else a.bgm == "on"
    idle = dflt["idle"] if a.idle_min is None else max(0, a.idle_min)
    t_idle = min(720, dflt["teacherIdle"] if a.teacher_idle_min is None else max(0, a.teacher_idle_min))
    if privacy_html:
        open(os.path.join(out, "privacy.html"), "w", encoding="utf8").write(privacy_html)
    # 이용 안내(guide.html): 글과 표만 있는 문서라 처리방침과 같은 좁은 보안 머리말을 붙여요
    g = open(os.path.join(ROOT, "guide.html"), encoding="utf8").read()
    g_head = '<meta charset="utf-8">'
    if g_head not in g or "<script" in g.lower():
        die("guide.html 은 <meta charset=\"utf-8\"> 가 있고 스크립트가 없어야 해요.")
    g = g.replace(g_head, g_head + f'\n<meta http-equiv="Content-Security-Policy" content="{PRIVACY_CSP}">\n<meta name="referrer" content="no-referrer">', 1)
    open(os.path.join(out, "guide.html"), "w", encoding="utf8").write(g)
    cfg = {
        "backend": a.backend,
        "supabase": {"url": origin, "anonKey": a.supabase_key if a.backend == "supabase" else ""},
        "testUntil": dflt["testUntil"],
        "bgm": {"on": bgm_on, "vol": dflt["bgmVol"]},
        "idleLogoutMin": idle,
        "teacherIdleMin": t_idle,
        "privacyUrl": privacy,
    }
    with open(os.path.join(out, "js", "config.js"), "w", encoding="utf8") as f:
        f.write("// tools/make_deploy.py 가 만든 배포 설정이에요. 고치려면 저장소의 js/config.js 나 도구의 옵션을 바꾸고 다시 만들어요.\n"
                "// 여기 들어가는 키는 공개해도 되는 '공개용 키'뿐이에요. 관리 키(sb_secret_…·service_role)는 절대 넣지 않아요.\n"
                "window.MMK_CONFIG = " + json.dumps(cfg, ensure_ascii=False, indent=2) + ";\n")

    # 3. index.html: 온전한 문서 + <meta> 보안 머리말(첫 스크립트보다 앞에 있어야 들음)
    html = open(os.path.join(ROOT, "index.html"), encoding="utf8").read()
    head = '<meta charset="utf-8">'
    if not html.lstrip().startswith(head):
        die("index.html 이 <meta charset=\"utf-8\"> 로 시작하지 않아요. 도구를 index.html 에 맞게 고쳐야 해요.")
    meta = (head + "\n"
            + f'<meta http-equiv="Content-Security-Policy" content="{csp(origin, a.allow_frame, True)}">\n'
            + '<meta name="referrer" content="no-referrer">'
            + ('' if a.allow_frame else '\n<script src="js/noframe.js"></script>'))
    if a.allow_frame:
        os.remove(os.path.join(out, "js", "noframe.js"))
    html = '<!doctype html>\n<html lang="ko">\n' + html.lstrip().replace(head, meta, 1)
    if html.find("<script") < html.find("Content-Security-Policy"):
        die("보안 머리말보다 앞에 스크립트가 있어요.")
    open(os.path.join(out, "index.html"), "w", encoding="utf8").write(html)

    # 4. 응답 머리말
    policy = csp(origin, a.allow_frame, False)
    open(os.path.join(out, "_headers"), "w", encoding="utf8").write(headers_file(policy, a.allow_frame))

    # 5. 알림
    try:
        rev = subprocess.run(["git", "-C", ROOT, "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
        dirty = bool(subprocess.run(["git", "-C", ROOT, "status", "--porcelain"], capture_output=True, text=True).stdout.strip())
    except Exception:
        rev, dirty = "", False
    open(os.path.join(out, "version.txt"), "w", encoding="utf8").write(f"{rev}{' +고친 것 있음' if dirty else ''}\n")
    print(f"배포본: {out}")
    print(f"  파일 {n}개 · {size / 1048576:.1f} MB · 저장소 {rev or '?'}{' (커밋 안 한 고친 것이 들어갔어요)' if dirty else ''}")
    print(f"  서버: {'실제 서버 ' + origin + ' · 키 ' + kind if a.backend == 'supabase' else '없음(시험용 서버 흉내 — 기록이 이 브라우저 안에만 남아요)'}")
    print(f"  배경음 처음 {'켜짐' if bgm_on else '꺼짐'} · 저절로 나가기 학생 {idle}분·선생님 {t_idle}분 · 틀(iframe)에 넣기 {'허용' if a.allow_frame else '막음'}")
    print(f"  개인정보 처리방침: {'배포본의 privacy.html' if privacy_html else privacy or '없음'}")
    print(f"  보안 머리말(CSP) 지문: {hashlib.sha256(policy.encode()).hexdigest()[:12]}")
    print("  올리는 곳이 Cloudflare Pages·Netlify 면 _headers 가 들어요. GitHub Pages 면 <meta> 만 들어요(server/DEPLOY.md).")
    if a.backend == "mock":
        print("  ※ 지금은 서버 없이 만든 배포본이에요. 학급 코드 로그인·순위표는 기기마다 따로 놀아요(다른 기기에서 안 보임).")
    if a.backend == "supabase" and not privacy:
        print("  ⚠ 개인정보 처리방침이 이어져 있지 않아요. 학생 기록을 서버에 두려면 처리방침을 누구나 볼 수 있게 올려야 해요(개인정보 보호법 제30조).\n"
              "    server/privacy_template.html 을 채워 --privacy-file 로 넣거나, 학교 누리집에 올린 글의 주소를 --privacy-url 로 줘요(server/PRIVACY.md).")
    if a.backend == "supabase" and not t_idle:
        print("  ⚠ 선생님 저절로 나가기를 껐어요. 교실에서 함께 쓰는 컴퓨터라면 학급 관리 화면이 열린 채 남을 수 있어요(--teacher-idle-min 30 을 권해요).")
    if a.backend == "supabase" and not idle:
        print("  ⚠ 학생 저절로 나가기를 껐어요. 함께 쓰는 기기에서는 앞 사람 계정이 남을 수 있어요(--idle-min 20 을 권해요).")


if __name__ == "__main__":
    main()
