$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($env:DB_USERNAME)) {
    $env:DB_USERNAME = 'root'
}

if ([string]::IsNullOrWhiteSpace($env:APP_PORT)) {
    $env:APP_PORT = '8081'
}

Set-Location $PSScriptRoot
& .\mvnw.cmd spring-boot:run
exit $LASTEXITCODE
