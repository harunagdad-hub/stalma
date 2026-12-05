@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODE=node
if exist "%~dp0node\node.exe" set NODE="%~dp0node\node.exe"
%NODE% -e "process.exit(Number(process.versions.node.split(\".\")[0])>=22?0:1)" >nul 2>&1 || (echo Node.js 22 veya uzeri bulunamadi. Kurun: https://nodejs.org ^(veya node klasorune tasinabilir surumu acin^) & pause & exit /b 1)
echo SAYS baslatiliyor. Bu pencereyi KAPATMAYIN. Kapatinca program durur.
start "" cmd /c "timeout /t 3 >nul & start http://127.0.0.1:3000"
%NODE% server.js
pause
