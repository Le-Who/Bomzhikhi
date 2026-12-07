[CmdletBinding()]
param([string] $Package)

$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Run this fixture from PowerShell 7.' }

$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path
$fixture = Join-Path $temp ('bomzhikhi-ptb-launcher-' + [guid]::NewGuid().ToString('N'))
$originalModulePath = $env:PSModulePath
$repo = Split-Path -Parent $PSScriptRoot
$proof = Join-Path $fixture 'proof.json'

function Invoke-LauncherProbe([Diagnostics.ProcessStartInfo] $Start, [string] $Action) {
    if (Test-Path -LiteralPath $proof) { Remove-Item -LiteralPath $proof }
    $process = [Diagnostics.Process]::Start($Start)
    try {
        $visible = $false
        $deadline = [DateTime]::UtcNow.AddSeconds(12)
        while (-not $process.WaitForExit(50) -and [DateTime]::UtcNow -lt $deadline) {
            $process.Refresh()
            $visible = $visible -or $process.MainWindowHandle -ne [IntPtr]::Zero
        }
        if (-not $process.HasExited) { $process.Kill(); throw 'The launch probe timed out.' }
        if ($process.ExitCode -ne 0 -or $visible) { throw 'The launch probe reported an exit failure or displayed a window.' }
        $result = Get-Content -Raw -LiteralPath $proof | ConvertFrom-Json
        if ($result.error) { throw $result.error }
        if ($result.action -ne $Action -or $result.version -ne 5 -or $result.console -ne 0 -or
            $result.hashLength -ne 64 -or $result.signature -ne 'Valid' -or $result.utility -ne 'Microsoft.PowerShell.Utility') {
            throw 'Wrong PowerShell runtime, command modules, or console behavior.'
        }
    } finally { $process.Dispose() }
}

try {
    New-Item -ItemType Directory -Path $fixture | Out-Null
    $exe = Join-Path $fixture 'Bomzhikhi.PTB.exe'
    $manual = 'Repair.cmd', 'Open-with-Bomzhikhi.cmd'
    if ($Package) {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Package).Path)
        try {
            foreach ($file in (@('Bomzhikhi.PTB.exe') + $manual)) {
                $entry = $zip.GetEntry($file)
                if (-not $entry) { throw "Missing archive entry: $file" }
                [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $fixture $file))
            }
        } finally { $zip.Dispose() }
    } else {
        & (Join-Path $repo 'moonlight/launcher/build.ps1') -OutputPath $exe
        foreach ($file in $manual) { Copy-Item -LiteralPath (Join-Path $repo "moonlight/$file") -Destination $fixture }
    }

    # Deliberately use real inbox cmdlets so a PowerShell 7 module path breaks the probe.
    @'
param([string] $Action)
$ErrorActionPreference = 'Stop'
$proof = Join-Path $PSScriptRoot 'proof.json'
try {
    $scriptHash = (Get-FileHash -LiteralPath $PSCommandPath).Hash
    $signature = Get-AuthenticodeSignature -LiteralPath (Join-Path $PSHOME 'powershell.exe')
    Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class LaunchProbe { [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow(); }'
    $result = [ordered]@{
        error = $null; action = $Action; version = $PSVersionTable.PSVersion.Major
        console = [LaunchProbe]::GetConsoleWindow().ToInt64(); hashLength = $scriptHash.Length
        signature = $signature.Status.ToString(); utility = (Get-Command Get-FileHash).Source
    }
    [IO.File]::WriteAllText($proof, ($result | ConvertTo-Json))
    Start-Sleep -Milliseconds 400
} catch {
    $message = $_.Exception.Message.Replace('\', '\\').Replace('"', '\"').Replace("`r", ' ').Replace("`n", ' ')
    [IO.File]::WriteAllText($proof, '{"error":"' + $message + '"}')
}
'@ | Set-Content -LiteralPath (Join-Path $fixture 'use-ptb.ps1') -Encoding ascii

    $path = Join-Path $fixture 'Discord PTB fixture.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($path)
    $link.TargetPath = $exe
    $link.WorkingDirectory = $fixture
    $link.Save()
    $inbox = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell/v1.0/Modules'
    $env:PSModulePath = (Join-Path $PSHOME 'Modules') + ';' + $inbox
    $start = [Diagnostics.ProcessStartInfo]@{FileName = $path; UseShellExecute = $true}
    Invoke-LauncherProbe $start 'Open'
    Write-Output 'PASS shortcut: inbox modules, signed executable check, no console or launcher window'

    foreach ($file in $manual) {
        $command = Join-Path $fixture $file
        $start = [Diagnostics.ProcessStartInfo]@{
            FileName = $env:ComSpec; Arguments = '/d /c ""' + $command + '" < nul"'
            UseShellExecute = $false; CreateNoWindow = $true
        }
        $action = if ($file -eq 'Repair.cmd') { 'Repair' } else { 'Open' }
        Invoke-LauncherProbe $start $action
        Write-Output "PASS $file from PowerShell 7: inbox modules and fixed $action action"
    }
} finally {
    $env:PSModulePath = $originalModulePath
    if (Test-Path -LiteralPath $fixture) {
        $resolved = (Resolve-Path -LiteralPath $fixture).Path
        if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $temp.TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^bomzhikhi-ptb-launcher-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
