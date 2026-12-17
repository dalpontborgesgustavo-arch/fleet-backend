@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0atualizar-custos.ps1"
pause
