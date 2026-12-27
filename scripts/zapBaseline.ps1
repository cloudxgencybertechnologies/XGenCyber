# OWASP ZAP Baseline Scan Automation (PowerShell)
# Scans local built apps: Web (port 3000), API (port 4000), Admin (port 5173)
# Uses pinned image ghcr.io/zaproxy/zaproxy:stable

param(
    [ValidateSet('all', 'web', 'api', 'admin')]
    [string]$Target = 'all'
)

$ErrorActionPreference = 'Stop'
$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
Set-Location $rootDir

Write-Host "==> Verifying Docker daemon status..."
try {
    $dockerCheck = docker ps 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Docker is not running or not accessible: $dockerCheck"
    }
} catch {
    Write-Error "Docker daemon must be running to execute ZAP baseline scans: $_"
    exit 1
}

# Ensure report directories exist
$webReportDir = Join-Path $rootDir "security-reports\web"
$apiReportDir = Join-Path $rootDir "security-reports\api"
$adminReportDir = Join-Path $rootDir "security-reports\admin"

New-Item -ItemType Directory -Force -Path $webReportDir, $apiReportDir, $adminReportDir | Out-Null

# 1. Seed e2e test database
Write-Host "==> Seeding e2e database..."
& node node_modules/tsx/dist/cli.mjs e2e/support/seed.ts
if ($LASTEXITCODE -ne 0) {
    Write-Error "Database seeding failed"
    exit 1
}

# 2. Write API crawler hook for public endpoints
$apiHookPath = Join-Path $apiReportDir "hooks.py"
@'
def zap_started(zap, target):
    endpoints = [
        "/api/v1/health",
        "/api/v1/public/groups",
        "/api/v1/public/services",
        "/api/v1/public/services/cloud-penetration-testing",
        "/api/v1/public/settings",
        "/api/v1/public/team",
        "/api/v1/public/faqs",
    ]
    for ep in endpoints:
        url = target.rstrip("/") + ep
        zap.core.access_url(url=url)
'@ | Set-Content -Path $apiHookPath -Encoding UTF8

# 3. Start local background servers
$apiProcess = $null
$adminProcess = $null
$webProcess = $null

try {
    Write-Host "==> Starting local built servers (API, Admin, Web)..."
    $apiProcess = Start-Process node -ArgumentList "node_modules/tsx/dist/cli.mjs", "e2e/support/startApi.ts" -PassThru
    $adminProcess = Start-Process node -ArgumentList "node_modules/tsx/dist/cli.mjs", "e2e/support/startAdmin.ts" -PassThru
    $webProcess = Start-Process node -ArgumentList "node_modules/tsx/dist/cli.mjs", "e2e/support/startWeb.ts" -PassThru

    function Wait-ForPort($url, $name, $timeoutSec = 30) {
        Write-Host "    Waiting for $name at $url..."
        $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
        while ($stopwatch.Elapsed.TotalSeconds -lt $timeoutSec) {
            try {
                $code = (curl.exe -s -o NUL -w "%{http_code}" $url)
                if ($code -match '^(200|404|308|307)$') {
                    Write-Host "    $name is ready (HTTP $code)."
                    return
                }
            } catch {
                # continue waiting
            }
            Start-Sleep -Milliseconds 500
        }
        throw "Timeout waiting for $name to be ready at $url"
    }

    Wait-ForPort "http://localhost:4000/api/v1/health" "API Server"
    Wait-ForPort "http://localhost:5173" "Admin Static Server"
    Wait-ForPort "http://localhost:3000" "Web Server"

    # 4. Execute ZAP baseline scans
    if ($Target -eq 'all' -or $Target -eq 'web') {
        Write-Host "==> Running ZAP Baseline Scan on Web (http://host.docker.internal:3000)..."
        docker run --rm -e _JAVA_OPTIONS="-Djava.net.preferIPv4Stack=true" `
            -v "${webReportDir}:/zap/wrk/:rw" `
            ghcr.io/zaproxy/zaproxy:stable zap-baseline.py `
            -t http://host.docker.internal:3000 `
            -r report.html -J report.json -w report.md -I
    }

    if ($Target -eq 'all' -or $Target -eq 'api') {
        Write-Host "==> Running ZAP Baseline Scan on API (http://host.docker.internal:4000)..."
        docker run --rm -e _JAVA_OPTIONS="-Djava.net.preferIPv4Stack=true" `
            -v "${apiReportDir}:/zap/wrk/:rw" `
            ghcr.io/zaproxy/zaproxy:stable zap-baseline.py `
            -t http://host.docker.internal:4000 `
            --hook /zap/wrk/hooks.py `
            -r report.html -J report.json -w report.md -I
    }

    if ($Target -eq 'all' -or $Target -eq 'admin') {
        Write-Host "==> Running ZAP Baseline Scan on Admin (http://host.docker.internal:5173)..."
        docker run --rm -e _JAVA_OPTIONS="-Djava.net.preferIPv4Stack=true" `
            -v "${adminReportDir}:/zap/wrk/:rw" `
            ghcr.io/zaproxy/zaproxy:stable zap-baseline.py `
            -t http://host.docker.internal:5173 `
            -r report.html -J report.json -w report.md -I
    }

    Write-Host "==> ZAP Baseline Scans Completed Successfully."
} finally {
    Write-Host "==> Stopping local servers..."
    if ($webProcess -and -not $webProcess.HasExited) {
        Stop-Process -Id $webProcess.Id -Force -ErrorAction SilentlyContinue
    }
    if ($adminProcess -and -not $adminProcess.HasExited) {
        Stop-Process -Id $adminProcess.Id -Force -ErrorAction SilentlyContinue
    }
    if ($apiProcess -and -not $apiProcess.HasExited) {
        Stop-Process -Id $apiProcess.Id -Force -ErrorAction SilentlyContinue
    }
}
