@echo off
rem Instala o CodeNext Launcher (sem administrador). Para desinstalar: Definições do Windows > Aplicações.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1" %*
if errorlevel 1 pause
