#!/bin/bash
# 로컬 시험용 DB 만들기(실제 서버에는 쓰지 않아요).
#   쓰기: server/test/setup.sh [db 이름=mmk_e2e]
#   하는 일: DB 를 새로 만들고 → Supabase 흉내(역할·auth) → server/sql/01~05 → 시험용 시계 → 학교 목록·시험용 확인 도메인 넣기
set -e
DB=${1:-mmk_e2e}
R="$(cd "$(dirname "$0")/.." && pwd)"
case "$DB" in *[!a-z0-9_]*) echo "db 이름은 영문 소문자·숫자·밑줄만"; exit 1;; esac
if [ "$(id -u)" = 0 ]; then run() { (cd /tmp && su postgres -c "$1"); }; else run() { sh -c "$1"; }; fi
P="psql -X -q -v ON_ERROR_STOP=1"
run "$P -c 'drop database if exists $DB' -c 'create database $DB'" 2>&1 | grep -v 'does not exist, skipping' || true
for f in test/00_local.sql sql/01_schema.sql test/01_clock.sql sql/02_functions.sql sql/03_api.sql sql/04_cron.sql sql/05_codes.sql; do
  run "$P -d $DB -c 'set client_min_messages = warning' -f $R/$f" || { echo "!! 실패: $f"; exit 1; }
done
node "$R/../tools/schools/seed.js" --sql mmk.schools | run "$P -d $DB"
run "$P -d $DB -c \"insert into mmk.verified_domains (domain, note) values ('school.test', '시험용') on conflict do nothing\""
echo "시험용 DB 준비 끝: $DB (학교 $(run "psql -X -At -d $DB -c 'select count(*) from mmk.schools'")곳, 지도 코드 $(run "psql -X -At -d $DB -c 'select count(*) from mmk.codes'")개)"
