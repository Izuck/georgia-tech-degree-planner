@echo off
rem Creates "GT Degree Planner" shortcuts on the Desktop and in the Start menu, pointing at this folder.
rem Uses the desktop app (.exe) when it has been built, otherwise the browser launcher.
rem Run it again if you ever move the folder.
setlocal
cd /d "%~dp0"
powershell -NoProfile -Command "$d=(Get-Location).Path; $exe=Join-Path $d 'app\GT Degree Planner.exe'; if(-not (Test-Path $exe)){$exe=Join-Path $d 'dist\GT Degree Planner-win32-x64\GT Degree Planner.exe'}; if(Test-Path $exe){$t=$exe; $wd=Split-Path $exe}else{$t=Join-Path $d 'GT Degree Planner.cmd'; $wd=$d}; $w=New-Object -ComObject WScript.Shell; foreach($p in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){ $s=$w.CreateShortcut((Join-Path $p 'GT Degree Planner.lnk')); $s.TargetPath=$t; $s.WorkingDirectory=$wd; $s.IconLocation=(Join-Path $d 'launcher\icon.ico'); $s.WindowStyle=1; $s.Description='GT Degree Planner'; $s.Save() }"
if errorlevel 1 (
  echo Could not create the shortcuts.
) else (
  echo Shortcuts created on your Desktop and in the Start menu.
)
pause
