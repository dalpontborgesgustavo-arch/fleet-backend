@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0atualizar-conferencia.ps1"
pause
