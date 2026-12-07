$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$script = Join-Path (Split-Path -Parent $PSScriptRoot) 'moonlight/use-ptb.ps1'
$tokens = $null
$errors = $null
$ast = [Management.Automation.Language.Parser]::ParseFile($script, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw $errors[0] }
$functions = $ast.FindAll({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] }, $false)
foreach ($definition in $functions) { . ([scriptblock]::Create($definition.Extent.Text)) }
$utf8 = [Text.UTF8Encoding]::new($false)
$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path
$installRoot = Join-Path $temp ('bomzhikhi-ptb-update-' + [guid]::NewGuid().ToString('N'))
$ptbRoot = Join-Path $installRoot 'isolated-discord'
$configPath = Join-Path $installRoot 'ptb.json'
$statePath = Join-Path $installRoot 'managed.json'
$ptbPluginFiles = @('manifest.json', 'index.js', 'webpackModules/bomzhikhi.js')
$ptbUpdateLimit = 4MB
$ptbReleaseRepo = 'Le-Who/Bomzhikhi'

function New-Plugin([string] $Path, [string] $Version) {
    New-Item -ItemType Directory -Path (Join-Path $Path 'webpackModules') | Out-Null
    Write-NewJson (Join-Path $Path 'manifest.json') @{
        version=$Version; id='bomzhikhi'; environment='desktop'; apiLevel=2; dependencies=@('common','spacepack')
    }
    foreach ($file in $ptbPluginFiles[1..2]) { [IO.File]::WriteAllText((Join-Path $Path $file), "// $Version", $utf8) }
}

try {
    New-Item -ItemType Directory -Path $installRoot | Out-Null
    $state = [pscustomobject]@{slot=(Join-Path $installRoot ('payload-' + [guid]::NewGuid().ToString('N'))); inventory=@()}
    $paths = Get-PtbUpdatePaths $state
    New-Plugin $paths.Live '1.10.0'
    $state.inventory = @(Get-TreeInventory $paths.Slot)
    Write-NewJson $statePath $state
    Write-NewJson $configPath @{devSearchPaths=@((Join-Path $paths.Slot 'extensions')); extensions=@{
        common=$true; spacepack=$true; bomzhikhi=@{enabled=$true;config=@{automaticPluginUpdates=$false;preference=42}}
    }}
    $configHash = Get-Sha256 $configPath
    $oldInventory = @($state.inventory)
    $oldVersion = Join-Path $installRoot 'old'
    Copy-Item -LiteralPath $paths.Live -Destination $oldVersion -Recurse
    $new = Join-Path $installRoot 'new'
    New-Plugin $new '1.10.1'
    $state = Install-PtbPluginUpdate $state $new
    if ((Get-PtbPluginManifest $paths.Live).version -ne '1.10.1' -or
        ($state.inventory -join ',') -cne ((Get-TreeInventory $paths.Slot) -join ',') -or
        (Get-Sha256 $configPath) -ne $configHash) { throw 'Update changed preferences or failed to commit files and receipt.' }
    $stateHash = Get-Sha256 $statePath
    $null = Install-PtbPluginUpdate $state $oldVersion
    $null = Install-PtbPluginUpdate $state $new
    if ((Get-Sha256 $statePath) -ne $stateHash) { throw 'Downgrade or retry rewrote the receipt.' }

    # Recover an interruption after the candidate was moved into place but before the receipt changed.
    $newer = Join-Path $installRoot 'newer'
    New-Plugin $newer '1.11.0'
    $previous = @(Get-PtbPluginHashes $paths.Live)
    $next = @(Get-PtbPluginHashes $newer)
    Start-PtbPluginStage $paths
    Write-NewJson $paths.Journal @{slot=$paths.Slot; previous=$previous; next=$next;
        oldInventory=$state.inventory; newInventory=$oldInventory}
    [IO.Directory]::Move($paths.Live, $paths.Backup)
    [IO.Directory]::Move($newer, $paths.Live)
    $null = Recover-PtbPluginUpdate (Read-ManagedState)
    if ((Get-PtbPluginManifest $paths.Live).version -ne '1.10.1' -or
        (Test-Path -LiteralPath $paths.Journal) -or (Test-Path -LiteralPath $paths.Backup) -or
        (Get-Sha256 $statePath) -ne $stateHash) { throw 'Interrupted update did not restore the installed snapshot.' }
    New-Item -ItemType Directory -Path $paths.Stage | Out-Null
    $unowned = Join-Path $paths.Stage 'personal.txt'
    [IO.File]::WriteAllText($unowned, 'keep me', $utf8)
    $refused = $false
    try { Start-PtbPluginStage $paths } catch { $refused = $true }
    if (-not $refused -or [IO.File]::ReadAllText($unowned) -ne 'keep me') { throw 'Unowned staging data was overwritten.' }

    function New-Release([string] $Tag, [string] $Version) {
        $asset = "Bomzhikhi-PTB-Plugin-$Version.zip"
        return [pscustomobject]@{draft=$false; prerelease=$true; tag_name=$Tag; assets=@([pscustomobject]@{
            name=$asset; digest=('sha256:' + ('a' * 64)); size=100; state='uploaded'
            browser_download_url="https://github.com/$ptbReleaseRepo/releases/download/$Tag/$asset"
        })}
    }
    $invalid = New-Release 'PTB-v9.0.0' '9.0.0'
    $unsigned = New-Release 'ptb-v8.0.0' '8.0.0'
    $unsigned.assets[0].PSObject.Properties.Remove('digest')
    $selected = Get-PtbPluginRelease @($invalid, $unsigned, (New-Release 'ptb-v1.10.9' '1.10.9'),
        (New-Release 'ptb-v1.10.10' '1.10.10')) ([version]'1.10.1')
    if ($selected.Label -ne '1.10.10' -or $selected.Hash -ne ('a' * 64)) { throw 'Release channel or numeric selection failed.' }
    Set-PtbLauncherUpdateSupport $state
    $config = Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json
    $options = $config.extensions.bomzhikhi.config
    if ($options.ptbLauncherUpdates -ne $true -or $options.automaticPluginUpdates -ne $false -or $options.preference -ne 42) {
        throw 'Launcher migration changed existing Moonlight preferences.'
    }
    $markerHash = Get-Sha256 $configPath
    Set-PtbLauncherUpdateSupport $state
    if ((Get-Sha256 $configPath) -ne $markerHash) { throw 'Launcher registration rewrote the configuration on retry.' }
    'PASS managed plugin update, no-op/downgrade, interrupted transaction recovery and launcher marker migration'
} finally {
    if (Test-Path -LiteralPath $installRoot) {
        $resolved = (Resolve-Path -LiteralPath $installRoot).Path
        if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $temp.TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^bomzhikhi-ptb-update-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
