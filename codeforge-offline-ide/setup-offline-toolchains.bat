@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo  Master Coding Offline IDE - Windows Toolchain Audit ^& Start
echo ============================================================
echo.
echo Install native compilers once for 100%% offline desktop execution:
echo   winget install Python.Python.3.12
echo   winget install BrechtSanders.WinLibs.POSIX.UCRT   (GCC / G++)
echo   winget install EclipseAdoptium.Temurin.21.JDK     (Java)
echo   winget install OpenJS.NodeJS.LTS                  (JS / TS)
echo   winget install Microsoft.DotNet.SDK.10            (C#)
echo   winget install GoLang.Go Rustlang.Rustup          (Go / Rust)
echo   winget install PHP.PHP.8.3 RubyInstallerTeam.Ruby (PHP / Ruby)
echo   winget install SQLite.SQLite StrawberryPerl.StrawberryPerl
echo   winget install DEVCOM.Lua                         (Lua 5.4)
echo.
echo Checking currently installed tools on PATH:
for %%T in (gcc g++ python javac java node tsc dotnet go rustc php ruby kotlinc bash octave dart sqlite3 perl lua lua5.4 swiftc Rscript) do (
  where %%T >nul 2>&1
  if errorlevel 1 (
    echo   %%T : NOT INSTALLED
  ) else (
    echo   %%T : INSTALLED
  )
)
echo.
echo Starting local offline backend on http://127.0.0.1:8080 ...
python "%~dp0server.py" --host 127.0.0.1 --port 8080
endlocal
