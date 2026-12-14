# Run from Windows PowerShell or pwsh. No package installs, visible game,
# system-wide shortcuts or changes to the release files are required.
param(
    [ValidateSet('msedge', 'chrome')] [string[]] $Browser = @(),
    [string] $Fixtures = $env:FIX,
    [string] $MakerSource,
    [string] $Palette
)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$oldBrowser = $env:QA_BROWSER
$oldFixtures = $env:FIX
$oldNodePath = $env:NODE_PATH
if ($Fixtures) { $Fixtures = (Resolve-Path -LiteralPath $Fixtures).ProviderPath }
if ($MakerSource) { $MakerSource = (Resolve-Path -LiteralPath $MakerSource).ProviderPath }
if ($Palette) {
    if (!$MakerSource -or !$Fixtures) { throw 'Use -Palette with -MakerSource and -Fixtures for sparse checkouts.' }
    $Palette = (Resolve-Path -LiteralPath $Palette).ProviderPath
}

function Invoke-PetitTests([string[]] $Arguments) {
    & node @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Failed: node $Arguments" }
}

# Compile and run inside a fresh workspace. In particular -Check produces a
# stand-alone HTML file, so it must not overwrite the user's current build.
$temp = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).ProviderPath
$name = 'PetitOverlayVerify-' + [guid]::NewGuid().ToString('N')
$workspace = New-Item -ItemType Directory -Path (Join-Path $temp $name)
try {
    foreach ($folder in 'src','web','tests') {
        $dest = New-Item -ItemType Directory -Path (Join-Path $workspace.FullName $folder)
        Get-ChildItem -LiteralPath (Join-Path $project $folder) -File |
            Where-Object { $_.Extension -in '.cs','.xaml','.js','.cjs','.css','.html','.ps1' } |
            Copy-Item -Destination $dest.FullName
    }
    Copy-Item -LiteralPath (Join-Path $project 'build.ps1') -Destination $workspace.FullName
    $env:NODE_PATH = "$project\node_modules;$(Split-Path -Parent $project)\node_modules;$oldNodePath"
    $env:FIX = $Fixtures
    Push-Location -LiteralPath $workspace.FullName
    try {
        & .\build.ps1 -Check
        & .\tests\Check.exe --logic
        if ($LASTEXITCODE -ne 0) { throw 'Desktop logic checks failed.' }
        $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        & $csc /nologo /langversion:5 /codepage:65001 /platform:x64 /optimize+ /r:System.Web.Extensions.dll /out:tests\MapTests.exe src\MapReader.cs tests\MapTests.cs
        if ($LASTEXITCODE -ne 0) { throw 'Map test build failed.' }
        if ($Fixtures) { & .\tests\MapTests.exe $Fixtures }
        else { & .\tests\MapTests.exe }
        if ($LASTEXITCODE -ne 0) { throw 'Map import checks failed.' }
        & .\web\build.ps1 -Check
        if ($Browser.Count) { $env:QA_BROWSER = $Browser[0] }
        Invoke-PetitTests @('--test','--test-concurrency=3','tests/*.test.cjs')
        if ($MakerSource) {
            $compat = @('tests/upstream-compat.cjs', $MakerSource)
            if ($Fixtures) { $compat += $Fixtures }
            if ($Palette) { $compat += $Palette }
            Invoke-PetitTests $compat
        }
        foreach ($channel in $Browser) {
            $env:QA_BROWSER = $channel
            # Run the timing-sensitive tracking suites one at a time.
            foreach ($suite in 'center-ui','freeze-ui','plaza-ui','follow-ui','follow-host','language-ui','world-ui','webui','review-ui','release-ui','region-ui') {
                Write-Output "Testing $channel / $suite"
                Invoke-PetitTests @('--test',"tests/$suite.cjs")
            }
        }
    } finally { Pop-Location }
} finally {
    $env:FIX = $oldFixtures
    $env:QA_BROWSER = $oldBrowser
    $env:NODE_PATH = $oldNodePath
    $resolved = (Resolve-Path -LiteralPath $workspace.FullName).ProviderPath
    if ($resolved -eq (Join-Path $temp $name) -and $workspace.Name -eq $name) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
