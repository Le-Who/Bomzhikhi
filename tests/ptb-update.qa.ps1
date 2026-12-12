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
$label = 'test-' + [char]0x0416
$fixture = Join-Path $temp ('bomzhikhi-ptb-update-' + [guid]::NewGuid().ToString('N'))
$installRoot = Join-Path $fixture $label
function Test-PtbRunning { return $false }
$configPath = Join-Path $installRoot 'ptb.json'
$statePath = Join-Path $installRoot 'managed.json'
$ptbPluginFiles = @('manifest.json', 'index.js', 'webpackModules/bomzhikhi.js')
$ptbUpdateLimit = 4MB
$ptbReleaseRepo = 'Le-Who/Bomzhikhi'

function New-Plugin([string] $Path, [string] $Version, $ApiLevel=2, $Dependencies=@('common','spacepack')) {
    New-Item -ItemType Directory -Path (Join-Path $Path 'webpackModules') | Out-Null
    Write-NewJson (Join-Path $Path 'manifest.json') @{
        version=$Version; id='bomzhikhi'; environment='desktop'; apiLevel=$ApiLevel; dependencies=$Dependencies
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
        common=$true; spacepack=$true; bomzhikhi=@{enabled=$true;config=@{automaticPluginUpdates=$false;preference=42;label=$label}}
    }}
    $state = Read-ManagedState
    if ($state.slot -cne $paths.Slot) { throw 'Managed receipt changed the Unicode payload path.' }
    $configHash = Get-Sha256 $configPath
    New-Plugin (Join-Path $installRoot 'bad-dependencies') '1.10.1' -Dependencies 'common,spacepack'
    New-Plugin (Join-Path $installRoot 'bad-api') '1.10.1' -ApiLevel '2'
    foreach ($invalid in 'bad-dependencies', 'bad-api') {
        $refused = $false
        try { $null = Install-PtbPluginUpdate $state (Join-Path $installRoot $invalid) } catch { $refused = $true }
        if (-not $refused) { throw "Invalid manifest accepted: $invalid" }
    }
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

    # Interrupt after the journal, each move, the receipt, and partway through backup removal.
    foreach ($stop in 0,1,2,3,4) {
        $previous = @(Get-PtbPluginHashes $paths.Live)
        Start-PtbPluginStage $paths
        $version = "1.11.$stop"
        New-Plugin $paths.Stage $version
        $next = @(Get-PtbPluginHashes $paths.Stage)
        $inventory = @(Get-TreeInventory $paths.Stage | ForEach-Object { $_.Replace($paths.Stage, $paths.Live) })
        $newInventory = @($state.inventory | ForEach-Object {
            if ($_.Contains($paths.Live + '\')) { return }
            $_
        }) + $inventory
        Write-NewJson $paths.Journal @{slot=$paths.Slot; previous=$previous; next=$next;
            oldInventory=$state.inventory; newInventory=$newInventory}
        if ($stop -ge 1) { [IO.Directory]::Move($paths.Live, $paths.Backup) }
        if ($stop -ge 2) { [IO.Directory]::Move($paths.Stage, $paths.Live) }
        if ($stop -ge 3) {
            $state.inventory = $newInventory
            Write-ExistingJson $statePath $state
        } else { $version = '1.10.1' }
        if ($stop -eq 4) {
            $partial = Join-Path $paths.Backup 'index.js'
            [IO.File]::WriteAllText($partial, 'local edit', $utf8)
            $refused = $false
            try { $null = Recover-PtbPluginUpdate (Read-ManagedState) } catch { $refused = $true }
            if (-not $refused -or [IO.File]::ReadAllText($partial) -ne 'local edit') { throw 'Modified backup removed.' }
            Remove-Item -LiteralPath $partial
        }
        $receipt = Get-Sha256 $statePath
        $state = Recover-PtbPluginUpdate (Read-ManagedState)
        $null = Recover-PtbPluginUpdate (Read-ManagedState)
        Assert-RepairPayload $state $paths.Slot
        if ((Get-PtbPluginManifest $paths.Live).version -ne $version -or
            (Get-Sha256 $statePath) -ne $receipt) { throw "Recovery changed the committed version at step $stop." }
        foreach ($path in $paths.Journal,$paths.Backup,$paths.Stage,$paths.StageOwner) {
            if (Test-Path -LiteralPath $path) { throw "Recovery left $path at step $stop." }
        }
    }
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
    $config = Get-Content -Encoding UTF8 -Raw -LiteralPath $configPath | ConvertFrom-Json
    $options = $config.extensions.bomzhikhi.config
    if ($options.ptbLauncherUpdates -ne $true -or $options.automaticPluginUpdates -ne $false -or $options.preference -ne 42 -or
        $options.label -cne $label) {
        throw 'Launcher migration changed existing Moonlight preferences.'
    }
    $markerHash = Get-Sha256 $configPath
    Set-PtbLauncherUpdateSupport $state
    if ((Get-Sha256 $configPath) -ne $markerHash) { throw 'Launcher registration rewrote the configuration on retry.' }
    'PASS managed plugin update, no-op/downgrade, interrupted transaction recovery and launcher marker migration'
} finally {
    if (Test-Path -LiteralPath $fixture) {
        $resolved = (Resolve-Path -LiteralPath $fixture).Path
        if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $temp.TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^bomzhikhi-ptb-update-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
