@echo off
title Dead Zone - notun version ana hocche
rem Fetches the newest Dead-Zone-Setup.exe and the newest source into this folder. The version before goes to Old. Nothing else here is touched.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$here='%~dp0'.TrimEnd('\'); iex (([IO.File]::ReadAllText('%~f0') -split '(?m)^#PS#\r?$',2)[1])" & (if not defined CI pause) & exit /b
#PS#
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$repo = 'TawhidAhmedgfx/Card-game'; $tmp = Join-Path $env:TEMP ('dz-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $tmp | Out-Null
$bad = 0
try {
  Write-Host 'Notun version ache kina dekhchi...'
  $rel = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'Dead-Zone' }; $tag = $rel.tag_name; $v = $tag.TrimStart('v')
  $exe = Join-Path $here 'Dead-Zone-Setup.exe'; $src = Join-Path $here 'Source'; $old = Join-Path $here 'Old'; $txt = Join-Path $here 'VERSION.txt'
  $want = ((New-Object Net.WebClient).DownloadString("https://github.com/$repo/releases/download/$tag/Dead-Zone-Setup.exe.sha256")).Trim().Substring(0, 64)
  $exeOk = (Test-Path $exe) -and ((Get-FileHash $exe -Algorithm SHA256).Hash -eq $want); $has = ''; $p = Join-Path $src 'package.json'; if (Test-Path $p) { $has = (Get-Content -Raw $p | ConvertFrom-Json).version }
  if ($exeOk -and $has -eq $v) { Write-Host "Shob notun ache. Version $v" -ForegroundColor Green; Remove-Item -Recurse -Force $tmp; exit 0 }
  Write-Host "Version $v namche (prai 150 MB)..."
  if (-not $exeOk) { $n = Join-Path $tmp 'Dead-Zone-Setup.exe'; (New-Object Net.WebClient).DownloadFile("https://github.com/$repo/releases/download/$tag/Dead-Zone-Setup.exe", $n); if ((Get-FileHash $n -Algorithm SHA256).Hash -ne $want) { throw 'exe ta thik moto name ni' } }
  $z = Join-Path $tmp 's.zip'; (New-Object Net.WebClient).DownloadFile("https://github.com/$repo/archive/refs/tags/$tag.zip", $z); Expand-Archive $z (Join-Path $tmp 's'); $new = (Get-ChildItem (Join-Path $tmp 's') -Directory)[0].FullName
  if (-not (Test-Path (Join-Path $new 'package.json'))) { throw 'source ta thik moto name ni' }
  # everything has arrived: now the version before goes to Old, one is kept
  New-Item -ItemType Directory -Force $old | Out-Null
  if (-not $exeOk -and (Test-Path $exe)) { Move-Item -Force $exe (Join-Path $old 'Dead-Zone-Setup.exe') }
  if (Test-Path $src) { $oz = Join-Path $old 'Source.zip'; if (Test-Path $oz) { Remove-Item -Force $oz }; Compress-Archive (Join-Path $src '*') $oz; Remove-Item -Recurse -Force $src }
  if (Test-Path $txt) { Move-Item -Force $txt (Join-Path $old 'VERSION.txt') }
  if (-not $exeOk) { Move-Item $n $exe }
  Copy-Item -Recurse $new $src
  foreach ($f in 'VERSION.txt', 'README.txt', 'Get-Latest.bat') { Copy-Item -Force (Join-Path $src "win\folder\$f") (Join-Path $here $f) }
  Write-Host "Hoye geche. Version $v" -ForegroundColor Green; Write-Host 'Khelte: Dead-Zone-Setup.exe te double click.'
} catch { Write-Host "Hoy ni: $($_.Exception.Message)" -ForegroundColor Red; Write-Host 'Internet dekhe abar chalao. Purono file gula thik ache.'; $bad = 1 }
finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
exit $bad
