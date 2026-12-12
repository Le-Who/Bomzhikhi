[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Install', 'Remove', 'Repair', 'Open', 'Shortcut')]
    [string] $Action,
    [string] $DiscordExe,
    [switch] $CheckForPluginUpdate
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $env:LOCALAPPDATA -or -not $env:APPDATA -or [Environment]::OSVersion.Platform -ne 'Win32NT') {
    throw 'This package is for Discord PTB on Windows.'
}
$ptbRoot = Join-Path $env:LOCALAPPDATA 'DiscordPTB'
$installRoot = Join-Path $env:LOCALAPPDATA 'BomzhikhiPTBPortable'
$statePath = Join-Path $installRoot 'managed.json'
$configPath = Join-Path $env:APPDATA 'moonlight-mod/ptb.json'
$utf8 = [Text.UTF8Encoding]::new($false)
$extensionFlags = [ordered] @{
    common = $true; spacepack = $true; bomzhikhi = $true
    moonbase = $false; noTrack = $false; noHideToken = $false; disableSentry = $false
}

function Set-PtbLauncherUpdateSupport($State) {
    Assert-RepairPayload $State (Get-ManagedSlot $State)
    $config = Read-PtbJson $configPath
    $extension = $config.extensions.bomzhikhi
    if ($extension -is [bool]) {
        $extension = [pscustomobject]@{enabled=$extension}
        $config.extensions.bomzhikhi = $extension
    }
    if (-not $extension.PSObject.Properties['config']) {
        $extension | Add-Member -NotePropertyName config -NotePropertyValue ([pscustomobject]@{})
    } elseif ($null -eq $extension.config) {
        $extension.config = [pscustomobject]@{}
    }
    if ($extension.config -isnot [pscustomobject]) { throw 'The existing PTB extension options are not a JSON object.' }
    if ($extension.config.PSObject.Properties['ptbLauncherUpdates'] -and $extension.config.ptbLauncherUpdates -eq $true) { return }
    $extension.config | Add-Member -NotePropertyName ptbLauncherUpdates -NotePropertyValue $true -Force
    Write-ExistingJson $configPath $config
}

function Assert-RegularItem([string] $Path) {
    if ((Get-Item -LiteralPath $Path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Symbolic links and junctions are not supported: $Path"
    }
}

function Test-PtbRunning([switch] $UpdaterOnly) {
    $names = @('Update','updater_bootstrap','updater_launcher')
    if (-not $UpdaterOnly) { $names += 'DiscordPTB' }
    foreach ($process in Get-Process -Name $names -ErrorAction SilentlyContinue) {
        $path = $process.Path
        if (-not $path) { throw "Could not verify the executable path of $($process.ProcessName). Try again after it exits." }
        if ([IO.Path]::GetFullPath($path).StartsWith("$ptbRoot\", [StringComparison]::OrdinalIgnoreCase)) { return $true }
    }
    return $false
}

function Stop-ForPendingPtb([string] $Message) {
    $exception = [InvalidOperationException]::new($Message)
    $exception.Data['BomzhikhiPtbPending'] = $true
    throw $exception
}

function Assert-PtbStopped {
    if (Test-PtbRunning) {
        throw 'Close Discord PTB completely, including its tray icon. Wait for its updater to exit, then retry.'
    }
}

function Assert-DiscordSignature([string] $Path) {
    Assert-RegularItem $Path
    $signature = Get-AuthenticodeSignature -LiteralPath $Path
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '^CN=Discord Inc\.,') {
        throw 'The DiscordPTB.exe signature is missing or could not be verified.'
    }
}

function Get-PtbBuild([string] $Path) {
    $fullPath = [IO.Path]::GetFullPath($Path)
    $build = Split-Path -Parent $fullPath
    if ((Split-Path -Leaf $fullPath) -ne 'DiscordPTB.exe' -or
        (Split-Path -Leaf $build) -notmatch '^app-\d+\.\d+\.\d+$' -or
        (Split-Path -Parent $build) -ne $ptbRoot) {
        throw 'Choose DiscordPTB.exe directly inside %LOCALAPPDATA%\DiscordPTB\app-<version>.'
    }
    return $build
}

function Get-PtbResources([string] $Path) {
    $build = Get-PtbBuild $Path
    $resources = Join-Path $build 'resources'
    foreach ($item in @($ptbRoot, $build, $resources, $Path)) { Assert-RegularItem $item }
    $info = Read-PtbJson (Join-Path $resources 'build_info.json')
    if ($info.releaseChannel -ne 'ptb' -or "app-$($info.version)" -ne (Split-Path -Leaf $build)) {
        throw 'The selected Discord build is not PTB.'
    }
    Assert-DiscordSignature $Path
    return $resources
}

function Get-ActivePtb {
    Assert-RegularItem $ptbRoot
    $selection = $null
    $selectionLog = Join-Path $ptbRoot 'updater_launcher.log'
    if (Test-Path -LiteralPath $selectionLog -PathType Leaf) {
        Assert-RegularItem $selectionLog
        foreach ($line in Get-Content -Encoding UTF8 -LiteralPath $selectionLog -Tail 40) {
            if ($line -match '^selected (.+) from (?:install-state|RELEASES):') { $selection = $Matches[1] }
        }
    }
    $stateFile = Join-Path $ptbRoot 'install-state/app.toml'
    if (Test-Path -LiteralPath $stateFile -PathType Leaf) {
        Assert-RegularItem (Split-Path -Parent $stateFile)
        Assert-RegularItem $stateFile
        $versions = @{}
        foreach ($line in Get-Content -Encoding UTF8 -LiteralPath $stateFile) {
            if ($line -match '^\s*(current|next)\s*=') {
                if ($line -notmatch '^\s*(current|next)\s*=\s*"(\d+\.\d+\.\d+)"\s*(?:#.*)?$' -or
                    $versions.ContainsKey($Matches[1])) { throw 'Discord PTB installation state is ambiguous.' }
                $versions[$Matches[1]] = $Matches[2]
            }
        }
        if ($versions['current'] -and $versions['next'] -and $versions['current'] -ne $versions['next']) {
            Stop-ForPendingPtb 'Discord PTB has a pending host update. Finish opening the official client, quit it, and retry.'
        }
        $version = if ($versions['current']) { $versions['current'] } else { $versions['next'] }
        if (-not $version) { throw 'Discord PTB installation state has no recognized host version.' }
        $folder = Join-Path $ptbRoot "app-$version"
        return [pscustomobject]@{
            Exe = Join-Path $folder 'DiscordPTB.exe'
            Confirmed = [bool]$versions['current'] -or $selection -eq $folder
        }
    }
    if ($selection) {
        $exe = Join-Path $selection 'DiscordPTB.exe'
        $null = Get-PtbBuild $exe
        return [pscustomobject]@{Exe = $exe; Confirmed = $true}
    }
    $builds = @(Get-ChildItem -LiteralPath $ptbRoot -Directory -Filter 'app-*' |
        Where-Object { $_.Name -match '^app-\d+\.\d+\.\d+$' -and
            (Test-Path -LiteralPath (Join-Path $_.FullName 'DiscordPTB.exe') -PathType Leaf) })
    if ($builds.Count -ne 1) {
        throw 'Could not identify the current PTB build. Open Discord PTB normally, quit it, and retry.'
    }
    return [pscustomobject]@{Exe = Join-Path $builds[0].FullName 'DiscordPTB.exe'; Confirmed = $true}
}

function Invoke-Moonlight([string] $Cli, [string[]] $Arguments) {
    & $Cli @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Moonlight CLI failed (exit $LASTEXITCODE)." }
}

function Get-Sha256([string] $Path) {
    Assert-RegularItem $Path
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
}

function Assert-PtbArchive([string] $Path) {
    Assert-RegularItem $Path
    $stream = [IO.File]::OpenRead($Path)
    $reader = [IO.BinaryReader]::new($stream)
    try {
        # ASAR starts with a size pickle and a header pickle containing the JSON file index.
        $prefix = $reader.ReadBytes(16)
        if ($prefix.Length -ne 16 -or [BitConverter]::ToUInt32($prefix, 0) -ne 4) { throw 'Invalid ASAR header.' }
        $headerSize = [long][BitConverter]::ToUInt32($prefix, 4)
        $pickleSize = [long][BitConverter]::ToUInt32($prefix, 8)
        $jsonSize = [long][BitConverter]::ToUInt32($prefix, 12)
        $contentOffset = $headerSize + 8
        if ($jsonSize -lt 2 -or $jsonSize -gt 16MB -or $jsonSize + 4 -gt $pickleSize -or
            $pickleSize + 4 -gt $headerSize -or $contentOffset -ge $stream.Length) { throw 'Truncated ASAR header.' }
        $index = $utf8.GetString($reader.ReadBytes([int]$jsonSize)) | ConvertFrom-Json
        $package = $index.files.'package.json'
        $packageOffset = [long]$package.offset
        $packageSize = [long]$package.size
        if ($packageOffset -lt 0 -or $packageSize -lt 1 -or $packageOffset -gt $stream.Length - $contentOffset - $packageSize) {
            throw 'Truncated ASAR package entry.'
        }
    } catch {
        throw "The selected PTB app.asar is incomplete or invalid: $Path"
    } finally { $reader.Dispose() }
}

function Get-TreeInventory([string] $Path) {
    Assert-RegularItem $Path
    foreach ($item in Get-ChildItem -Force -LiteralPath $Path | Sort-Object Name) {
        Assert-RegularItem $item.FullName
        if ($item.PSIsContainer) {
            "directory:$($item.FullName)"
            Get-TreeInventory $item.FullName
        } else {
            "file:$($item.FullName):$(Get-Sha256 $item.FullName)"
        }
    }
}

function Read-PtbJson([string] $Path) {
    # Read the BOM-less UTF-8 written by Write-NewJson even on Windows PowerShell 5.1.
    return [IO.File]::ReadAllText($Path) | ConvertFrom-Json
}

function Write-NewJson([string] $Path, $Value) {
    $temp = "$Path.$([guid]::NewGuid().ToString('N')).tmp"
    $bytes = $utf8.GetBytes(($Value | ConvertTo-Json -Depth 30))
    try {
        $stream = [IO.File]::Open($temp, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
        try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
        [IO.File]::Move($temp, $Path)
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
    }
}

function Write-ExistingJson([string] $Path, $Value) {
    $temp = "$Path.$([guid]::NewGuid().ToString('N')).tmp"
    $backup = "$temp.previous"
    Write-NewJson $temp $Value
    $replaced = $false
    try {
        [IO.File]::Replace($temp, $Path, $backup)
        $replaced = $true
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
        if ($replaced -and (Test-Path -LiteralPath $backup)) { Remove-Item -LiteralPath $backup }
    }
}

function Remove-OwnedConfig([string] $Extensions) {
    if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) { return }
    Assert-RegularItem $configPath
    try {
        $config = Read-PtbJson $configPath
        $paths = $config.PSObject.Properties['devSearchPaths']
        if (-not $paths -or -not (@($paths.Value) -contains $Extensions)) { return }
        $remainingPaths = @($paths.Value | Where-Object { $_ -ne $Extensions })
        if ($remainingPaths.Count) { $paths.Value = $remainingPaths }
        else { $config.PSObject.Properties.Remove('devSearchPaths') }

        $configExtensions = $config.PSObject.Properties['extensions']
        if ($configExtensions -and $configExtensions.Value -is [pscustomobject]) {
            foreach ($name in $extensionFlags.Keys) {
                $entry = $configExtensions.Value.PSObject.Properties[$name]
                if ($entry -and $entry.Value -is [bool] -and $entry.Value -eq $extensionFlags[$name]) {
                    $configExtensions.Value.PSObject.Properties.Remove($name)
                } elseif ($entry -and $name -eq 'bomzhikhi' -and $entry.Value -is [pscustomobject]) {
                    $enabled = $entry.Value.PSObject.Properties['enabled']
                    $options = $entry.Value.PSObject.Properties['config']
                    if ($options -and $options.Value -is [pscustomobject] -and $options.Value.PSObject.Properties['ptbLauncherUpdates']) {
                        $options.Value.PSObject.Properties.Remove('ptbLauncherUpdates')
                        $options.Value.PSObject.Properties.Remove('ptbUpdateRequestedAt')
                        if (-not @($options.Value.PSObject.Properties).Count) { $entry.Value.PSObject.Properties.Remove('config') }
                        if (@($entry.Value.PSObject.Properties).Count -eq 1 -and $enabled -and $enabled.Value -eq $true) {
                            $configExtensions.Value.PSObject.Properties.Remove($name)
                            continue
                        }
                    }
                    if ($enabled -and $enabled.Value -eq $true) { $enabled.Value = $false }
                }
            }
            if (-not @($configExtensions.Value.PSObject.Properties).Count) {
                $config.PSObject.Properties.Remove('extensions')
            }
        }
        $repositories = $config.PSObject.Properties['repositories']
        if ($repositories -and $repositories.Value -is [array] -and $repositories.Value.Count -eq 0) {
            $config.PSObject.Properties.Remove('repositories')
        }
        $patchAll = $config.PSObject.Properties['patchAll']
        if ($patchAll -and $patchAll.Value -is [bool] -and -not $patchAll.Value) {
            $config.PSObject.Properties.Remove('patchAll')
        }
        if (@($config.PSObject.Properties).Count) {
            Write-ExistingJson $configPath $config
            Write-Warning "Other Moonlight preferences were preserved: $configPath"
        } else {
            Remove-Item -LiteralPath $configPath
        }
    } catch {
        throw "Could not clean only the managed entries; the configuration was kept: $configPath"
    }
}

function Test-OwnedBootstrap([string] $App, [string] $Slot, $State, [bool] $AllowIncomplete) {
    Assert-RegularItem $App
    $items = @(Get-ChildItem -Force -LiteralPath $App)
    foreach ($item in $items) {
        Assert-RegularItem $item.FullName
        if ($item.PSIsContainer -or $item.Name -notin @('injector.js', 'package.json')) { return $false }
    }
    if (-not $AllowIncomplete -and $items.Count -ne 2) { return $false }
    $injector = Join-Path $App 'injector.js'
    $package = Join-Path $App 'package.json'
    if (Test-Path -LiteralPath $injector) {
        if ($State.injectorHash) {
            if ((Get-Sha256 $injector) -ne $State.injectorHash) { return $false }
        } else {
            $firstLine = Get-Content -Encoding UTF8 -LiteralPath $injector -TotalCount 1
            if ($firstLine -notmatch '^const MOONLIGHT_INJECTOR = (".*");$') { return $false }
            if (($Matches[1] | ConvertFrom-Json) -ne (Join-Path $Slot 'runtime/injector.js').Replace('/', '\')) {
                return $false
            }
        }
    }
    if (Test-Path -LiteralPath $package) {
        if ($State.packageHash) {
            if ((Get-Sha256 $package) -ne $State.packageHash) { return $false }
        } else {
            $info = Read-PtbJson $package
            if (@($info.PSObject.Properties).Count -ne 3 -or $info.name -ne 'discord' -or
                $info.main -ne './injector.js' -or $info.private -ne $true) { return $false }
        }
    }
    return $true
}

function Get-ManagedSlot($State) {
    $slot = [IO.Path]::GetFullPath([string] $State.slot)
    if ([IO.Path]::GetDirectoryName($slot) -ne $installRoot -or
        [IO.Path]::GetFileName($slot) -notmatch '^payload-[a-f0-9]{32}$') {
        throw 'The recorded payload path is invalid.'
    }
    return $slot
}

function Get-ManagedCli($State, [string] $Slot) {
    $cli = Join-Path $Slot 'tools/moonlight-cli.exe'
    Assert-RegularItem $Slot
    Assert-RegularItem (Split-Path -Parent $cli)
    if (@($State.inventory) -cnotcontains "file:${cli}:$(Get-Sha256 $cli)") {
        throw 'The managed Moonlight CLI has changed. No files were removed.'
    }
    return $cli
}

function Get-BuildRecords($State) {
    if ($State.PSObject.Properties['builds']) {
        $records = @($State.builds)
    } else {
        $exeHash = if ($State.PSObject.Properties['exeHash']) { $State.exeHash } else { $null }
        $records = @([pscustomobject]@{
            discordExe = $State.discordExe
            exeHash = $exeHash
            originalHash = $State.originalHash
            injectorHash = $State.injectorHash
            packageHash = $State.packageHash
        })
    }
    $seen = @{}
    foreach ($record in $records) {
        $build = Get-PtbBuild $record.discordExe
        if ($seen.ContainsKey($build)) { throw "Duplicate managed PTB build: $build" }
        $seen[$build] = $true
        $record
    }
}

function Get-BuildStatus($Record, [string] $Slot) {
    $build = Get-PtbBuild $Record.discordExe
    if (Test-Path -LiteralPath $build) {
        $resources = Get-PtbResources $Record.discordExe
        if ($Record.PSObject.Properties['exeHash'] -and $Record.exeHash -and
            (Get-Sha256 $Record.discordExe) -ne $Record.exeHash) {
            throw "The recorded PTB executable has been replaced: $($Record.discordExe)"
        }
        $original = Join-Path $resources 'app.asar'
        $backup = Join-Path $resources '_app.asar'
        $app = Join-Path $resources 'app'
        if (Test-Path -LiteralPath $backup -PathType Leaf) {
            if ((Test-Path -LiteralPath $original) -or (Get-Sha256 $backup) -ne $Record.originalHash -or
                ((Test-Path -LiteralPath $app) -and
                    -not (Test-OwnedBootstrap $app $Slot $Record (-not $Record.injectorHash))) -or
                (-not (Test-Path -LiteralPath $app) -and $Record.injectorHash)) {
                throw 'The PTB bootstrap or backup does not match this installation. No files were removed.'
            }
            if ((Test-Path -LiteralPath $app) -and (Test-OwnedBootstrap $app $Slot $Record $false)) {
                return 'patched'
            }
            return 'incomplete'
        }
        if (-not (Test-Path -LiteralPath $original -PathType Leaf) -or (Test-Path -LiteralPath $backup) -or
            (Test-Path -LiteralPath $app) -or (Get-Sha256 $original) -ne $Record.originalHash) {
            throw 'The original app.asar could not be verified. No configuration was removed.'
        }
        return 'stock'
    }
    return 'gone'
}

function Restore-ManagedBuild($Record, [string] $Slot, [string] $Cli) {
    if ((Get-BuildStatus $Record $Slot) -notin @('patched', 'incomplete')) { return }
    Assert-PtbStopped
    try {
        Invoke-Moonlight $Cli @('unpatch', $Record.discordExe)
    } catch {
        # Upstream restores app.asar before trying to remove the missing bootstrap directory.
        if ((Get-BuildStatus $Record $Slot) -ne 'stock') { throw }
    }
    if ((Get-BuildStatus $Record $Slot) -ne 'stock') { throw 'Moonlight did not restore the recorded PTB build.' }
}

function Remove-ManagedInstallation($State) {
    $slot = Get-ManagedSlot $State
    $records = @(Get-BuildRecords $State)
    Assert-PtbStopped
    $patches = @($records | Where-Object { (Get-BuildStatus $_ $slot) -in @('patched', 'incomplete') })
    if (Test-Path -LiteralPath $ptbRoot) { Assert-RegularItem $ptbRoot }
    $ownedFolders = @($records | ForEach-Object { Get-PtbBuild $_.discordExe })
    foreach ($other in Get-ChildItem -LiteralPath $ptbRoot -Directory -Filter 'app-*' -ErrorAction SilentlyContinue) {
        if ($ownedFolders -contains $other.FullName) { continue }
        $bootstrap = Join-Path $other.FullName 'resources/app/injector.js'
        if (-not (Test-Path -LiteralPath $bootstrap -PathType Leaf)) { continue }
        foreach ($item in @($other.FullName, (Split-Path -Parent (Split-Path -Parent $bootstrap)),
            (Split-Path -Parent $bootstrap), $bootstrap)) { Assert-RegularItem $item }
        $firstLine = Get-Content -Encoding UTF8 -LiteralPath $bootstrap -TotalCount 1
        if ($firstLine -match '^const MOONLIGHT_INJECTOR = (".*");$' -and
            ($Matches[1] | ConvertFrom-Json) -eq (Join-Path $slot 'runtime/injector.js').Replace('/', '\')) {
            throw 'An unrecorded PTB build still references this payload. No files were removed.'
        }
    }
    if ($patches.Count) {
        $cli = Get-ManagedCli $State $slot
        foreach ($record in $patches) { Restore-ManagedBuild $record $slot $cli }
    }

    Assert-PtbStopped
    Remove-OwnedConfig (Join-Path $slot 'extensions')
    if (Test-Path -LiteralPath $slot) {
        $actual = @(Get-TreeInventory $slot)
        if (($actual -join "`n") -eq (@($State.inventory) -join "`n")) {
            Remove-Item -LiteralPath $slot -Recurse -Force
        } else {
            Write-Warning "The package folder contains changed or additional files and was kept: $slot"
        }
    }
    Remove-Launcher
    Remove-Item -LiteralPath $statePath
    Write-Output 'Removed the managed Moonlight installation for Discord PTB.'
}

function Read-ManagedState {
    if (-not (Test-Path -LiteralPath $statePath -PathType Leaf)) { throw 'No managed installation was found.' }
    Assert-RegularItem $statePath
    return Read-PtbJson $statePath
}

$ptbPluginFiles = @('manifest.json', 'index.js', 'webpackModules/bomzhikhi.js')
$ptbUpdateLimit = 4MB
$ptbReleaseRepo = 'Le-Who/Bomzhikhi'

function Get-PluginVersion([string] $Value) {
    if ($Value -notmatch '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$') { return $null }
    $version = $null
    if ([version]::TryParse($Value, [ref]$version)) { return $version }
    return $null
}

function Get-PtbPluginRelease($Releases, [version] $Current) {
    $best = $null
    foreach ($release in $Releases) {
        if (-not $release -or @('draft','prerelease','tag_name','assets' |
            Where-Object { -not $release.PSObject.Properties[$_] }).Count -or
            $release.draft -ne $false -or $release.prerelease -ne $true -or $release.tag_name -cnotmatch '^ptb-v(.+)$') { continue }
        $label = $Matches[1]
        $version = Get-PluginVersion $label
        if (-not $version -or $version -le $Current -or ($best -and $version -le $best.Version)) { continue }
        $name = "Bomzhikhi-PTB-Plugin-$label.zip"
        $url = "https://github.com/$ptbReleaseRepo/releases/download/ptb-v$label/$name"
        $assets = @($release.assets | Where-Object { $_ -and $_.PSObject.Properties['name'] -and $_.name -ceq $name })
        if ($assets.Count -ne 1) { continue }
        $asset = $assets[0]
        $digest = $asset.PSObject.Properties['digest']
        if (-not $digest -or @('browser_download_url','size','state' | Where-Object { -not $asset.PSObject.Properties[$_] }).Count -or
            $digest.Value -notmatch '^sha256:([0-9a-f]{64})$' -or
            $asset.browser_download_url -cne $url -or $asset.size -lt 1 -or $asset.size -gt $ptbUpdateLimit -or
            $asset.state -ne 'uploaded') { continue }
        $best = [pscustomobject]@{Version=$version; Label=$label; Url=$url; Size=$asset.size; Hash=$Matches[1]}
    }
    return $best
}

function Get-PtbPluginManifest([string] $Folder) {
    $manifestPath = Join-Path $Folder 'manifest.json'
    Assert-RegularItem $manifestPath
    $manifest = Read-PtbJson $manifestPath
    if ($manifest.id -cne 'bomzhikhi' -or $manifest.environment -cne 'desktop' -or
        ($manifest.apiLevel -isnot [int] -and $manifest.apiLevel -isnot [long]) -or $manifest.apiLevel -ne 2 -or
        -not (Get-PluginVersion $manifest.version) -or
        $manifest.dependencies -isnot [array] -or $manifest.dependencies.Count -ne 2 -or
        'common' -cnotin $manifest.dependencies -or 'spacepack' -cnotin $manifest.dependencies) {
        throw 'The PTB plugin manifest is not supported.'
    }
    return $manifest
}

function Expand-PtbPluginUpdate([byte[]] $Bytes, $Release, [string] $Destination) {
    if ($Bytes.Length -ne $Release.Size -or $Bytes.Length -gt $ptbUpdateLimit) { throw 'Unexpected PTB plugin archive size.' }
    $hasher = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($hasher.ComputeHash($Bytes)).Replace('-', '') } finally { $hasher.Dispose() }
    if ($hash -ne $Release.Hash) { throw 'The PTB plugin archive digest does not match GitHub.' }
    Add-Type -AssemblyName System.IO.Compression
    $buffer = [IO.MemoryStream]::new($Bytes)
    try {
        $zip = [IO.Compression.ZipArchive]::new($buffer)
        try {
            $names = @($zip.Entries | ForEach-Object FullName)
            if ($names.Count -ne $ptbPluginFiles.Count -or @($ptbPluginFiles | Where-Object { $_ -cnotin $names }).Count) {
                throw 'The PTB plugin archive contains unexpected paths.'
            }
            $expandedSize = 0
            foreach ($entry in $zip.Entries) {
                $expandedSize += $entry.Length
                if ($entry.Length -lt 1 -or $expandedSize -gt $ptbUpdateLimit) { throw 'The expanded PTB plugin is too large.' }
                $file = Join-Path $Destination $entry.FullName
                New-Item -ItemType Directory -Force -Path (Split-Path -Parent $file) | Out-Null
                $inputStream = $entry.Open()
                try {
                    $output = [IO.File]::Open($file, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
                    try {
                        $chunk = [byte[]]::new(16384)
                        $written = 0
                        while (($read = $inputStream.Read($chunk, 0, $chunk.Length)) -gt 0) {
                            $written += $read
                            if ($written -gt $entry.Length) { throw 'The PTB archive expanded past its declared size.' }
                            $output.Write($chunk, 0, $read)
                        }
                        if ($written -ne $entry.Length) { throw 'Incomplete PTB archive entry.' }
                    } finally { $output.Dispose() }
                } finally { $inputStream.Dispose() }
            }
        } finally { $zip.Dispose() }
    } finally { $buffer.Dispose() }
    if ((Get-PtbPluginManifest $Destination).version -cne $Release.Label) { throw 'PTB plugin version does not match its release.' }
}

function Get-PtbUpdatePaths($State) {
    $slot = Get-ManagedSlot $State
    return [pscustomobject]@{
        Slot=$slot; Live=(Join-Path $slot 'extensions/bomzhikhi')
        Stage=(Join-Path $installRoot 'plugin-stage'); Backup=(Join-Path $installRoot 'plugin-backup')
        StageOwner=(Join-Path $installRoot 'plugin-stage-owner.json')
        Journal=(Join-Path $installRoot 'plugin-update.json')
    }
}

function Get-PtbPluginHashes([string] $Folder) {
    $inventory = @(Get-TreeInventory $Folder)
    if ($inventory.Count -ne $ptbPluginFiles.Count + 1) { throw 'Unexpected files in managed PTB plugin.' }
    foreach ($file in $ptbPluginFiles) {
        $prefix = "file:$(Join-Path $Folder $file):"
        $entry = $inventory | Where-Object { $_.StartsWith($prefix, [StringComparison]::Ordinal) }
        if (-not $entry) { throw "Missing managed PTB plugin file: $file" }
        $entry.Substring($prefix.Length)
    }
}

function Remove-PtbPluginTree([string] $Folder, [string[]] $ExpectedHashes) {
    # These two disposable folders are direct children of the checked managed root.
    if (-not (Test-Path -LiteralPath $Folder)) { return }
    $resolved = (Resolve-Path -LiteralPath $Folder).Path
    if ((Split-Path -Parent $resolved) -ne $installRoot -or
        (Split-Path -Leaf $resolved) -notin @('plugin-stage','plugin-backup')) { throw 'Unexpected update cleanup path.' }
    $allowed = @("directory:$(Join-Path $resolved 'webpackModules')")
    for ($i = 0; $i -lt $ptbPluginFiles.Count; $i++) {
        $prefix = "file:$(Join-Path $resolved $ptbPluginFiles[$i]):"
        $allowed += if ($ExpectedHashes) { $prefix + $ExpectedHashes[$i] } else { $prefix }
    }
    foreach ($entry in Get-TreeInventory $resolved) {
        if ($entry -cin $allowed) { continue }
        if ($ExpectedHashes -or -not @($allowed | Where-Object { $_.StartsWith('file:') -and $entry.StartsWith($_, [StringComparison]::Ordinal) }).Count) {
            throw 'Unrecognized files in PTB update directory were kept.'
        }
    }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}

function Clear-PtbPluginStage($Paths) {
    if (-not (Test-Path -LiteralPath $Paths.StageOwner)) { return }
    Assert-RegularItem $Paths.StageOwner
    $owner = Read-PtbJson $Paths.StageOwner
    if ($owner.slot -ne $Paths.Slot) { throw 'The PTB staging folder belongs to another installation.' }
    Remove-PtbPluginTree $Paths.Stage
    Remove-Item -LiteralPath $Paths.StageOwner
}

function Start-PtbPluginStage($Paths) {
    Clear-PtbPluginStage $Paths
    if (Test-Path -LiteralPath $Paths.Stage) { throw 'An unowned PTB update directory was kept.' }
    Write-NewJson $Paths.StageOwner @{slot=$Paths.Slot}
}

function Recover-PtbPluginUpdate($State) {
    $paths = Get-PtbUpdatePaths $State
    if (-not (Test-Path -LiteralPath $paths.Journal)) { return $State }
    Assert-PtbStopped
    Assert-RegularItem $paths.Journal
    $journal = Read-PtbJson $paths.Journal
    if ($journal.slot -ne $paths.Slot) { throw 'The PTB plugin update journal belongs to another installation.' }
    $liveHashes = if (Test-Path -LiteralPath $paths.Live) { (Get-PtbPluginHashes $paths.Live) -join ',' } else { '' }
    $previous = @($journal.previous) -join ','
    $next = @($journal.next) -join ','
    $inventory = @($State.inventory) -join "`n"
    if ($inventory -ceq (@($journal.newInventory) -join "`n") -and $liveHashes -ceq $next) {
        # A crash may have interrupted deletion. Every remaining backup file must still match.
        if (@($journal.previous).Count -ne $ptbPluginFiles.Count) { throw 'Invalid backup inventory.' }
        Remove-PtbPluginTree $paths.Backup $journal.previous
    } elseif ($inventory -ceq (@($journal.oldInventory) -join "`n")) {
        if (Test-Path -LiteralPath $paths.Backup) {
            if (((Get-PtbPluginHashes $paths.Backup) -join ',') -cne $previous) { throw 'The PTB rollback copy has changed.' }
            if ($liveHashes) {
                if ($liveHashes -cne $next -or (Test-Path -LiteralPath $paths.Stage)) { throw 'Unknown files prevent PTB rollback.' }
                [IO.Directory]::Move($paths.Live, $paths.Stage)
            }
            [IO.Directory]::Move($paths.Backup, $paths.Live)
        } elseif ($liveHashes -cne $previous) { throw 'Missing PTB rollback copy.' }
    } else { throw 'The PTB update receipt does not match its journal.' }
    Clear-PtbPluginStage $paths
    Remove-Item -LiteralPath $paths.Journal
    return $State
}

function Install-PtbPluginUpdate($State, [string] $Source) {
    $paths = Get-PtbUpdatePaths $State
    $old = Get-PtbPluginManifest $paths.Live
    $new = Get-PtbPluginManifest $Source
    if ((Get-PluginVersion $new.version) -lt (Get-PluginVersion $old.version)) { return $State }
    $previous = @(Get-PtbPluginHashes $paths.Live)
    $next = @(Get-PtbPluginHashes $Source)
    if (($previous -join ',') -ceq ($next -join ',')) { return $State }
    Assert-PtbStopped
    Assert-RepairPayload $State $paths.Slot
    if ((Test-Path -LiteralPath $paths.Journal) -or (Test-Path -LiteralPath $paths.Backup)) { throw 'An earlier PTB update needs recovery.' }
    if ($Source -ne $paths.Stage) {
        Start-PtbPluginStage $paths
        Copy-Item -LiteralPath $Source -Destination $paths.Stage -Recurse
    }
    if (((Get-PtbPluginHashes $paths.Stage) -join ',') -cne ($next -join ',')) { throw 'Staged PTB plugin files changed.' }
    $oldInventory = @($State.inventory)
    $newInventory = @($oldInventory)
    for ($index=0; $index -lt $ptbPluginFiles.Count; $index++) {
        $file = Join-Path $paths.Live $ptbPluginFiles[$index]
        $entry = "file:${file}:$($previous[$index])"
        if ($entry -cnotin $oldInventory) { throw 'The installed plugin does not match its inventory.' }
        $newInventory = @($newInventory | ForEach-Object { if ($_ -ceq $entry) { "file:${file}:$($next[$index])" } else { $_ } })
    }
    Assert-PtbStopped
    Write-NewJson $paths.Journal ([ordered]@{
        slot=$paths.Slot; previous=$previous; next=$next; oldInventory=$oldInventory; newInventory=$newInventory
    })
    try {
        [IO.Directory]::Move($paths.Live, $paths.Backup)
        [IO.Directory]::Move($paths.Stage, $paths.Live)
        $State.inventory = $newInventory
        Write-ExistingJson $statePath $State
    } finally {
        $State = Recover-PtbPluginUpdate (Read-ManagedState)
    }
    return $State
}

function Get-PtbUpdateResponse($Client, [string] $Url, $Deadline, [Diagnostics.Stopwatch] $Clock) {
    $remaining = 2500 - [int]$Clock.ElapsedMilliseconds
    if ($remaining -le 0) { throw 'PTB plugin update check timed out.' }
    $task = $Client.GetAsync($Url, $Deadline.Token)
    if (-not $task.Wait($remaining)) {
        $Deadline.Cancel()
        throw 'PTB plugin update check timed out.'
    }
    return $task.GetAwaiter().GetResult()
}

function Update-ManagedPtbPlugin($State) {
    $paths = Get-PtbUpdatePaths $State
    $lastCheck = Join-Path $installRoot 'last-plugin-check.txt'
    $lastCheckTime = [DateTime]::MinValue
    $lastCheckTimestamp = 0L
    if (Test-Path -LiteralPath $lastCheck) {
        Assert-RegularItem $lastCheck
        $lastCheckTime = (Get-Item -LiteralPath $lastCheck).LastWriteTimeUtc
        $lastCheckTimestamp = ([DateTimeOffset] $lastCheckTime).ToUnixTimeMilliseconds()
    }
    $manual = [bool] $CheckForPluginUpdate
    $config = Read-PtbJson $configPath
    $extension = $config.extensions.bomzhikhi
    if ($extension -is [pscustomobject]) {
        $options = $extension.PSObject.Properties['config']
        if ($options -and $options.Value) {
            $request = $options.Value.PSObject.Properties['ptbUpdateRequestedAt']
            $requestedAt = 0L
            if ($request -and [long]::TryParse([string] $request.Value, [ref] $requestedAt) -and
                $requestedAt -gt $lastCheckTimestamp -and
                $requestedAt -le [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) { $manual = $true }
            $enabled = $options.Value.PSObject.Properties['automaticPluginUpdates']
            if ($enabled -and $enabled.Value -eq $false -and -not $manual) { return $State }
        }
    }
    if (-not $manual -and $lastCheckTime -ne [DateTime]::MinValue) {
        $outcome = [IO.File]::ReadAllText($lastCheck)
        $since = if ($outcome -eq 'ok') { [DateTime]::UtcNow.AddHours(-4) } else { [DateTime]::UtcNow.AddMinutes(-15) }
        if ($lastCheckTime -gt $since) { return $State }
    }
    [IO.File]::WriteAllText($lastCheck, 'retry', $utf8)
    Add-Type -AssemblyName System.Net.Http
    $client = New-Object System.Net.Http.HttpClient
    $deadline = [Threading.CancellationTokenSource]::new(2500)
    $clock = [Diagnostics.Stopwatch]::StartNew()
    try {
        $client.MaxResponseContentBufferSize = $ptbUpdateLimit
        $client.DefaultRequestHeaders.UserAgent.ParseAdd('Bomzhikhi-PTB-Updater/1.0')
        $current = Get-PluginVersion (Get-PtbPluginManifest $paths.Live).version
        $release = $null
        for ($page = 1; $page -le 3; $page++) {
            $feed = "https://api.github.com/repos/$ptbReleaseRepo/releases?per_page=100&page=$page"
            $response = Get-PtbUpdateResponse $client $feed $deadline $clock
            try {
                $null = $response.EnsureSuccessStatusCode()
                $parsed = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
                $releases = @($parsed)
            } finally { $response.Dispose() }
            $candidate = Get-PtbPluginRelease $releases $current
            if ($candidate) { $release = $candidate; $current = $candidate.Version }
            if ($releases.Count -lt 100) { break }
        }
        if (-not $release) {
            [IO.File]::WriteAllText($lastCheck, 'ok', $utf8)
            if ($CheckForPluginUpdate) { Write-Host "The installed PTB plugin is up to date ($current)." }
            return $State
        }
        $response = Get-PtbUpdateResponse $client $release.Url $deadline $clock
        try {
            $null = $response.EnsureSuccessStatusCode()
            $bytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        } finally { $response.Dispose() }
        if (Test-PtbRunning) { return $State }
        Start-PtbPluginStage $paths
        Expand-PtbPluginUpdate $bytes $release $paths.Stage
        $State = Install-PtbPluginUpdate $State $paths.Stage
        [IO.File]::WriteAllText($lastCheck, 'ok', $utf8)
        if ($CheckForPluginUpdate) { Write-Host "Updated the PTB plugin to $($release.Label)." }
        return $State
    } finally {
        $client.Dispose()
        $deadline.Dispose()
        if (-not (Test-Path -LiteralPath $paths.Journal)) { Clear-PtbPluginStage $paths }
    }
}

function Get-LauncherPaths {
    $folder = Join-Path $installRoot 'launcher'
    return [pscustomobject]@{
        Folder = $folder
        Exe = Join-Path $folder 'Bomzhikhi.PTB.exe'
        Script = Join-Path $folder 'use-ptb.ps1'
        Receipt = Join-Path $folder 'shortcut.json'
        Shortcut = Join-Path $env:APPDATA 'Microsoft/Windows/Start Menu/Programs/Discord PTB с Бомжихами.lnk'
    }
}

function Set-LauncherFile([string] $Source, [string] $Target) {
    $temp = "$Target.$([guid]::NewGuid().ToString('N')).tmp"
    $backup = "$temp.previous"
    try {
        Copy-Item -LiteralPath $Source -Destination $temp
        if (Test-Path -LiteralPath $Target) {
            [IO.File]::Replace($temp, $Target, $backup)
            Remove-Item -LiteralPath $backup
        } else { [IO.File]::Move($temp, $Target) }
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
    }
}

function Register-Launcher($State) {
    $slot = Get-ManagedSlot $State
    $null = Get-ManagedCli $State $slot
    $paths = Get-LauncherPaths
    $sourceExe = Join-Path $PSScriptRoot 'Bomzhikhi.PTB.exe'
    Assert-RegularItem $sourceExe
    Assert-RegularItem $PSCommandPath
    $shell = New-Object -ComObject WScript.Shell
    $menu = Split-Path -Parent $paths.Shortcut
    New-Item -ItemType Directory -Path $menu -Force | Out-Null
    Assert-RegularItem $menu
    if (Test-Path -LiteralPath $paths.Shortcut) { Assert-RegularItem $paths.Shortcut }
    $link = $shell.CreateShortcut($paths.Shortcut)
    if ((Test-Path -LiteralPath $paths.Shortcut) -and
        ($link.TargetPath -ne $paths.Exe -or $link.Arguments)) {
        throw 'The Start menu shortcut already exists and targets another application. It was kept.'
    }
    New-Item -ItemType Directory -Path $paths.Folder -Force | Out-Null
    Assert-RegularItem $paths.Folder
    if (Test-Path -LiteralPath $paths.Receipt) {
        Assert-RegularItem $paths.Receipt
        $receipt = Read-PtbJson $paths.Receipt
    } else {
        if ((Test-Path -LiteralPath $paths.Exe) -or (Test-Path -LiteralPath $paths.Script)) {
            throw 'Existing launcher files have no ownership receipt. They were kept.'
        }
        $receipt = [pscustomobject]@{ExeHash = $null; ScriptHash = $null}
        Write-NewJson $paths.Receipt $receipt
    }
    $files = @(
        @{Source = $sourceExe; Target = $paths.Exe; Property = 'ExeHash'}
        @{Source = $PSCommandPath; Target = $paths.Script; Property = 'ScriptHash'}
    )
    foreach ($file in $files) {
        $file.Expected = Get-Sha256 $file.Source
        $file.Current = if (Test-Path -LiteralPath $file.Target) { Get-Sha256 $file.Target }
        if ($file.Current -and $file.Current -ne $receipt.($file.Property) -and $file.Current -ne $file.Expected) {
            throw "An existing launcher file has changed and was kept: $($file.Target)"
        }
    }
    foreach ($file in $files) {
        # Retry after an interruption between replacing the file and writing its receipt.
        if ($file.Current -ne $file.Expected) { Set-LauncherFile $file.Source $file.Target }
        if ($receipt.($file.Property) -eq $file.Expected) { continue }
        $receipt.($file.Property) = $file.Expected
        Write-ExistingJson $paths.Receipt $receipt
    }
    $link.TargetPath = $paths.Exe
    $link.WorkingDirectory = $paths.Folder
    $icon = Join-Path $ptbRoot 'app.ico'
    if (-not (Test-Path -LiteralPath $icon -PathType Leaf)) { $icon = Join-Path $ptbRoot 'DiscordPTB.exe' }
    $link.IconLocation = "$icon,0"
    $link.Description = 'Discord PTB with Bomzhikhi'
    $link.Save()
    Write-Output "Created Start menu shortcut: $($paths.Shortcut)"
}

function Remove-Launcher {
    $paths = Get-LauncherPaths
    if (-not (Test-Path -LiteralPath $paths.Receipt -PathType Leaf)) { return }
    Assert-RegularItem $paths.Folder
    Assert-RegularItem $paths.Receipt
    $receipt = Read-PtbJson $paths.Receipt
    if (Test-Path -LiteralPath $paths.Shortcut) {
        Assert-RegularItem (Split-Path -Parent $paths.Shortcut)
        Assert-RegularItem $paths.Shortcut
        $shell = New-Object -ComObject WScript.Shell
        $link = $shell.CreateShortcut($paths.Shortcut)
        if ($link.TargetPath -eq $paths.Exe -and -not $link.Arguments) { Remove-Item -LiteralPath $paths.Shortcut }
    }
    foreach ($file in @(@{Path = $paths.Exe; Hash = $receipt.ExeHash},
        @{Path = $paths.Script; Hash = $receipt.ScriptHash})) {
        if (-not (Test-Path -LiteralPath $file.Path)) { continue }
        if ($file.Hash -and (Get-Sha256 $file.Path) -eq $file.Hash) { Remove-Item -LiteralPath $file.Path }
        else { Write-Warning "The changed launcher file was kept: $($file.Path)" }
    }
    if (-not (Test-Path -LiteralPath $paths.Exe) -and -not (Test-Path -LiteralPath $paths.Script)) {
        Remove-Item -LiteralPath $paths.Receipt
        if (-not @(Get-ChildItem -Force -LiteralPath $paths.Folder).Count) { Remove-Item -LiteralPath $paths.Folder }
    }
}

function Assert-RepairPayload($State, [string] $Slot) {
    $actual = @(Get-TreeInventory $Slot)
    if (($actual -join "`n") -cne (@($State.inventory) -join "`n")) {
        throw 'The managed Moonlight runtime or extension has changed. Restore the original package before repairing.'
    }
    Assert-RegularItem (Split-Path -Parent $configPath)
    Assert-RegularItem $configPath
    $config = Read-PtbJson $configPath
    $paths = @($config.devSearchPaths)
    if (-not $paths.Count -or $paths[0] -ne (Join-Path $Slot 'extensions')) {
        throw 'The existing PTB configuration no longer loads the managed extension first.'
    }
    foreach ($name in 'common','spacepack','bomzhikhi') {
        $entry = $config.extensions.PSObject.Properties[$name]
        $value = if ($entry) { $entry.Value } else { $null }
        $enabled = if ($value -is [pscustomobject] -and $value.PSObject.Properties['enabled']) {
            $value.enabled
        } else { $value }
        if ($enabled -isnot [bool] -or -not $enabled) {
            throw "Required Moonlight extension is disabled: $name"
        }
    }
}

function Repair-ManagedInstallation($State) {
    $slot = Get-ManagedSlot $State
    Assert-RepairPayload $State $slot
    $target = Get-ActivePtb
    $records = @(Get-BuildRecords $State)
    $record = $records | Where-Object { $_.discordExe -eq $target.Exe } | Select-Object -First 1
    $status = if ($record) { Get-BuildStatus $record $slot } else { $null }
    if ($status -eq 'patched') {
        if (-not $record.injectorHash -or -not $record.packageHash) {
            # The upstream patch completed before its hashes were committed to the journal.
            $app = Join-Path (Get-PtbResources $record.discordExe) 'app'
            $record.exeHash = Get-Sha256 $record.discordExe
            $record.injectorHash = Get-Sha256 (Join-Path $app 'injector.js')
            $record.packageHash = Get-Sha256 (Join-Path $app 'package.json')
            Write-ExistingJson $statePath ([pscustomobject]@{
                slot = $slot
                inventory = @($State.inventory)
                builds = $records
            })
        }
        Write-Output 'Moonlight is already installed on the active Discord PTB build.'
        return
    }
    if (-not $target.Confirmed) {
        Stop-ForPendingPtb 'Discord has not selected the prepared PTB build. Open the official client normally, quit it, and retry.'
    }
    if ($status -eq 'gone') { throw 'The selected Discord PTB build is no longer installed.' }
    Assert-PtbStopped
    $cli = Get-ManagedCli $State $slot
    if ($status -eq 'incomplete') { Restore-ManagedBuild $record $slot $cli }
    $resources = Get-PtbResources $target.Exe
    $original = Join-Path $resources 'app.asar'
    $preserved = Join-Path $resources '_app.asar'
    $app = Join-Path $resources 'app'
    if (-not (Test-Path -LiteralPath $original -PathType Leaf) -or
        (Test-Path -LiteralPath $preserved) -or (Test-Path -LiteralPath $app)) {
        throw 'The active Discord PTB build is incomplete or already has another client mod.'
    }
    Assert-PtbArchive $original
    $nextRecord = [pscustomobject] @{
        discordExe = $target.Exe
        exeHash = Get-Sha256 $target.Exe
        originalHash = Get-Sha256 $original
        injectorHash = $null
        packageHash = $null
    }
    $journal = [pscustomobject] @{
        slot = $slot
        inventory = @($State.inventory)
        builds = @($records | Where-Object { $_.discordExe -ne $target.Exe }) + @($nextRecord)
    }
    Write-ExistingJson $statePath $journal
    try {
        $active = Get-ActivePtb
        if (-not $active.Confirmed -or $active.Exe -ne $target.Exe -or
            (Get-BuildStatus $nextRecord $slot) -ne 'stock') {
            throw 'Discord PTB changed while repair was preparing. Try again after the update finishes.'
        }
        Assert-PtbStopped
        Invoke-Moonlight $cli @('patch', '--moonlight', (Join-Path $slot 'runtime'), $target.Exe)
        if ((Get-BuildStatus $nextRecord $slot) -ne 'patched') { throw 'The repaired PTB bootstrap could not be verified.' }
        $nextRecord.injectorHash = Get-Sha256 (Join-Path $app 'injector.js')
        $nextRecord.packageHash = Get-Sha256 (Join-Path $app 'package.json')
        Write-ExistingJson $statePath $journal
    } catch {
        $failure = $_
        try {
            Restore-ManagedBuild $nextRecord $slot $cli
            Write-ExistingJson $statePath $State
        } catch {
            Write-Warning 'The repair journal was kept. Close Discord PTB and retry Repair or Remove.'
        }
        throw $failure
    }
    Write-Output "Moonlight restored on $($target.Exe). Settings were preserved."
}

function Open-OfficialPtb([string] $Launcher) {
    if (-not (Test-PtbRunning -UpdaterOnly)) { Start-Process -FilePath $Launcher }
}

function Try-ActivateManagedWindow($State) {
    $windows = @(Get-Process -Name 'DiscordPTB' -ErrorAction SilentlyContinue | Where-Object {
        $_.Path -and $_.Path.StartsWith("$ptbRoot\", [StringComparison]::OrdinalIgnoreCase) -and
            $_.MainWindowHandle -ne [IntPtr]::Zero
    })
    if (-not $windows.Count) { return $false }
    $target = Get-ActivePtb
    $process = $windows | Where-Object { $_.Path -eq $target.Exe } | Select-Object -First 1
    if (-not $process) { return $false }
    $record = Get-BuildRecords $State | Where-Object { $_.discordExe -eq $target.Exe } | Select-Object -First 1
    if (-not $record -or -not $record.injectorHash -or -not $record.packageHash) { return $false }
    $build = Get-PtbBuild $target.Exe
    $resources = Join-Path $build 'resources'
    $app = Join-Path $resources 'app'
    foreach ($item in @($ptbRoot, $build, $resources)) { Assert-RegularItem $item }
    if (-not (Test-Path -LiteralPath (Join-Path $resources '_app.asar') -PathType Leaf) -or
        (Test-Path -LiteralPath (Join-Path $resources 'app.asar')) -or
        -not (Test-Path -LiteralPath $app -PathType Container) -or
        -not (Test-OwnedBootstrap $app (Get-ManagedSlot $State) $record $false)) {
        return $false
    }
    try {
        Add-Type -AssemblyName Microsoft.VisualBasic
        [Microsoft.VisualBasic.Interaction]::AppActivate($process.Id)
    } catch { return $false }
    return $true
}

function Invoke-RequestedAction {
    if ($CheckForPluginUpdate -and $Action -ne 'Open') { throw 'Only Open accepts -CheckForPluginUpdate.' }
    if ($Action -ne 'Install') {
        if ($DiscordExe) { throw 'Only Install accepts -DiscordExe.' }
        $state = Read-ManagedState
        $state = Recover-PtbPluginUpdate $state
        if ($Action -eq 'Remove') { Remove-ManagedInstallation $state; return }
        if ($Action -eq 'Shortcut') {
            $bundled = Join-Path $PSScriptRoot 'extensions/bomzhikhi'
            if (Test-Path -LiteralPath $bundled -PathType Container) {
                $paths = Get-PtbUpdatePaths $state
                try {
                    Clear-PtbPluginStage $paths
                    $state = Install-PtbPluginUpdate $state $bundled
                } finally {
                    if (-not (Test-Path -LiteralPath $paths.Journal)) { Clear-PtbPluginStage $paths }
                }
            }
            Register-Launcher $state
            if (-not (Test-PtbRunning)) { Set-PtbLauncherUpdateSupport $state }
            return
        }
        if ($Action -eq 'Open') {
            if ($CheckForPluginUpdate) { Assert-PtbStopped }
            if (Test-PtbRunning -UpdaterOnly) { return }
            Assert-RegularItem $ptbRoot
            $launcher = Join-Path $ptbRoot 'DiscordPTB.exe'
            try {
                if (Try-ActivateManagedWindow $state) { return }
                Assert-DiscordSignature $launcher
                Repair-ManagedInstallation $state
            } catch {
                if (-not $_.Exception.Data['BomzhikhiPtbPending']) { throw }
                if ($CheckForPluginUpdate) { Write-Warning 'The PTB plugin update will be available after Discord finishes updating.' }
                Assert-DiscordSignature $launcher
                Open-OfficialPtb $launcher
                return
            }
            if (-not (Test-PtbRunning)) {
                try { $state = Update-ManagedPtbPlugin $state } catch {
                    $state = Recover-PtbPluginUpdate (Read-ManagedState)
                    Write-Warning 'PTB plugin update could not be completed. Starting with the installed extension.'
                }
            }
            Open-OfficialPtb $launcher
            return
        }
        Repair-ManagedInstallation $state
        return
    }

    Assert-PtbStopped
    if ((Test-Path -LiteralPath $statePath) -or (Test-Path -LiteralPath $configPath)) {
        throw 'An installation record or Moonlight PTB configuration already exists. Remove the managed install first. Existing configurations are never overwritten.'
    }
    $automaticTarget = -not $DiscordExe
    if ($automaticTarget) {
        $active = Get-ActivePtb
        if (-not $active.Confirmed) {
            throw 'Discord has not selected the prepared PTB build. Open the official client normally, quit it, and retry.'
        }
        $DiscordExe = $active.Exe
    }
    $exePath = [IO.Path]::GetFullPath($DiscordExe)
    $resources = Get-PtbResources $exePath
    $original = Join-Path $resources 'app.asar'
    $backup = Join-Path $resources '_app.asar'
    $app = Join-Path $resources 'app'
    if (-not (Test-Path -LiteralPath $original -PathType Leaf) -or (Test-Path -LiteralPath $backup) -or
        (Test-Path -LiteralPath $app)) {
        throw 'Discord PTB is missing app.asar or already has a client mod. No files were changed.'
    }
    Assert-PtbArchive $original
    foreach ($required in @('tools/moonlight-cli.exe', 'runtime/injector.js', 'runtime/node-preload.js',
        'runtime/web-preload.js', 'extensions/bomzhikhi/manifest.json')) {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $required) -PathType Leaf)) {
            throw "Extract the entire package before installing. Missing: $required"
        }
    }
    foreach ($directory in @('runtime', 'extensions', 'tools')) { $null = Get-TreeInventory (Join-Path $PSScriptRoot $directory) }

    $slot = Join-Path $installRoot ('payload-' + [guid]::NewGuid().ToString('N'))
    $state = [pscustomobject] @{
        discordExe = $exePath
        exeHash = Get-Sha256 $exePath
        slot = $slot
        originalHash = Get-Sha256 $original
        injectorHash = $null
        packageHash = $null
        inventory = @()
    }
    $journaled = $false
    try {
        New-Item -ItemType Directory -Path $slot | Out-Null
        foreach ($directory in @('runtime', 'extensions', 'tools')) {
            Copy-Item -LiteralPath (Join-Path $PSScriptRoot $directory) -Destination $slot -Recurse
        }
        $state.inventory = @(Get-TreeInventory $slot)
        Write-NewJson $statePath $state
        $journaled = $true
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $configPath) | Out-Null
        Write-NewJson $configPath ([ordered] @{
            extensions = $extensionFlags
            repositories = @()
            patchAll = $false
            devSearchPaths = @((Join-Path $slot 'extensions'))
        })
        if ($automaticTarget) {
            $active = Get-ActivePtb
            if (-not $active.Confirmed -or $active.Exe -ne $exePath) {
                throw 'The active Discord PTB build changed while installation was preparing.'
            }
        }
        if ((Get-BuildStatus $state $slot) -ne 'stock') {
            throw 'The selected Discord PTB build changed while installation was preparing.'
        }
        Assert-PtbStopped
        Invoke-Moonlight (Join-Path $slot 'tools/moonlight-cli.exe') @('patch', '--moonlight', (Join-Path $slot 'runtime'), $exePath)
        if ((Test-Path -LiteralPath $original) -or (Get-Sha256 $backup) -ne $state.originalHash -or
            -not (Test-OwnedBootstrap $app $slot $state $false)) {
            throw 'The patched PTB files could not be verified.'
        }
        $state.injectorHash = Get-Sha256 (Join-Path $app 'injector.js')
        $state.packageHash = Get-Sha256 (Join-Path $app 'package.json')
        Write-ExistingJson $statePath $state
    } catch {
        if ($journaled) {
            try { Remove-ManagedInstallation $state } catch {
                Write-Warning "Automatic recovery stopped: $_ Run -Action Remove to retry before installing again."
            }
        } elseif (Test-Path -LiteralPath $slot) {
            try {
                $null = Get-TreeInventory $slot
                Remove-Item -LiteralPath $slot -Recurse -Force
            } catch { Write-Warning "Incomplete payload was kept: $slot" }
        }
        throw
    }
    Write-Output "Moonlight was installed for $exePath. Open Discord PTB to verify the extension."
    if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'Bomzhikhi.PTB.exe') -PathType Leaf) {
        try {
            $state = Read-ManagedState
            Register-Launcher $state
            Set-PtbLauncherUpdateSupport $state
        } catch {
            Write-Warning "The Start menu shortcut was not registered: $_"
        }
    }
}

if (-not (Test-Path -LiteralPath $installRoot)) {
    if ($Action -ne 'Install') { throw 'No managed installation was found.' }
    New-Item -ItemType Directory -Path $installRoot -Force | Out-Null
}
Assert-RegularItem $installRoot
$lockPath = Join-Path $installRoot 'operation.lock'
if (Test-Path -LiteralPath $lockPath) { Assert-RegularItem $lockPath }
$lock = [IO.File]::Open($lockPath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::Write, [IO.FileShare]::None)
try { Invoke-RequestedAction } finally { $lock.Dispose() }
