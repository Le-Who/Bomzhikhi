[CmdletBinding()]
param(
    [string] $StageRoot = (Join-Path $env:LOCALAPPDATA 'BomzhikhiPTB'),
    [string] $CliSource = (Join-Path $env:USERPROFILE '.cargo/git/checkouts/moonlight-installer-ef62a9197942c33e/38d0fc3'),
    [string] $OutputDirectory,
    [ValidateRange(2, 9999)] [int] $Revision = 3
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repoRoot = Split-Path -Parent $PSScriptRoot
$extension = Join-Path $repoRoot 'dist/moonlight/bomzhikhi'
$manifest = Get-Content -Raw -LiteralPath (Join-Path $extension 'manifest.json') | ConvertFrom-Json
if ($manifest.id -ne 'bomzhikhi' -or $manifest.version -notmatch '^\d+\.\d+\.\d+$') {
    throw 'Build dist/moonlight/bomzhikhi with moonlight/build.cjs before packaging.'
}

$runtime = Join-Path $StageRoot 'runtime'
$runtimeSource = Join-Path $StageRoot 'runtime-src'
$cli = Join-Path $StageRoot 'tools/bin/moonlight-cli.exe'
$gplLicense = Join-Path $StageRoot 'licenses/GPL-3.0.txt'
$patch = Join-Path $PSScriptRoot 'ptb-runtime.patch'
foreach ($required in @(
    (Join-Path $runtime 'injector.js'), (Join-Path $runtime 'node-preload.js'),
    (Join-Path $runtime 'web-preload.js'), (Join-Path $runtime 'core-extensions/common/manifest.json'),
    (Join-Path $runtime 'core-extensions/spacepack/manifest.json'), $cli, $patch,
    (Join-Path $runtimeSource 'LICENSE'), (Join-Path $CliSource 'LICENSE'), $gplLicense,
    (Join-Path $extension 'index.js'), (Join-Path $extension 'webpackModules/bomzhikhi.js'),
    (Join-Path $PSScriptRoot 'Repair.cmd'), (Join-Path $PSScriptRoot 'Open-with-Bomzhikhi.cmd'),
    (Join-Path $PSScriptRoot 'launcher/Program.cs'), (Join-Path $PSScriptRoot 'launcher/build.ps1')
)) {
    if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "Missing required file: $required" }
}

function Invoke-Git {
    param([string] $Repository, [string[]] $Arguments)
    & git -C $Repository @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git failed in $Repository (exit $LASTEXITCODE)." }
}

Invoke-Git $runtimeSource @('apply', '--reverse', '--check', $patch)
$runtimeCommit = Invoke-Git $runtimeSource @('rev-parse', 'HEAD')
$cliCommit = Invoke-Git $CliSource @('rev-parse', 'HEAD')
$cliVersion = & $cli --version
if ($LASTEXITCODE -ne 0) { throw 'Cannot read the Moonlight CLI version.' }

if (-not $OutputDirectory) { $OutputDirectory = Join-Path $repoRoot 'dist' }
$OutputDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path
$output = Join-Path $OutputDirectory "Bomzhikhi-PTB-$($manifest.version)-r$Revision-Windows.zip"
if (Test-Path -LiteralPath $output) { throw "Output already exists: $output" }
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$bundle = Join-Path $tempRoot ('bomzhikhi-ptb-pack-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $bundle | Out-Null

try {
    foreach ($directory in @('extensions', 'tools', 'licenses', 'sources')) {
        New-Item -ItemType Directory -Path (Join-Path $bundle $directory) | Out-Null
    }
    Copy-Item -LiteralPath $runtime -Destination (Join-Path $bundle 'runtime') -Recurse
    Copy-Item -LiteralPath $extension -Destination (Join-Path $bundle 'extensions/bomzhikhi') -Recurse
    Copy-Item -LiteralPath $cli -Destination (Join-Path $bundle 'tools/moonlight-cli.exe')
    Copy-Item -LiteralPath (Join-Path $runtimeSource 'LICENSE') -Destination (Join-Path $bundle 'licenses/moonlight-LGPL-3.0.txt')
    Copy-Item -LiteralPath $gplLicense -Destination (Join-Path $bundle 'licenses/GPL-3.0.txt')
    Copy-Item -LiteralPath (Join-Path $CliSource 'LICENSE') -Destination (Join-Path $bundle 'licenses/moonlight-installer-MIT.txt')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'PTB-README.ru.md') -Destination (Join-Path $bundle 'README.md')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'use-ptb.ps1') -Destination (Join-Path $bundle 'use-ptb.ps1')
    foreach ($launcher in 'Repair.cmd', 'Open-with-Bomzhikhi.cmd') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $launcher) -Destination $bundle
    }
    & (Join-Path $PSScriptRoot 'launcher/build.ps1') -OutputPath (Join-Path $bundle 'Bomzhikhi.PTB.exe')
    $sources = Join-Path $bundle 'sources'
    Copy-Item -Recurse -LiteralPath (Join-Path $PSScriptRoot 'launcher') -Destination $sources
    Invoke-Git $runtimeSource @('archive', '--format=zip', "--output=$(Join-Path $sources 'moonlight-upstream.zip')", 'HEAD')
    Invoke-Git $runtimeSource @('diff', '--binary', "--output=$(Join-Path $sources 'moonlight-runtime.patch')", 'HEAD', '--')
    Invoke-Git $CliSource @('archive', '--format=zip', "--output=$(Join-Path $sources 'moonlight-installer.zip')", 'HEAD')
    Copy-Item -LiteralPath $patch -Destination (Join-Path $sources 'ptb-runtime.patch')
    $provenance = @"
Bomzhikhi extension $($manifest.version), Windows bundle revision ${Revision}: https://github.com/Le-Who/Bomzhikhi
Moonlight runtime (LGPL-3.0-or-later): https://github.com/moonlight-mod/moonlight/tree/$runtimeCommit
  The bundled runtime is a local build. The upstream source archive and the complete local diff are in sources/.
Moonlight CLI ($cliVersion, MIT): https://github.com/moonlight-mod/moonlight-installer/tree/$cliCommit
  The bundled executable was built from the upstream CLI. Runtime and CLI dependencies are listed in their lockfiles.
GNU General Public License v3, incorporated by the LGPL: https://www.gnu.org/licenses/gpl-3.0.html
Moonlight installation and removal guidance: https://moonlight-mod.github.io/using/install/
"@
    [IO.File]::WriteAllText((Join-Path $bundle 'SOURCES.txt'), $provenance, [Text.UTF8Encoding]::new($false))
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($bundle, $output, [IO.Compression.CompressionLevel]::Optimal, $false)
    Write-Output $output
} finally {
    $resolvedBundle = (Resolve-Path -LiteralPath $bundle).Path
    if ([IO.Path]::GetFileName($resolvedBundle) -match '^bomzhikhi-ptb-pack-[a-f0-9]{32}$' -and
        [IO.Path]::GetDirectoryName($resolvedBundle).TrimEnd('\') -eq $tempRoot.TrimEnd('\')) {
        Remove-Item -LiteralPath $resolvedBundle -Recurse -Force
    }
}
