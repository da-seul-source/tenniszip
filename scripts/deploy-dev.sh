#!/usr/bin/env bash
# dev 브랜치를 개발 사이트(dev.tenniszip.com = tenniszip-dev 저장소)로 올린다.
# 운영(tenniszip.com)은 main 브랜치 그대로. 여기서는 CNAME 만 dev 주소로 바꾸고, 검색엔진에 안 잡히게 막는다.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
BR="${1:-dev}"
REMOTE="https://github.com/da-seul-source/tenniszip-dev"
SHA=$(git rev-parse --short "$BR")
# 공통 파일 버전 번호가 맞는지 먼저 확인 (안 맞으면 python3 scripts/stamp.py 후 커밋)
git show "$BR:scripts/stamp.py" >/dev/null 2>&1 && python3 scripts/stamp.py --check
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
git archive "$BR" | tar -x -C "$TMP"
echo "dev.tenniszip.com" > "$TMP/CNAME"
printf 'User-agent: *\nDisallow: /\n' > "$TMP/robots.txt"
python3 scripts/dev-mark.py "$TMP"   # 홈 화면 아이콘·앱 이름에 DEV
cp "$TMP/functions/up.sh" "$TMP/up"   # 폰 Cloud Shell 에서 짧게 쳐서 서버 올리기
rm -rf "$TMP/scripts" "$TMP/tests" "$TMP/functions" "$TMP/firebase.json" "$TMP/.firebaserc" "$TMP/.gitignore"
cd "$TMP"
git init -q -b main
git add -A
git -c user.name="tenniszip deploy" -c user.email="deploy@tenniszip.com" commit -q -m "dev 배포: $BR@$SHA"
git push -q -f "$REMOTE" main
echo "dev.tenniszip.com 에 올렸어요 ($BR@$SHA)"
