#!/usr/bin/env bash
# 개발(tenniszip-dev) 서버 올리기. 구글 Cloud Shell 에서: bash tenniszip/functions/up-dev.sh
# 비밀 키는 처음 한 번만 물어본다 (입력해도 화면에 안 보이고, 구글 비밀 보관함에만 들어간다)
set -euo pipefail
cd "$(dirname "$0")/.."
P=tenniszip-dev
FB=firebase; command -v firebase >/dev/null || FB="npx -y firebase-tools"
npm --prefix functions ci --no-fund --no-audit
if ! $FB functions:secrets:get GCAL_CLIENT_SECRET --project $P >/dev/null 2>&1; then
  if [ -t 0 ]; then $FB functions:secrets:set GCAL_CLIENT_SECRET --project $P
  else echo "비밀 키가 아직 없어요. Secret Manager 화면에서 GCAL_CLIENT_SECRET 을 먼저 만들어 주세요."; exit 1; fi
fi
$FB deploy --only functions --project $P --force   # --force: 옛 설치 파일을 자동으로 지우게 해서 보관 요금을 막는다
echo; echo "===== 다 됐어요! ====="
