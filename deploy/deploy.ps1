# Neue Version auf den Server bringen, mit einem Befehl. In PowerShell im Projektordner:
#   powershell -ExecutionPolicy Bypass -File .\deploy\deploy.ps1
#
# Baut die Seite (pack.ps1 -Prebuilt), lädt Archiv und update.sh hoch und startet update.sh auf dem Server:
# Datenbank sichern, entpacken, neu bauen, starten, prüfen. .env und Datenbank bleiben.
# Beim ersten Mal fragt das Skript nach der Server-Adresse und merkt sie sich in deploy\.server (nicht im Git).
#
# Optionen:
#   -Server 1.2.3.4      andere Adresse (nur IP oder benutzer@IP; Standard-Benutzer: ubuntu)
#   -Key <Pfad>          SSH-Schlüssel (Standard: %USERPROFILE%\.ssh\oracle-city.key)
#   -SkipBuild           vorhandenes Archiv nehmen, nicht neu bauen
#   -Rollback            zurück zur vorigen Version (die Datenbank bleibt)
#   -DryRun              nur anzeigen, was passieren würde
#   -Force               nicht nachfragen, wenn Impressum/Datenschutz noch Platzhalter haben
param(
    [string]$Server,
    [string]$Key = (Join-Path $env:USERPROFILE ".ssh\oracle-city.key"),
    [switch]$SkipBuild,
    [switch]$Rollback,
    [switch]$DryRun,
    [switch]$Force
)
$ErrorActionPreference = "Stop"

$here = $PSScriptRoot
$root = Split-Path -Parent $here
$archive = Join-Path (Split-Path -Parent $root) "city-of-code.tgz"
$serverFile = Join-Path $here ".server"

function Invoke-Step([string]$exe, [string[]]$argv) {
    Write-Host ("> $exe " + ($argv -join " ")) -ForegroundColor DarkGray
    if ($DryRun) { return }
    & $exe @argv
    if ($LASTEXITCODE -ne 0) { throw "$exe ist fehlgeschlagen (Code $LASTEXITCODE)" }
}

# Server-Adresse: Parameter, sonst deploy\.server, sonst einmal fragen und merken
if (-not $Server) {
    if (Test-Path $serverFile) {
        $Server = (Get-Content $serverFile -Raw).Trim()
    } else {
        $Server = (Read-Host "IP-Adresse des Servers").Trim()
        if (-not $Server) { throw "Keine Adresse angegeben" }
        if (-not $DryRun) {
            Set-Content -Path $serverFile -Value $Server -Encoding ASCII
            Write-Host "Gemerkt in $serverFile"
        }
    }
}
if ($Server -notmatch "@") { $Server = "ubuntu@$Server" }

if (-not (Test-Path $Key)) { throw "SSH-Schlüssel nicht gefunden: $Key (anderen Pfad mit -Key angeben)" }
foreach ($tool in "ssh", "scp") {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "$tool fehlt. Windows: Einstellungen > Apps > Optionale Features > OpenSSH-Client"
    }
}

if ($Rollback) {
    Write-Host "Zurück zur vorigen Version auf $Server" -ForegroundColor Cyan
    Invoke-Step "scp" @("-i", $Key, (Join-Path $here "rollback.sh"), "${Server}:~/rollback.sh")
    Invoke-Step "ssh" @("-t", "-i", $Key, $Server, "sudo bash ~/rollback.sh")
    return
}

# Welcher Stand geht raus? Nicht eingecheckte Änderungen gehen mit, das soll man wissen.
if (Get-Command git -ErrorAction SilentlyContinue) {
    Push-Location $root
    try {
        $branch = (git rev-parse --abbrev-ref HEAD 2>$null)
        $commit = (git log --oneline -1 2>$null)
        $dirty = (git status --porcelain 2>$null)
        Write-Host "Stand: $branch, $commit" -ForegroundColor Cyan
        if ($dirty) { Write-Warning "Es gibt nicht eingecheckte Änderungen, sie gehen mit auf den Server." }
    } finally { Pop-Location }
}

# Impressum und Datenschutz: Platzhalter "‹bitte ausfüllen: …›" in frontend/src/legal/angaben.js?
# Dann fehlen auf der Seite Pflichtangaben (verantwortliche Person, Anschrift, Kontakt). Warnen und nachfragen;
# -Force fragt nicht, -DryRun warnt nur.
$angaben = Join-Path $root "frontend\src\legal\angaben.js"
if (Test-Path $angaben) {
    $marker = [string][char]0x2039 + "bitte ausf"
    $open = @(Get-Content -Path $angaben -Encoding UTF8 | Where-Object { $_.Contains($marker) -and $_ -match '^\s*\w+\s*:' })
    if ($open.Count -gt 0) {
        Write-Warning ("Impressum/Datenschutz: frontend\src\legal\angaben.js hat noch $($open.Count) Platzhalter. " +
            "Ohne diese Angaben fehlen auf cityofcode.de Pflichtangaben:")
        foreach ($line in $open) { Write-Host ("    " + $line.Trim()) -ForegroundColor Yellow }
        if ($DryRun) {
            Write-Host "(DryRun: nur Warnung)" -ForegroundColor DarkGray
        } elseif ($Force) {
            Write-Host "-Force: geht trotzdem hoch." -ForegroundColor DarkGray
        } else {
            $answer = (Read-Host "Trotzdem hochladen? (j/n)").Trim().ToLower()
            if ($answer -ne "j") {
                Write-Host "Abgebrochen. Erst angaben.js ausfüllen, dann noch einmal starten." -ForegroundColor Cyan
                exit 1
            }
        }
    }
}

# 1. Bauen und packen
if (-not $SkipBuild) {
    Write-Host "1/3 Seite bauen und packen" -ForegroundColor Cyan
    Invoke-Step "powershell" @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $here "pack.ps1"), "-Prebuilt")
} elseif (-not (Test-Path $archive)) {
    throw "Kein Archiv vorhanden: $archive (ohne -SkipBuild starten)"
}

# 2. Hochladen
Write-Host "2/3 Hochladen nach $Server" -ForegroundColor Cyan
Invoke-Step "scp" @("-i", $Key, $archive, (Join-Path $here "update.sh"), (Join-Path $here "rollback.sh"), "${Server}:~/")

# 3. Auf dem Server einspielen
Write-Host "3/3 Auf dem Server einspielen" -ForegroundColor Cyan
Invoke-Step "ssh" @("-t", "-i", $Key, $Server, "sudo bash ~/update.sh ~/city-of-code.tgz")

Write-Host "Fertig. Seite im Browser mit Strg+F5 neu laden." -ForegroundColor Green
