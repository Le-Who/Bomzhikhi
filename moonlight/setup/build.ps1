[CmdletBinding()]
param(
    [string] $Package
)

$ErrorActionPreference = 'Stop'
$moonlight = Split-Path -Parent $PSScriptRoot
if (-not $Package) {
    $version = (Get-Content -Raw -LiteralPath (Join-Path $moonlight 'version.txt')).Trim()
    $Package = Join-Path (Split-Path -Parent $moonlight) "dist/Bomzhikhi-PTB-$version-r3-Windows.zip"
}
$packageFile = Get-Item -LiteralPath $Package
if ($packageFile.PSIsContainer -or $packageFile.Name -notmatch '^Bomzhikhi-PTB-\d+\.\d+\.\d+-r\d+-Windows\.zip$') {
    throw 'Choose an existing Windows PTB package made by moonlight/package-ptb.ps1.'
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($packageFile.FullName)
try {
    foreach ($file in 'use-ptb.ps1', 'Bomzhikhi.PTB.exe', 'tools/moonlight-cli.exe', 'runtime/injector.js',
        'extensions/bomzhikhi/manifest.json', 'SOURCES.txt', 'licenses/GPL-3.0.txt', 'sources/moonlight-upstream.zip') {
        if (-not $zip.GetEntry($file)) { throw "The portable package is missing $file." }
    }
} finally { $zip.Dispose() }

$framework = Join-Path $env:WINDIR 'Microsoft.NET'
$compiler = Join-Path $framework 'Framework64/v4.0.30319/csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    $compiler = Join-Path $framework 'Framework/v4.0.30319/csc.exe'
}
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'The Windows .NET Framework C# compiler was not found.' }

$output = Join-Path $packageFile.DirectoryName ($packageFile.BaseName + '-Setup.exe')
if (Test-Path -LiteralPath $output) { throw "Output already exists: $output" }
$program = Join-Path $PSScriptRoot 'Program.cs'
$buildScript = Join-Path $PSScriptRoot 'build.ps1'
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 /reference:System.Windows.Forms.dll `
    /reference:System.Drawing.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
    "/resource:$($packageFile.FullName),Bomzhikhi.PTB.Package" "/resource:$program,Bomzhikhi.PTB.Setup.Program.cs" `
    "/resource:$buildScript,Bomzhikhi.PTB.Setup.build.ps1" "/out:$output" $program
if ($LASTEXITCODE -ne 0) { throw "Setup compilation failed (exit $LASTEXITCODE)." }
Write-Output $output
