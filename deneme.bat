@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODE=node
if exist "%~dp0node\node.exe" set NODE="%~dp0node\node.exe"
set DB_FILE=deneme.db
echo DENEME SURUMU - gercek kayit girmeyin. Pencereyi kapatmayin.
start "" cmd /c "timeout /t 3 >nul & start http://127.0.0.1:3000"
%NODE% server.js --demo
pause
