$ErrorActionPreference = "SilentlyContinue"

$container = "finally"

docker stop $container *> $null
docker rm   $container *> $null

Write-Host "FinAlly stopped. Data volume 'finally-data' is preserved." -ForegroundColor Green
