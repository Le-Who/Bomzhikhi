[CmdletBinding()]
param(
    [string] $OldBundle,
    [string] $OldHost = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/packages/DiscordPTB-1.0.1197-full.nupkg'),
    [string] $NewExe = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/app-1.0.1236/DiscordPTB.exe'),
    [string] $NewAsar = (Join-Path $env:LOCALAPPDATA 'BomzhikhiPTB/backup/1.0.1236/app.asar'),
    [string] $OfficialLauncher = (Join-Path $env:LOCALAPPDATA 'DiscordPTB/DiscordPTB.exe')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = Split-Path -Parent $PSScriptRoot
if (-not $OldBundle) { $OldBundle = Join-Path $repo 'dist/Bomzhikhi-PTB-1.10.0-r2-Windows.zip' }
$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path
$fixture = Join-Path $temp ('bomzhikhi-ptb-release-' + [guid]::NewGuid().ToString('N'))
$savedLocal = $env:LOCALAPPDATA
$savedRoaming = $env:APPDATA
$utf8 = [Text.UTF8Encoding]::new($false)
$feed = 'https://api.github.com/repos/Le-Who/Bomzhikhi/releases?per_page=100&page='
$launches = [Collections.Generic.List[string]]::new()

function Assert-QA([bool] $Condition, [string] $Message) {
    if (-not $Condition) { throw "PTB release fixture failed: $Message" }
}

function Save-Json([string] $File, $Value) {
    [IO.File]::WriteAllText($File, (ConvertTo-Json -Depth 8 -InputObject $Value), $utf8)
}

function Hash([string] $File) { (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash }

function Get-Process([string[]] $Name) {
    # The fixture has no PTB process. Production must never interact with a real one.
    if (@($Name | Where-Object { $_ -notin @('DiscordPTB','Update','updater_bootstrap','updater_launcher') }).Count) {
        throw 'Unexpected process query in the fixture.'
    }
}

function Start-Process([string] $FilePath) {
    Assert-QA ($FilePath -eq (Join-Path $ptb 'DiscordPTB.exe')) 'launcher did not choose the copied official PTB launcher'
    $launches.Add($FilePath)
}

function New-Object {
    [CmdletBinding(DefaultParameterSetName='Type')]
    param(
        [Parameter(ParameterSetName='Type', Position=0, Mandatory=$true)] [string] $TypeName,
        [Parameter(ParameterSetName='Com', Mandatory=$true)] [string] $ComObject
    )
    if ($TypeName -eq 'System.Net.Http.HttpClient') {
        return [Net.Http.HttpClient]::new([BomzhikhiFixtureHttp]::new())
    }
    Microsoft.PowerShell.Utility\New-Object @PSBoundParameters
}

function New-Release([string] $Tag, [string] $Asset, [bool] $Prerelease, [bool] $Draft = $false) {
    return [pscustomobject]@{
        tag_name=$Tag; draft=$Draft; prerelease=$Prerelease
        assets=@([pscustomobject]@{
            name=$Asset; state='uploaded'; size=$updateZip.Length
            browser_download_url="https://github.com/Le-Who/Bomzhikhi/releases/download/$Tag/$Asset"
            digest="sha256:$releaseHash"
        })
    }
}

try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    Add-Type -AssemblyName System.Net.Http
    $net = [Net.Http.HttpClient].Assembly.Location
    Add-Type -ReferencedAssemblies $net -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;

public sealed class BomzhikhiFixtureHttp : HttpMessageHandler
{
    public static string Feed;
    public static string Asset;
    public static string FirstPage;
    public static string SecondPage;
    public static byte[] Body;
    public static bool RefuseDownload;
    public static readonly List<string> Requests = new List<string>();

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        string url = request.RequestUri.AbsoluteUri;
        Requests.Add(url);
        if (url == Feed + "1") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(FirstPage) });
        if (url == Feed + "2") return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(SecondPage) });
        if (url == Asset && RefuseDownload) return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        if (url == Asset) return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Body) });
        throw new InvalidOperationException("Unexpected URL: " + url);
    }
}
'@
    $bundle = Join-Path $fixture 'bundle'
    $env:LOCALAPPDATA = Join-Path $fixture 'Local'
    $env:APPDATA = Join-Path $fixture 'Roaming'
    $ptb = Join-Path $env:LOCALAPPDATA 'DiscordPTB'
    $managed = Join-Path $env:LOCALAPPDATA 'BomzhikhiPTBPortable'
    $profile = Join-Path $env:APPDATA 'discordptb/Local Storage/favorite.txt'
    New-Item -ItemType Directory -Force -Path $ptb, (Split-Path -Parent $profile) | Out-Null
    [IO.File]::WriteAllText($profile, 'Saved role filter', $utf8)
    [IO.Compression.ZipFile]::ExtractToDirectory($OldBundle, $bundle)
    $installer = Join-Path $bundle 'use-ptb.ps1'
    Copy-Item -LiteralPath (Join-Path $repo 'moonlight/use-ptb.ps1') -Destination $installer -Force
    Copy-Item -LiteralPath $OfficialLauncher -Destination (Join-Path $ptb 'DiscordPTB.exe')

    $oldExtract = Join-Path $fixture 'old-build'
    New-Item -ItemType Directory -Path (Join-Path $oldExtract 'resources') | Out-Null
    $oldArchive = [IO.Compression.ZipFile]::OpenRead($OldHost)
    try {
        foreach ($part in 'DiscordPTB.exe','resources/app.asar','resources/build_info.json') {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($oldArchive.GetEntry("lib/net45/$part"), (Join-Path $oldExtract $part))
        }
    } finally { $oldArchive.Dispose() }
    $oldVersion = (Get-Content -LiteralPath (Join-Path $oldExtract 'resources/build_info.json') -Raw | ConvertFrom-Json).version
    $oldBuild = Join-Path $ptb "app-$oldVersion"
    [IO.Directory]::Move($oldExtract, $oldBuild)
    $oldAsarHash = Hash (Join-Path $oldBuild 'resources/app.asar')
    & $installer -Action Install | Out-Null

    $info = Join-Path (Split-Path -Parent $NewExe) 'resources/build_info.json'
    $newVersion = (Get-Content -LiteralPath $info -Raw | ConvertFrom-Json).version
    Assert-QA (([version] $newVersion) -gt ([version] $oldVersion)) 'need a newer distinct official client'
    $newBuild = Join-Path $ptb "app-$newVersion"
    New-Item -ItemType Directory -Path (Join-Path $newBuild 'resources'), (Join-Path $ptb 'install-state') | Out-Null
    Copy-Item -LiteralPath $NewExe -Destination (Join-Path $newBuild 'DiscordPTB.exe')
    Copy-Item -LiteralPath $info -Destination (Join-Path $newBuild 'resources/build_info.json')
    Copy-Item -LiteralPath $NewAsar -Destination (Join-Path $newBuild 'resources/app.asar')
    $newAsarHash = Hash (Join-Path $newBuild 'resources/app.asar')
    [IO.File]::WriteAllText((Join-Path $ptb 'install-state/app.toml'), "current = `"$newVersion`"`n", $utf8)

    $statePath = Join-Path $managed 'managed.json'
    $state = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
    $manifest = Join-Path $state.slot 'extensions/bomzhikhi/manifest.json'
    $oldPlugin = (Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json).version
    $newPlugin = (Get-Content -Raw -LiteralPath (Join-Path $repo 'moonlight/version.txt')).Trim()
    Assert-QA (([version] $newPlugin) -gt ([version] $oldPlugin)) 'need a newer distinct PTB release'
    $asset = "Bomzhikhi-PTB-Plugin-$newPlugin.zip"
    python (Join-Path $repo 'moonlight/package-plugin.py') | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not build the actual PTB release asset.' }
    $updateZip = Get-Item -LiteralPath (Join-Path $repo "dist/$asset")
    $releaseHash = (Hash $updateZip.FullName).ToLowerInvariant()
    $release = New-Release "ptb-v$newPlugin" $asset $true
    $wrongUrl = New-Release 'ptb-v98.0.0' 'Bomzhikhi-PTB-Plugin-98.0.0.zip' $true
    $wrongUrl.assets[0].browser_download_url = 'https://example.invalid/plugin.zip'
    [BomzhikhiFixtureHttp]::Feed = $feed
    [BomzhikhiFixtureHttp]::Asset = $release.assets[0].browser_download_url
    $firstPage = @(
        (New-Release 'ptb-v99.0.0' 'Bomzhikhi-PTB-Plugin-99.0.0.zip' $false),
        (New-Release 'ptb-v100.0.0' 'Bomzhikhi-PTB-Plugin-100.0.0.zip' $true $true),
        (New-Release 'ptb-v101.0.0-r2' 'Bomzhikhi-PTB-Plugin-101.0.0.zip' $true),
        (New-Release 'ptb-v101.0.0' 'Bomzhikhi.plugin.js' $true),
        (New-Release "ptb-v$oldPlugin" "Bomzhikhi-PTB-Plugin-$oldPlugin.zip" $true),
        $wrongUrl
    ) + @(1..94 | ForEach-Object { New-Release "v99.$_.0" 'Bomzhikhi.plugin.js' $false })
    Assert-QA ($firstPage.Count -eq 100) 'fixture should fill the first API page'
    [BomzhikhiFixtureHttp]::FirstPage = ConvertTo-Json -Depth 8 -InputObject $firstPage
    [BomzhikhiFixtureHttp]::SecondPage = ConvertTo-Json -Depth 8 -InputObject @(
        (New-Release 'v9.9.9' 'Bomzhikhi.plugin.js' $false), $release)
    [BomzhikhiFixtureHttp]::Body = [IO.File]::ReadAllBytes($updateZip.FullName)
    $configPath = Join-Path $env:APPDATA 'moonlight-mod/ptb.json'
    $config = Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json
    $config.extensions.bomzhikhi = [pscustomobject]@{enabled=$true;config=[pscustomobject]@{automaticPluginUpdates=$false}}
    Save-Json $configPath $config
    $installedScript = Join-Path $managed 'launcher/use-ptb.ps1'
    $oldManifestHash = Hash $manifest
    $configHash = Hash $configPath
    & $installedScript -Action Open | Out-Null
    Assert-QA ($launches.Count -eq 1 -and [BomzhikhiFixtureHttp]::Requests.Count -eq 0) 'opt-out should launch PTB and skip HTTP'
    Assert-QA ((Hash $manifest) -eq $oldManifestHash -and (Hash $configPath) -eq $configHash) 'opt-out changed installed plugin or config'
    Assert-QA ((Hash (Join-Path $newBuild 'resources/_app.asar')) -eq $newAsarHash) 'production Open did not repair the verified new host'

    $config.extensions.bomzhikhi.config.automaticPluginUpdates = $true
    Save-Json $configPath $config
    $configHash = Hash $configPath
    $stateHash = Hash $statePath
    $launcherReceipt = Join-Path $managed 'launcher/shortcut.json'
    $launcherHash = Hash $launcherReceipt
    [BomzhikhiFixtureHttp]::RefuseDownload = $true
    $failureWarning = @()
    & $installedScript -Action Open -WarningVariable failureWarning | Out-Null
    Assert-QA (($failureWarning -join ' ') -like '*Starting with the installed extension*') 'failed asset response did not report fallback'
    $expectedRequests = @($feed + '1'; $feed + '2'; [BomzhikhiFixtureHttp]::Asset) -join '|'
    $requests = [BomzhikhiFixtureHttp]::Requests -join '|'
    Assert-QA ($launches.Count -eq 2 -and $requests -eq $expectedRequests) `
        "expected two launches and the supported newer PTB asset from page two, got $($launches.Count) launches and '$requests'"
    Assert-QA ((Hash $manifest) -eq $oldManifestHash -and (Hash $statePath) -eq $stateHash) 'failed asset response changed the payload or receipt'
    & $installedScript -Action Open | Out-Null
    Assert-QA ($launches.Count -eq 3 -and [BomzhikhiFixtureHttp]::Requests.Count -eq 3) 'next launch ignored the update check interval'
    $config.extensions.bomzhikhi.config.automaticPluginUpdates = $false
    $config.extensions.bomzhikhi.config | Add-Member -NotePropertyName ptbUpdateRequestedAt -NotePropertyValue ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
    Save-Json $configPath $config
    $configHash = Hash $configPath
    [BomzhikhiFixtureHttp]::RefuseDownload = $false
    & $installedScript -Action Open | Out-Null
    Assert-QA ($launches.Count -eq 4 -and [BomzhikhiFixtureHttp]::Requests.Count -eq 6) 'successful update should launch the official new host'
    Assert-QA ((Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json).version -eq $newPlugin) 'downloaded plugin version was not activated'
    $updated = Get-Content -Raw -LiteralPath $statePath | ConvertFrom-Json
    Assert-QA ($updated.slot -eq $state.slot -and $updated.builds.Count -eq 2) 'plugin update changed managed host identity'
    Assert-QA ($updated.inventory -ccontains "file:${manifest}:$(Hash $manifest)") 'managed receipt did not record the active plugin hash'
    Assert-QA ((Hash $configPath) -eq $configHash -and (Hash $launcherReceipt) -eq $launcherHash) 'plugin update changed config or shortcut receipt'
    & $installedScript -Action Open | Out-Null
    Assert-QA ($launches.Count -eq 5 -and [BomzhikhiFixtureHttp]::Requests.Count -eq 6) 'manual request was not consumed by the check'
    $manualResult = @()
    & $installedScript -Action Open -CheckForPluginUpdate -InformationVariable manualResult | Out-Null
    Assert-QA ($launches.Count -eq 6 -and [BomzhikhiFixtureHttp]::Requests.Count -eq 8) 'explicit check ignored opt-out or downloaded an already installed version'
    Assert-QA (($manualResult -join ' ') -like "*up to date ($newPlugin)*") 'explicit check did not report the installed version'
    foreach ($artifact in 'plugin-stage','plugin-backup','plugin-update.json') {
        Assert-QA (-not (Test-Path -LiteralPath (Join-Path $managed $artifact))) "update left $artifact behind"
    }
    & $installedScript -Action Remove | Out-Null
    Assert-QA ((Hash (Join-Path $oldBuild 'resources/app.asar')) -eq $oldAsarHash -and
        (Hash (Join-Path $newBuild 'resources/app.asar')) -eq $newAsarHash) 'uninstall did not restore both validated host archives'
    Assert-QA (-not (Test-Path -LiteralPath $statePath) -and -not (Test-Path -LiteralPath $manifest) -and
        -not (Test-Path -LiteralPath $launcherReceipt)) 'uninstall left the updated payload, receipt or launcher artifacts'
    Assert-QA ((Get-Content -Raw -LiteralPath $profile) -ceq 'Saved role filter') 'fixture profile preference was lost'
    "PASS signed PTB host $oldVersion -> $newVersion, plugin $oldPlugin -> $newPlugin, opt-out, release routing, fallback, manual checks and uninstall"
} finally {
    $env:LOCALAPPDATA = $savedLocal
    $env:APPDATA = $savedRoaming
    if (Test-Path -LiteralPath $fixture) {
        $resolved = (Resolve-Path -LiteralPath $fixture).Path
        if ((Split-Path -Parent $resolved).TrimEnd('\') -eq $temp.TrimEnd('\') -and
            (Split-Path -Leaf $resolved) -match '^bomzhikhi-ptb-release-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
