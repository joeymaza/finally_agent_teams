param(
    [switch]$Build
)

$ErrorActionPreference = "Stop"

$image     = "finally-app"
$container = "finally"
$volume    = "finally-data"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Test-Path ".env")) {
    Write-Host ".env not found. Copy .env.example to .env and fill in your keys before starting." -ForegroundColor Yellow
    exit 1
}

$imageExists = $false
docker image inspect $image *> $null
if ($LASTEXITCODE -eq 0) { $imageExists = $true }

if ($Build -or -not $imageExists) {
    Write-Host "Building Docker image '$image'..." -ForegroundColor Cyan
    docker build -t $image .
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# Remove any existing container of the same name (idempotent restart)
docker rm -f $container *> $null

Write-Host "Starting FinAlly container..." -ForegroundColor Cyan
docker run -d `
    --name $container `
    -p 8000:8000 `
    -v "${volume}:/app/db" `
    --env-file .env `
    $image | Out-Null

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "FinAlly is running at http://localhost:8000" -ForegroundColor Green
Write-Host "Logs:  docker logs -f $container"
Write-Host "Stop:  scripts\stop_windows.ps1"
