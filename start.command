#!/bin/sh
# 맥: 이 파일을 두 번 누르면 켜집니다. (리눅스: sh start.command)
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js가 없어요. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 눌러 주세요."
  read -r _; exit 1
fi
if [ ! -d node_modules ]; then echo "처음이라 필요한 것을 내려받는 중이에요..."; npm install --omit=dev || { read -r _; exit 1; }; fi
node server.js
