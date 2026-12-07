[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string] $Setup,
    [string] $PreviousSetup,
    [string] $OfficialExe = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/app-1.0.1236/DiscordPTB.exe'),
    [string] $OriginalAsar = (Join-Path $env:LOCALAPPDATA 'BomzhikhiPTB/backup/1.0.1236/app.asar')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($PSVersionTable.PSEdition -ne 'Desktop') {
    throw 'Run this fixture in Windows PowerShell 5.1.'
}

$setupPath = (Resolve-Path -LiteralPath $Setup).Path
$previousPath = if ($PreviousSetup) { (Resolve-Path -LiteralPath $PreviousSetup).Path }
$sourceBuild = Split-Path -Parent $OfficialExe
$sourceInfo = Join-Path $sourceBuild 'resources/build_info.json'
$build = Get-Content -Raw -LiteralPath $sourceInfo | ConvertFrom-Json
if ($build.releaseChannel -ne 'ptb' -or $build.version -notmatch '^\d+\.\d+\.\d+$') {
    throw 'The fixture requires genuine Discord PTB build metadata.'
}
$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path
$fixture = Join-Path $temp ('bomzhikhi-ptb-setup-' + [guid]::NewGuid().ToString('N'))
$savedEnvironment = @{}
foreach ($name in 'LOCALAPPDATA','APPDATA','TEMP','TMP') {
    $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

function Assert-QA([bool] $Condition, [string] $Message) {
    if (-not $Condition) { throw "Setup fixture failed: $Message" }
}

function Get-Hash([string] $Path) {
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}

function Get-ManagedFingerprint([string[]] $Files) {
    return (@($Files | ForEach-Object { Get-Hash $_ }) -join '|')
}

function Invoke-SetupWorker([string] $Path) {
    $assembly = [Reflection.Assembly]::LoadFile($Path)
    $worker = $assembly.GetType('BomzhikhiSetup.Program', $true).GetMethod(
        'Install', [Reflection.BindingFlags]'Static,NonPublic')
    Assert-QA ($null -ne $worker -and $worker.GetParameters().Length -eq 0) 'compiled Setup has no expected entry point'
    return $worker.Invoke($null, @())
}

try {
    $env:LOCALAPPDATA = Join-Path $fixture 'local'
    $env:APPDATA = Join-Path $fixture 'roaming'
    $env:TEMP = Join-Path $fixture 'temp'
    $env:TMP = $env:TEMP
    $ptb = Join-Path $env:LOCALAPPDATA 'DiscordPTB'
    $app = Join-Path $ptb "app-$($build.version)"
    $resources = Join-Path $app 'resources'
    $profile = Join-Path $env:APPDATA 'discordptb/Local Storage/preferences.fixture'
    $menu = Join-Path $env:APPDATA 'Microsoft/Windows/Start Menu/Programs'
    $utf8 = [Text.UTF8Encoding]::new($false)
    New-Item -ItemType Directory -Path $resources, $env:TEMP, $menu,
        (Join-Path $ptb 'install-state'), (Split-Path -Parent $profile) | Out-Null
    $exe = Join-Path $app 'DiscordPTB.exe'
    $asar = Join-Path $resources 'app.asar'
    Copy-Item -LiteralPath $OfficialExe -Destination $exe
    Copy-Item -LiteralPath $sourceInfo -Destination (Join-Path $resources 'build_info.json')
    Copy-Item -LiteralPath $OriginalAsar -Destination $asar
    [IO.File]::WriteAllText((Join-Path $ptb 'install-state/app.toml'), ('current = "{0}"' -f $build.version), $utf8)
    [IO.File]::WriteAllText($profile, 'bomzhikhi:favorite-role-fixture', $utf8)
    $originalHash = Get-Hash $asar
    $signature = Get-AuthenticodeSignature -LiteralPath $exe
    Assert-QA ($signature.Status -eq 'Valid' -and $signature.SignerCertificate.Subject -match '^CN=Discord Inc\.,') 'fixture executable is not genuinely signed'
    $shell = New-Object -ComObject WScript.Shell
    $otherShortcut = Join-Path $menu 'Fixture unrelated shortcut.lnk'
    $other = $shell.CreateShortcut($otherShortcut)
    $other.TargetPath = Join-Path $env:SystemRoot 'notepad.exe'
    $other.Save()
    $otherHash = Get-Hash $otherShortcut

    # Exercise the production assembly's same worker used by the WinForms install button.
    # There is no public silent mode, application launch, signature override or authorization mock.
    $first = Invoke-SetupWorker $(if ($previousPath) { $previousPath } else { $setupPath })
    Assert-QA $first.Succeeded ("install failed: " + $first.Message + ' ' + $first.Details)

    $root = Join-Path $env:LOCALAPPDATA 'BomzhikhiPTBPortable'
    $receipt = Join-Path $root 'managed.json'
    $state = Get-Content -Raw -LiteralPath $receipt | ConvertFrom-Json
    $slot = $state.slot
    $launcher = Join-Path $root 'launcher/Bomzhikhi.PTB.exe'
    $remover = Join-Path $root 'launcher/use-ptb.ps1'
    $configPath = Join-Path $env:APPDATA 'moonlight-mod/ptb.json'
    $extension = Join-Path $slot 'extensions/bomzhikhi/manifest.json'
    $shortcut = Join-Path $menu 'Discord PTB с Бомжихами.lnk'
    $savedAsar = Join-Path $resources '_app.asar'
    Assert-QA ($state.discordExe -eq $exe -and $state.originalHash -eq $originalHash) 'receipt does not describe the fixture build'
    Assert-QA ((Split-Path -Parent $slot) -eq $root) 'payload was not installed under the permanent per-user root'
    Assert-QA ((Test-Path -LiteralPath $launcher -PathType Leaf) -and (Test-Path -LiteralPath $remover -PathType Leaf)) 'the durable launcher or remover is missing'
    Assert-QA (Test-Path -LiteralPath $shortcut -PathType Leaf) 'missing launcher shortcut'
    Assert-QA ($shell.CreateShortcut($shortcut).TargetPath -eq $launcher) 'shortcut does not target the durable launcher'
    Assert-QA ((Get-Hash $savedAsar) -eq $originalHash -and -not (Test-Path -LiteralPath $asar)) 'the stock archive was not preserved by Moonlight'
    $config = Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json
    $manifest = Get-Content -Raw -LiteralPath $extension | ConvertFrom-Json
    Assert-QA ($manifest.id -eq 'bomzhikhi' -and $config.extensions.bomzhikhi -and
        (@($config.devSearchPaths) -contains (Join-Path $slot 'extensions'))) 'installed extension or local path is wrong'
    Write-Output 'PASS setup worker installed the managed package and Start-menu launcher'

    if ($previousPath) {
        $stockAndProfile = @($profile, $otherShortcut, $savedAsar,
            (Join-Path $resources 'app/injector.js'), (Join-Path $resources 'app/package.json'))
        $beforeUpgrade = Get-ManagedFingerprint $stockAndProfile
        $previousVersion = [version] $manifest.version
        $upgrade = Invoke-SetupWorker $setupPath
        Assert-QA $upgrade.Succeeded ("upgrade failed: " + $upgrade.Message + ' ' + $upgrade.Details)
        $manifest = Get-Content -Raw -LiteralPath $extension | ConvertFrom-Json
        Assert-QA (([version] $manifest.version) -gt $previousVersion) 'existing extension did not receive the bundled version'
        Assert-QA ($manifest.settings.automaticPluginUpdates.default -eq $true) 'bundled extension does not expose update preferences'
        $upgradedConfig = Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json
        Assert-QA ($upgradedConfig.extensions.bomzhikhi.config.ptbLauncherUpdates -eq $true) 'upgrade did not expose launcher-managed updates'
        if ($config.extensions.bomzhikhi -is [bool]) {
            $config.extensions.bomzhikhi = [pscustomobject]@{enabled=$config.extensions.bomzhikhi}
        }
        $expectedExtension = $config.extensions.bomzhikhi
        if (-not $expectedExtension.PSObject.Properties['config']) {
            $expectedExtension | Add-Member -NotePropertyName config -NotePropertyValue ([pscustomobject]@{})
        }
        if ($expectedExtension.config.PSObject.Properties['ptbLauncherUpdates']) {
            $expectedExtension.config.ptbLauncherUpdates = $true
        } else {
            $expectedExtension.config | Add-Member -NotePropertyName ptbLauncherUpdates -NotePropertyValue $true
        }
        Assert-QA ((ConvertTo-Json -Depth 10 -InputObject $upgradedConfig) -ceq (ConvertTo-Json -Depth 10 -InputObject $config)) 'upgrade changed settings beyond the launcher marker'
        Assert-QA ((Get-ManagedFingerprint $stockAndProfile) -ceq $beforeUpgrade) 'upgrading changed the PTB bootstrap or user data'
        Assert-QA ((Get-Content -Raw -LiteralPath $remover).Contains('Update-ManagedPtbPlugin')) 'upgrade did not replace the durable launch script'
        Write-Output 'PASS existing setup upgraded the bundled extension and sidecar without reinstalling or changing profile data'
    } else {
        Assert-QA ($config.extensions.bomzhikhi.config.ptbLauncherUpdates -eq $true) 'setup did not expose launcher-managed updates'
    }

    $tracked = @($receipt, $configPath, $profile, $otherShortcut, $shortcut, $savedAsar,
        (Join-Path $resources 'app/injector.js'), (Join-Path $resources 'app/package.json')) +
        @(Get-ChildItem -File -Recurse -LiteralPath $slot, (Join-Path $root 'launcher') | Select-Object -ExpandProperty FullName)
    $before = Get-ManagedFingerprint $tracked
    $repeat = Invoke-SetupWorker $setupPath
    Assert-QA $repeat.Succeeded ('repeat setup did not finish: ' + $repeat.Message + ' ' + $repeat.Details)
    Assert-QA ((Get-ManagedFingerprint $tracked) -ceq $before) 'repeat install modified the existing files'
    Assert-QA (-not (Test-Path -LiteralPath $asar)) 'repeat install changed the bootstrap state'
    Write-Output 'PASS repeat setup leaves the existing package unchanged'

    & $remover -Action Remove
    Assert-QA ((Get-Hash $asar) -eq $originalHash -and -not (Test-Path -LiteralPath $savedAsar) -and
        -not (Test-Path -LiteralPath (Join-Path $resources 'app'))) 'durable remover did not restore the original build'
    foreach ($path in $shortcut, $receipt, $slot, $launcher, $remover, $configPath) {
        Assert-QA (-not (Test-Path -LiteralPath $path)) "managed item was not removed: $path"
    }
    Assert-QA ((Get-Hash $otherShortcut) -eq $otherHash -and (Get-Content -Raw -LiteralPath $profile) -ceq
        'bomzhikhi:favorite-role-fixture') 'removal changed unrelated shortcuts or profile data'
    Write-Output 'PASS durable remover restored verified app.asar and kept unrelated user data'
} finally {
    foreach ($name in $savedEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process')
    }
    if (Test-Path -LiteralPath $fixture) {
        $resolved = (Resolve-Path -LiteralPath $fixture).Path
        if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $temp.TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^bomzhikhi-ptb-setup-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
