@echo off
setlocal
set "PM=C:\Program Files\nodejs\npm.cmd"
call "%PM%" --version
call "%PM%" --loglevel %2
