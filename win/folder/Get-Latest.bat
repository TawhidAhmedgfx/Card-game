@echo off
title Plaxo + Dead Zone - notun version ana hocche
rem Fetches the newest four apps and the newest source into this folder. The version before goes to Old. Nothing else here is touched.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$here='%~dp0'.TrimEnd('\'); iex (([IO.File]::ReadAllText('%~f0') -split '(?m)^#PS#\r?$',2)[1])" & (if not defined CI pause) & exit /b
#PS#
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = 'Tls12'; Add-Type -AssemblyName System.IO.Compression.FileSystem
$repo = 'TawhidAhmedgfx/Card-game'; $apps = 'Plaxo-Setup.exe', 'Plaxo.apk', 'Dead-Zone-Setup.exe', 'Dead-Zone.apk'; $words = 'VERSION.txt', 'README.txt', 'Get-Latest.bat'; $zip = 'Plaxo-Source.zip'
$tmp = Join-Path $env:TEMP ('dz-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $tmp | Out-Null; $bad = 0
# what GitHub answers, without fetching the file: where it leads to, or 404. Its other door (api.github.com) lets a house in only 60 times an hour
function Get-Answer($url) { for ($k = 1; ; $k++) { $q = [Net.WebRequest]::Create($url); $q.Method = 'HEAD'; $q.KeepAlive = $false; $q.AllowAutoRedirect = $false; $q.UserAgent = 'Plaxo'; $q.Timeout = 30000; $a = $null; try { $a = $q.GetResponse() } catch { $e = $_.Exception; while ($e -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }; if ($e) { $a = $e.Response }; if (-not $a) { if ($k -ge 4) { throw }; Start-Sleep -Seconds (2 * $k); continue } }; $o = @{ code = [int]$a.StatusCode; to = $a.Headers['Location'] }; $a.Close(); return $o } }
function Test-Net($url) { $c = (Get-Answer $url).code; if ($c -eq 404) { return $false }; if ($c -ge 400) { throw "GitHub bollo $c" }; return $true }
function Get-Net($url, $to) { for ($k = 1; ; $k++) { try { (New-Object Net.WebClient).DownloadFile($url, $to); return } catch { if ($k -ge 3) { throw }; Start-Sleep -Seconds (3 * $k) } } }
# the version inside a source zip, or nothing when the file is missing or broken
function Get-ZipVersion($p) { if (-not (Test-Path $p)) { return '' }; try { $z = [IO.Compression.ZipFile]::OpenRead($p); try { $e = $z.Entries | Where-Object { $_.FullName -match '^[^/]+/package\.json$' } | Select-Object -First 1; $r = New-Object IO.StreamReader($e.Open()); return ($r.ReadToEnd() | ConvertFrom-Json).version } finally { $z.Dispose() } } catch { return '' } }
try {
  Write-Host 'Notun version ache kina dekhchi...'
  $r = Get-Answer "https://github.com/$repo/releases/latest"; $tag = ($r.to -split '/')[-1]; $v = $tag.TrimStart('v'); $base = "https://github.com/$repo/releases/download/$tag"; if ($tag -notmatch '^v\d') { throw 'GitHub theke uttor ashe ni' }
  $new = @()
  foreach ($a in $apps) {
    if (-not (Test-Net "$base/$a")) { Write-Host "$a : ei version e nai, bad dilam" -ForegroundColor Yellow; continue }   # an older release does not have all four
    $want = ''; if (Test-Net "$base/$a.sha256") { $want = (New-Object Net.WebClient).DownloadString("$base/$a.sha256").Trim().Substring(0, 64) }
    $mine = Join-Path $here $a; if ($want -and (Test-Path $mine) -and (Get-FileHash $mine -Algorithm SHA256).Hash -eq $want) { continue }
    Write-Host "$a namche..."; $n = Join-Path $tmp $a; Get-Net "$base/$a" $n; if ($want -and (Get-FileHash $n -Algorithm SHA256).Hash -ne $want) { throw "$a thik moto name ni" }; $new += $a
  }
  if ((Get-ZipVersion (Join-Path $here $zip)) -ne $v) { Write-Host "$zip namche..."; $n = Join-Path $tmp $zip; Get-Net "https://github.com/$repo/archive/refs/tags/$tag.zip" $n; if ((Get-ZipVersion $n) -ne $v) { throw 'source ta thik moto name ni' }; $new += $zip }
  if (-not $new.Count) { Write-Host "Shob notun ache. Version $v" -ForegroundColor Green }
  else {
    # everything has arrived: now the version before goes to Old, one is kept
    $old = Join-Path $here 'Old'; New-Item -ItemType Directory -Force $old | Out-Null; if (Test-Path (Join-Path $here 'VERSION.txt')) { Copy-Item -Force (Join-Path $here 'VERSION.txt') (Join-Path $old 'VERSION.txt') }
    foreach ($a in $new) { $mine = Join-Path $here $a; if (Test-Path $mine) { Move-Item -Force $mine (Join-Path $old $a) }; Move-Item (Join-Path $tmp $a) $mine }
    $z = [IO.Compression.ZipFile]::OpenRead((Join-Path $here $zip)); try { foreach ($f in $words) { $e = $z.Entries | Where-Object { $_.FullName -match "^[^/]+/win/folder/$([regex]::Escape($f))$" } | Select-Object -First 1; if ($e) { [IO.Compression.ZipFileExtensions]::ExtractToFile($e, (Join-Path $here $f), $true) } } } finally { $z.Dispose() }
    Write-Host "Hoye geche. Version $v" -ForegroundColor Green; Write-Host 'PC te: Plaxo-Setup.exe ba Dead-Zone-Setup.exe te double click. Phone e: .apk file ta pathao.'
  }
} catch { Write-Host "Hoy ni: $($_.Exception.Message)" -ForegroundColor Red; Write-Host 'Internet dekhe abar chalao. Purono file gula thik ache.'; $bad = 1 }
finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
exit $bad
