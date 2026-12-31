@echo off
chcp 65001 >nul
rem 윈도우: 이 파일을 두 번 누르면 켜집니다.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 없어요. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 눌러 주세요.
  pause
  exit /b 1
)
if not exist node_modules (
  echo 처음이라 필요한 것을 내려받는 중이에요...
  call npm install --omit=dev
  if errorlevel 1 ( pause & exit /b 1 )
)
node server.js
pause
