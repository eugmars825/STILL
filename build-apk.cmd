@echo off
cd /d "%~dp0"
echo Building STILL.apk ... (output also saved to build-apk.log)
call npm.cmd run build:apk > build-apk.log 2>&1
set RESULT=%ERRORLEVEL%
type build-apk.log
if "%RESULT%"=="0" (echo. & echo BUILD OK - STILL.apk is in this folder.) else (echo. & echo BUILD FAILED - see build-apk.log)
echo %RESULT% > build-apk.exitcode
pause
