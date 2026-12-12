[CmdletBinding()]
param(
    [string] $PreviousPackage = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/packages/DiscordPTB-1.0.1197-full.nupkg'),
    [string] $CurrentExe = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/app-1.0.1236/DiscordPTB.exe'),
    [string] $CurrentAsar = (Join-Path $env:LOCALAPPDATA 'BomzhikhiPTB/backup/1.0.1236/app.asar'),
    [string] $OfficialLauncher = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/DiscordPTB.exe'),
    [string] $StageRoot = (Join-Path $env:LOCALAPPDATA 'BomzhikhiPTB')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = Split-Path -Parent $PSScriptRoot
$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path
$fixture = Join-Path $temp ('bomzhikhi-ptb-repair-' + [guid]::NewGuid().ToString('N'))
$savedLocal = $env:LOCALAPPDATA
$savedRoaming = $env:APPDATA
$utf8 = [Text.UTF8Encoding]::new($false)
$buildInfo = Join-Path (Split-Path -Parent $CurrentExe) 'resources/build_info.json'
$cli = Join-Path $StageRoot 'tools/bin/moonlight-cli.exe'
$runtime = Join-Path $StageRoot 'runtime'
$extension = Join-Path $repo 'dist/moonlight/bomzhikhi'
foreach ($path in $PreviousPackage, $CurrentExe, $CurrentAsar, $OfficialLauncher, $buildInfo, $cli, $runtime, $extension) {
    if (-not (Test-Path -LiteralPath $path)) { throw "Missing fixture input: $path" }
}

function Assert-QA([bool] $Condition, [string] $Message) {
    if (-not $Condition) { throw "PTB repair fixture failed: $Message" }
}

function Get-Fingerprints([string[]] $Paths) {
    foreach ($file in $Paths) {
        if (Test-Path -LiteralPath $file -PathType Leaf) {
            (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
        } else { '<missing>' }
    }
}

function Start-Process([string] $FilePath) {
    # Only record launch requests. No test launches a Discord executable.
    $launched.Add([IO.Path]::GetFullPath($FilePath))
}

function Get-Process([string[]] $Name) {
    # Only the copied builds belong to this fixture. None are running.
}

function New-Build([string] $Target, [string] $Template) {
    New-Item -ItemType Directory -Path (Join-Path $Target 'resources') | Out-Null
    New-Item -ItemType HardLink -Path (Join-Path $Target 'DiscordPTB.exe') `
        -Target (Join-Path $Template 'DiscordPTB.exe') | Out-Null
    Copy-Item -LiteralPath (Join-Path $Template 'resources/build_info.json') -Destination (Join-Path $Target 'resources')
    Copy-Item -LiteralPath (Join-Path $Template 'resources/app.asar') -Destination (Join-Path $Target 'resources')
}

function Set-Selection([string] $DiscordRoot, [string] $Next, [string] $Current = '', [switch] $Selected) {
    $stateDir = Join-Path $DiscordRoot 'install-state'
    New-Item -ItemType Directory -Force -Path $stateDir | Out-Null
    $lines = @()
    if ($Current) { $lines += "current = `"$Current`"" }
    $lines += "next = `"$Next`""
    [IO.File]::WriteAllLines((Join-Path $stateDir 'app.toml'), $lines, $utf8)
    if ($Selected) {
        $selectedBuild = Join-Path $DiscordRoot "app-$Next"
        [IO.File]::AppendAllText((Join-Path $DiscordRoot 'updater_launcher.log'),
            "selected $selectedBuild from install-state: install-state newer`r`n", $utf8)
    }
}

function New-Case([string] $Name, [switch] $AutoInstall) {
    $root = Join-Path $fixture $Name
    $env:LOCALAPPDATA = Join-Path $root 'Local'
    $env:APPDATA = Join-Path $root 'Roaming'
    $discordRoot = Join-Path $env:LOCALAPPDATA 'DiscordPTB'
    $previous = Join-Path $discordRoot "app-$previousVersion"
    $current = Join-Path $discordRoot "app-$currentVersion"
    New-Build $previous $previousTemplate
    New-Build $current $currentTemplate
    New-Item -ItemType HardLink -Path (Join-Path $discordRoot 'DiscordPTB.exe') `
        -Target (Join-Path $fixture 'launcher.exe') | Out-Null
    Set-Selection $discordRoot $previousVersion -Selected
    $profile = Join-Path $env:APPDATA 'discordptb/Local Storage/preference-fixture.txt'
    New-Item -ItemType Directory -Path (Split-Path -Parent $profile) | Out-Null
    [IO.File]::WriteAllText($profile, 'bomzhikhi:favorite-role-fixture', $utf8)
    $previousExe = Join-Path $previous 'DiscordPTB.exe'
    if ($AutoInstall) { & $installer -Action Install | Out-Null }
    else { & $installer -Action Install -DiscordExe $previousExe | Out-Null }
    $managedRoot = Join-Path $env:LOCALAPPDATA 'BomzhikhiPTBPortable'
    $payload = (Get-ChildItem -Directory -Filter 'payload-*' -LiteralPath $managedRoot).FullName
    $config = Join-Path $env:APPDATA 'moonlight-mod/ptb.json'
    # Release routing has its own mock feed in ptb-release-open.qa.ps1.
    $preferences = [IO.File]::ReadAllText($config) | ConvertFrom-Json
    $preferences.extensions.bomzhikhi.config | Add-Member -NotePropertyName automaticPluginUpdates -NotePropertyValue $false
    [IO.File]::WriteAllText($config, ($preferences | ConvertTo-Json -Depth 10), $utf8)
    $managed = Join-Path $managedRoot 'managed.json'
    $menu = Join-Path $env:APPDATA 'Microsoft/Windows/Start Menu/Programs'
    $shortcut = @(Get-ChildItem -LiteralPath $menu -Filter '*.lnk' -File)
    Assert-QA ($shortcut.Count -eq 1 -and $shortcut[0].BaseName.StartsWith('Discord PTB ')) 'install did not register the scoped Start-menu shortcut'
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($shortcut[0].FullName)
    $launcher = Join-Path $managedRoot 'launcher/Bomzhikhi.PTB.exe'
    $launcherScript = Join-Path $managedRoot 'launcher/use-ptb.ps1'
    $receipt = Join-Path $managedRoot 'launcher/shortcut.json'
    Assert-QA ($link.TargetPath -eq $launcher -and -not $link.Arguments) 'shortcut target is not the persistent console-free launcher'
    Assert-QA ($link.IconLocation.Split(',')[0].Trim() -eq (Join-Path $discordRoot 'DiscordPTB.exe')) 'shortcut is not using the Discord icon'
    Assert-QA ((Get-Fingerprints $launcher) -ceq (Get-Fingerprints (Join-Path $bundle 'Bomzhikhi.PTB.exe'))) 'registered launcher differs from bundle'
    Assert-QA ((Get-Fingerprints $launcherScript) -ceq (Get-Fingerprints $installer)) 'registered launcher script differs from bundle'
    $settings = @($config, $profile, $shortcut[0].FullName, $launcher, $launcherScript, $receipt) +
        @(Get-ChildItem -File -Recurse -LiteralPath $payload | Select-Object -ExpandProperty FullName)
    $tracked = @($managed) + $settings
    foreach ($build in $previous, $current) {
        foreach ($part in 'app.asar', '_app.asar', 'app/injector.js', 'app/package.json') {
            $tracked += (Join-Path $build "resources/$part")
        }
    }
    [pscustomobject] @{
        Name = $Name; Root = $root; Discord = $discordRoot; Installed = $previous; Replacement = $current
        Settings = $settings; Tracked = $tracked; Profile = $profile; Shortcut = $shortcut[0].FullName; Launcher = $launcher
    }
}

function Assert-Refused($Case, [string] $Action = 'Repair') {
    $before = (Get-Fingerprints $Case.Tracked) -join '|'
    $launched.Clear()
    $failed = $false
    try { & $installer -Action $Action | Out-Null } catch { $failed = $true }
    Assert-QA $failed "$($Case.Name) should stop before changing a build"
    Assert-QA (((Get-Fingerprints $Case.Tracked) -join '|') -ceq $before) "$($Case.Name) changed a file on refusal"
    Assert-QA ($launched.Count -eq 0) "$($Case.Name) asked Windows to launch Discord after refusal"
}

function Assert-PendingHandoff($Case) {
    Assert-Refused $Case
    $before = (Get-Fingerprints $Case.Tracked) -join '|'
    & $installer -Action Open | Out-Null
    Assert-QA ($launched.Count -eq 1 -and $launched[0] -eq (Join-Path $Case.Discord 'DiscordPTB.exe')) 'pending update was not handed off to the official launcher'
    Assert-QA (((Get-Fingerprints $Case.Tracked) -join '|') -ceq $before) 'launch request modified the pending build or profile'
}

try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $previousTemplate = Join-Path $fixture 'old-source'
    $currentTemplate = Join-Path $fixture 'new-source'
    New-Item -ItemType Directory -Path (Join-Path $previousTemplate 'resources'), (Join-Path $currentTemplate 'resources') | Out-Null
    $archive = [IO.Compression.ZipFile]::OpenRead($PreviousPackage)
    try {
        foreach ($file in 'DiscordPTB.exe', 'resources/build_info.json', 'resources/app.asar') {
            $entry = $archive.GetEntry("lib/net45/$file")
            if (-not $entry) { throw "Previous package has no $file" }
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $previousTemplate $file))
        }
    } finally { $archive.Dispose() }
    Copy-Item -LiteralPath $CurrentExe -Destination (Join-Path $currentTemplate 'DiscordPTB.exe')
    Copy-Item -LiteralPath $buildInfo -Destination (Join-Path $currentTemplate 'resources/build_info.json')
    Copy-Item -LiteralPath $CurrentAsar -Destination (Join-Path $currentTemplate 'resources/app.asar')
    Copy-Item -LiteralPath $OfficialLauncher -Destination (Join-Path $fixture 'launcher.exe')
    $previousVersion = (Get-Content -Raw -LiteralPath (Join-Path $previousTemplate 'resources/build_info.json') | ConvertFrom-Json).version
    $currentVersion = (Get-Content -Raw -LiteralPath (Join-Path $currentTemplate 'resources/build_info.json') | ConvertFrom-Json).version
    Assert-QA (([version] $previousVersion) -lt ([version] $currentVersion)) 'fixture versions must be ordered'
    $currentHash = (Get-Fingerprints (Join-Path $currentTemplate 'resources/app.asar'))
    $previousHash = (Get-Fingerprints (Join-Path $previousTemplate 'resources/app.asar'))

    $bundle = Join-Path $fixture 'bundle'
    New-Item -ItemType Directory -Path (Join-Path $bundle 'tools'), (Join-Path $bundle 'extensions') | Out-Null
    $installer = Join-Path $bundle 'use-ptb.ps1'
    Copy-Item -LiteralPath (Join-Path $repo 'moonlight/use-ptb.ps1') -Destination $installer
    & (Join-Path $repo 'moonlight/launcher/build.ps1') -OutputPath (Join-Path $bundle 'Bomzhikhi.PTB.exe')
    Copy-Item -LiteralPath $cli -Destination (Join-Path $bundle 'tools/moonlight-cli.exe')
    Copy-Item -Recurse -LiteralPath $extension -Destination (Join-Path $bundle 'extensions/bomzhikhi')
    Copy-Item -Recurse -LiteralPath $runtime -Destination (Join-Path $bundle 'runtime')
    $launched = [Collections.Generic.List[string]]::new()

    $same = New-Case 'same-version' -AutoInstall
    Assert-QA ((Get-Fingerprints (Join-Path $same.Installed 'resources/_app.asar')) -ceq $previousHash -and
        (Get-Fingerprints (Join-Path $same.Replacement 'resources/app.asar')) -ceq $currentHash) 'default install selected a staged higher build'
    $before = (Get-Fingerprints $same.Tracked) -join '|'
    & $installer -Action Repair | Out-Null
    & $installer -Action Open | Out-Null
    Assert-QA ($launched.Count -eq 1 -and $launched[0] -eq (Join-Path $same.Discord 'DiscordPTB.exe')) 'Open must choose the official root launcher on a successful check'
    Assert-QA (((Get-Fingerprints $same.Tracked) -join '|') -ceq $before) 'same-version repair or launch changed files'
    Write-Output 'PASS same selected version and official launcher routing'

    # The durable script was replaced, but the launcher receipt still records the previous hash.
    $receipt = Join-Path (Split-Path -Parent $same.Launcher) 'shortcut.json'
    $stale = [IO.File]::ReadAllText($receipt) | ConvertFrom-Json
    $stale.ScriptHash = '0' * 64
    [IO.File]::WriteAllText($receipt, ($stale | ConvertTo-Json), $utf8)
    & $installer -Action Shortcut | Out-Null
    Assert-QA (([IO.File]::ReadAllText($receipt) | ConvertFrom-Json).ScriptHash -eq
        (Get-FileHash -LiteralPath $installer).Hash) 'shortcut retry did not repair its stale receipt'
    [IO.File]::AppendAllText((Join-Path (Split-Path -Parent $receipt) 'use-ptb.ps1'), '# local edit', $utf8)
    Assert-Refused $same Shortcut
    Write-Output 'PASS shortcut retry recognizes exact package bytes and preserves a local edit'

    foreach ($keepOld in $true, $false) {
        $case = New-Case "upgrade-keep-old-$keepOld"
        if (-not $keepOld) {
            Move-Item -LiteralPath $case.Installed -Destination (Join-Path $case.Root 'retired-discord-build')
        }
        Set-Selection $case.Discord $currentVersion -Selected
        $settingsBefore = (Get-Fingerprints $case.Settings) -join '|'
        & $installer -Action Repair | Out-Null
        Assert-QA ((Get-Fingerprints (Join-Path $case.Replacement 'resources/_app.asar')) -ceq $currentHash) 'repair did not select the new build'
        Assert-QA (((Get-Fingerprints $case.Settings) -join '|') -ceq $settingsBefore) 'repair changed configuration, payload, or profile'
        & $installer -Action Remove | Out-Null
        Assert-QA ((Get-Fingerprints (Join-Path $case.Replacement 'resources/app.asar')) -ceq $currentHash) 'remove did not restore the original archive of the new build'
        Assert-QA (-not (Test-Path -LiteralPath (Join-Path $case.Replacement 'resources/app'))) 'remove left the new build bootstrap'
        if ($keepOld) {
            Assert-QA ((Get-Fingerprints (Join-Path $case.Installed 'resources/app.asar')) -ceq $previousHash) 'old archive was not restored'
        }
        Assert-QA (-not (Test-Path -LiteralPath $case.Shortcut) -and -not (Test-Path -LiteralPath $case.Launcher)) 'remove left the current-user shortcut or launcher'
        Assert-QA ((Get-Content -Raw -LiteralPath $case.Profile) -ceq 'bomzhikhi:favorite-role-fixture') 'remove changed profile preferences'
        Write-Output "PASS upgrade then rollback (old build present: $keepOld)"
    }

    $pending = New-Case 'pending-upgrade'
    Set-Selection $pending.Discord $currentVersion -Current $previousVersion
    Assert-PendingHandoff $pending
    Set-Selection $pending.Discord $currentVersion
    Assert-PendingHandoff $pending
    Write-Output 'PASS pending or unconfirmed vendor update hands off only from Open and leaves the installation untouched'

    $incomplete = New-Case 'incomplete-build'
    Set-Selection $incomplete.Discord $currentVersion -Selected
    $candidateArchive = Join-Path $incomplete.Replacement 'resources/app.asar'
    Move-Item -LiteralPath $candidateArchive -Destination (Join-Path $incomplete.Root 'unfinished.asar')
    Assert-Refused $incomplete
    [IO.File]::WriteAllText($candidateArchive, 'truncated archive fixture', $utf8)
    Assert-Refused $incomplete
    Write-Output 'PASS missing or truncated selected archive leaves the installation untouched'

    $foreign = New-Case 'foreign-bootstrap'
    Set-Selection $foreign.Discord $currentVersion -Selected
    $boot = Join-Path $foreign.Replacement 'resources/app'
    New-Item -ItemType Directory -Path $boot | Out-Null
    [IO.File]::WriteAllText((Join-Path $boot 'injector.js'), 'foreign bootstrap fixture', $utf8)
    Assert-Refused $foreign
    Assert-Refused $foreign Open
    Write-Output 'PASS foreign bootstrap leaves the installation untouched'

    $launcherPath = Join-Path $foreign.Discord 'DiscordPTB.exe'
    Move-Item -LiteralPath $launcherPath -Destination (Join-Path $foreign.Root 'signed-launcher.exe')
    [IO.File]::WriteAllText($launcherPath, 'unsigned launcher fixture', $utf8)
    Set-Selection $foreign.Discord $currentVersion -Current $previousVersion
    Assert-Refused $foreign Open
    Write-Output 'PASS unsigned launcher is refused before vendor handoff'
} finally {
    $env:LOCALAPPDATA = $savedLocal
    $env:APPDATA = $savedRoaming
    if (Test-Path -LiteralPath $fixture) {
        $resolved = (Resolve-Path -LiteralPath $fixture).Path
        if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $temp.TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^bomzhikhi-ptb-repair-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
