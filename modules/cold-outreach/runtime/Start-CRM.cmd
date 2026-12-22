@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto install
where py >nul 2>nul
if errorlevel 1 goto python
py -3 -m venv .venv
if errorlevel 1 goto failure
goto install
:python
where python >nul 2>nul
if errorlevel 1 goto no_python
python -m venv .venv
if errorlevel 1 goto failure
:install
".venv\Scripts\python.exe" -c "import openpyxl, pypdf" >nul 2>nul
if errorlevel 1 (
  echo Installing Excel reader...
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto failure
)
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto failure
exit /b
:no_python
echo Python 3 is required. Install Python from https://www.python.org/downloads/windows/
echo Enable Add python.exe to PATH, then run Start-CRM.cmd again.
pause
exit /b 1
:failure
echo CRM could not start. Copy the error above and send it to support.
pause
exit /b 1
