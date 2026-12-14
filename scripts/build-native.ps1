param([string]$Dotnet = '')
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (-not $Dotnet) {
    $Dotnet = if ($env:DOTNET_ROOT -and (Test-Path -LiteralPath (Join-Path $env:DOTNET_ROOT 'dotnet.exe'))) {
        Join-Path $env:DOTNET_ROOT 'dotnet.exe'
    } elseif (Test-Path -LiteralPath 'D:\Development\dotnet\dotnet.exe') {
        'D:\Development\dotnet\dotnet.exe'
    } else { 'dotnet' }
}
Push-Location -LiteralPath $projectRoot
try {
    & node --input-type=module -e "import {verifyWindowFrame} from './scripts/build-window-frame.mjs'; await verifyWindowFrame();" 2>$null
    if ($LASTEXITCODE -ne 0) { & (Join-Path $PSScriptRoot 'prepare-window-frame.ps1') }
    & node (Join-Path $PSScriptRoot 'icon.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Application resource generation failed.' }
    $inputs = & node (Join-Path $PSScriptRoot 'cinna-build-inputs.mjs') read $projectRoot native | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Native input capture failed.' }
    $publish = Join-Path $projectRoot 'native\publish'
    $staging = Join-Path $projectRoot ('.packaging\native-stage-' + [Guid]::NewGuid().ToString('N'))
    & $Dotnet publish native/NetworkToolbox.Native.csproj -c Release -p:RestoreLockedMode=true -p:DebugType=None -p:DebugSymbols=false -o $staging
    if ($LASTEXITCODE -ne 0) { throw 'Native publish failed.' }
    $after = & node (Join-Path $PSScriptRoot 'cinna-build-inputs.mjs') read $projectRoot native | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $after.digest -ne $inputs.digest) { throw 'Native inputs changed during compilation.' }
    foreach ($running in @(Get-Process -Name 'NetworkToolbox - 网络诊断与配置','NetworkToolbox 网络管理','NetworkToolbox.Native' -ErrorAction SilentlyContinue)) {
        if ($running.Path -and $running.Path.StartsWith($publish + '\', [StringComparison]::OrdinalIgnoreCase)) {
            throw 'Close the development application and its jobs before replacing its native worker.'
        }
    }
    $helper = Get-Item -LiteralPath (Join-Path $staging 'NetworkToolbox - 网络诊断与配置.exe')
    if ($helper.VersionInfo.FileDescription -cne $helper.BaseName -or $helper.VersionInfo.ProductName -cne 'NetworkToolbox') {
        throw 'The helper name and file description must identify the product and action.'
    }
    $previous = Join-Path $projectRoot ('.packaging\native-previous-' + [Guid]::NewGuid().ToString('N'))
    foreach ($target in @($staging, $previous)) {
        if (-not ([IO.Path]::GetFullPath($target)).StartsWith($projectRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Native output escaped the project.' }
    }
    if (Test-Path -LiteralPath $publish) {
        $resolved = (Resolve-Path -LiteralPath $publish).Path
        if ($resolved -ne $publish -or -not $resolved.StartsWith($projectRoot + '\', [StringComparison]::OrdinalIgnoreCase) -or ((Get-Item -LiteralPath $publish).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Native output escaped the project.'
        }
        Move-Item -LiteralPath $publish -Destination $previous
    }
    if (-not $staging.StartsWith($projectRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Native staging escaped the project.' }
    try { Move-Item -LiteralPath $staging -Destination $publish }
    catch {
        if ((Test-Path -LiteralPath $previous) -and -not (Test-Path -LiteralPath $publish)) { Move-Item -LiteralPath $previous -Destination $publish }
        throw
    }
    $outputs = @{ 'native/publish/NetworkToolbox - 网络诊断与配置.exe' = (Get-FileHash -LiteralPath (Join-Path $publish 'NetworkToolbox - 网络诊断与配置.exe')).Hash.ToLowerInvariant() }
    New-Item -ItemType Directory -Force -Path '.packaging' | Out-Null
    @{ inputs = $inputs; outputs = $outputs } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath '.packaging/native-build.json' -Encoding utf8NoBOM
} finally { Pop-Location }
