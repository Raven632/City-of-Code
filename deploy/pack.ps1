# Packt das Projekt für den Server in eine Datei neben dem Projektordner: city-of-code.tgz
# Ohne node_modules, venv, Node-Kopie, Datenbank: die entstehen auf dem Server neu.
#
# Aufruf in PowerShell im Projektordner:
#   powershell -ExecutionPolicy Bypass -File .\deploy\pack.ps1             # Server baut die Seite selbst
#   powershell -ExecutionPolicy Bypass -File .\deploy\pack.ps1 -Prebuilt   # Seite hier bauen und mitschicken
#                                                                          # (kleine Server mit 1 GB RAM)
param([string]$Out, [switch]$Prebuilt)
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
if (-not $Out) { $Out = Join-Path (Split-Path -Parent $root) "city-of-code.tgz" }

if ($Prebuilt) {
    # Node aus dem Projektordner (nodejs\) oder ein installiertes
    $npm = Join-Path $root "nodejs\npm.cmd"
    if (-not (Test-Path $npm)) { $npm = "npm.cmd" }
    $env:PATH = (Join-Path $root "nodejs") + ";" + $env:PATH

    Push-Location (Join-Path $root "frontend")
    try {
        if (-not (Test-Path "node_modules")) {
            & $npm ci
            if ($LASTEXITCODE -ne 0) { throw "npm ci ist fehlgeschlagen" }
        }
        # baut nach frontend\dist (kopiert vorher Pyodide, siehe package.json "prebuild")
        & $npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build ist fehlgeschlagen" }
        if (-not (Test-Path "dist\index.html") -or -not (Test-Path "dist\pyodide\pyodide.mjs")) {
            throw "dist ist unvollständig (index.html oder Pyodide fehlt)"
        }
        # schon hier komprimieren (nginx: gzip_static), damit der kleine Server-Prozessor
        # die 9 MB Python-Laufzeit nicht für jeden Schüler neu packen muss
        $packable = ".wasm", ".mjs", ".js", ".css", ".json", ".svg", ".html", ".tmj"
        Get-ChildItem "dist" -Recurse -File |
            Where-Object { $packable -contains $_.Extension -and $_.Length -gt 1024 } |
            ForEach-Object {
                $source = [IO.File]::OpenRead($_.FullName)
                $target = [IO.File]::Create($_.FullName + ".gz")
                $gzip = New-Object IO.Compression.GZipStream($target, [IO.Compression.CompressionLevel]::Optimal)
                try { $source.CopyTo($gzip) } finally { $gzip.Dispose(); $target.Dispose(); $source.Dispose() }
            }
    } finally {
        Pop-Location
    }
}

$exclude = @(
    "--exclude=node_modules", "--exclude=venv", "--exclude=nodejs", "--exclude=instance",
    "--exclude=__pycache__", "--exclude=.pytest_cache", "--exclude=.vite",
    "--exclude=frontend/public/pyodide", "--exclude=backups", "--exclude=.env",
    "--exclude=*.db", "--exclude=*.db-wal", "--exclude=*.db-shm",
    # Git-Verlauf und lokale Einstellungen braucht der Server nicht
    "--exclude=.git", "--exclude=.claude", "--exclude=.server"
)
# mit -Prebuilt steckt das Video schon in frontend/dist, nicht doppelt mitschicken (13 MB);
# ohne -Prebuilt kein dist mitschicken (der Server baut selbst)
if ($Prebuilt) { $exclude += "--exclude=frontend/public/assets/video" } else { $exclude += "--exclude=dist" }

Push-Location $root
try {
    # das in Windows 10/11 eingebaute tar.exe; nicht das tar aus Git (es hält "C:" für einen Rechnernamen)
    $tar = Join-Path $env:SystemRoot "System32\tar.exe"
    if (-not (Test-Path $tar)) { throw "tar.exe nicht gefunden: $tar" }
    & $tar -czf $Out @exclude .
    if ($LASTEXITCODE -ne 0) { throw "tar ist fehlgeschlagen ($LASTEXITCODE)" }
} finally {
    Pop-Location
}

$size = [math]::Round((Get-Item $Out).Length / 1MB, 1)
$note = if ($Prebuilt) { ", mit fertiger Seite (frontend/dist)" } else { "" }
Write-Output "Fertig: $Out ($size MB)$note"
