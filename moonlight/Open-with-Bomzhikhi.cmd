@echo off
setlocal
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -File "%~dp0use-ptb.ps1" -Action Open
set "result=%ERRORLEVEL%"
if not "%result%"=="0" (
    echo Could not open Discord PTB with Bomzhikhi. Exit code %result%.
    pause
)
exit /b %result%
