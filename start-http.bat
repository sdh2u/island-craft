@echo off
title IslandCraft Local HTTP Server
cd /d "%~dp0"
start "" "http://localhost:8080/"
node tools/serve.mjs
pause
