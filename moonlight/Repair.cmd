@echo off
setlocal
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -File "%~dp0use-ptb.ps1" -Action Repair
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Repair stopped with exit code %result%.
pause
exit /b %result%
