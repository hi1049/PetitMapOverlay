param([switch]$Check, [switch]$Package)
$ErrorActionPreference='Stop'
if ($Check -and $Package) {throw 'Build the test host and the release package separately.'}
$framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc=Join-Path $framework 'csc.exe'
Push-Location -LiteralPath $PSScriptRoot
try {
    $html=Get-Content -LiteralPath 'index.html' -Raw -Encoding utf8
    $version=[regex]::Match($html,'<span id="appVersion">v([0-9]+\.[0-9]+\.[0-9]+)</span>').Groups[1].Value
    if (!$version) { throw 'Set appVersion in index.html to vMAJOR.MINOR.PATCH.' }
    $css=Get-Content -LiteralPath 'theme.css' -Raw -Encoding utf8
    $html=$html.Replace('<link rel="stylesheet" href="theme.css">',"<style>$css</style>")
    $hashes=New-Object 'System.Collections.Generic.List[string]'
    $sha=[Security.Cryptography.SHA256]::Create()
    try {
    foreach($name in @('strings-ui','strings-editor','strings-app','i18n','planets','catalog','rules','map','scenery','workshop','shore','plaza','paint','terrain','detect','geometry','capture','motion','lattice','flower','perimeter','camera','release','file-guard','region','relocate','app')){
        $js=Get-Content -LiteralPath "$name.js" -Raw -Encoding utf8
        # Match the browser's HTML newline normalization for inline script hashes.
        $normalized=$js -replace "\r\n?", "`n"
        $digest=$sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($normalized))
        $hashes.Add("'sha256-"+[Convert]::ToBase64String($digest)+"'")
        $html=$html.Replace("<script src=""$name.js""></script>","<script>$js</script>")
    }
    } finally { $sha.Dispose() }
    $html=$html.Replace("script-src 'self';", "script-src "+($hashes -join ' ')+";")
    if ($html.Contains('<script src=') -or !$html.Contains("script-src 'sha256-")) { throw 'Incomplete HTML bundle.' }
    $entry=Join-Path (Split-Path $PSScriptRoot) 'PetitOverlay.html'
    [IO.File]::WriteAllText($entry,$html,[Text.UTF8Encoding]::new($false))
    $flags=@('/nologo','/langversion:5','/codepage:65001','/platform:x64','/optimize+',
           "/lib:$framework\WPF",'/r:PresentationCore.dll,PresentationFramework.dll,WindowsBase.dll,System.Xaml.dll,System.Web.Extensions.dll,System.Windows.Forms.dll,System.Drawing.dll',
           "/resource:$entry,Web.html",'/main:PetitOverlay.WebHost')
    $files=@('WebHost.cs','GridHost.cs','LocalBridge.cs','..\src\MapReader.cs','..\src\Plan.cs','..\src\Overlay.cs','..\src\Projection.cs')
    $stamp=Join-Path ([IO.Path]::GetTempPath()) ('PetitVersion-'+[guid]::NewGuid().ToString('N')+'.cs')
    try {
        [IO.File]::WriteAllText($stamp,"[assembly:System.Reflection.AssemblyFileVersion(""$version.0"")]`n[assembly:System.Reflection.AssemblyInformationalVersion(""$version"")]")
        $files+=$stamp
        if($Check) {
            & $csc @flags /target:exe /d:TEST_HOST /out:..\tests\WebHarness.exe @files
        } else {
            & $csc @flags /target:winexe /out:..\PetitOverlayWeb.exe @files
        }
        if($LASTEXITCODE -ne 0){ throw 'Web helper build failed.' }
    } finally {
        if(Test-Path -LiteralPath $stamp){Remove-Item -LiteralPath $stamp}
    }
    if ($Package) {
        $root=Split-Path -Parent $PSScriptRoot
        # Keep only the public manuals and figures beside the two binaries
        # in the archive, independent of the source checkout layout.
        $docs=Join-Path $root 'docs'
        $manuals=@('웹 사용법.md','자료 출처.md','웹-미리보기.png','지형-편집.png','남서-해안.png','중앙-광장.png')
        $paths=@((Join-Path $root 'PetitOverlayWeb.exe'),$entry)
        $paths+=@($manuals | ForEach-Object { Join-Path $docs $_ })
        $files=@($paths | ForEach-Object { Split-Path -Leaf $_ })
        $assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($paths[0]))
        $page=$assembly.GetManifestResourceStream('Web.html')
        if (!$page) {throw 'Missing embedded web page.'}
        try {
            if ((Get-FileHash -InputStream $page).Hash -ne (Get-FileHash -LiteralPath $entry).Hash) {
                throw 'The desktop helper does not contain the new web page.'
            }
        } finally { $page.Dispose() }
        # Validate every entry before replacing an existing distribution.
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $archive=Join-Path $root 'PetitOverlayWeb.zip'
        $temp=Join-Path $root ('PetitOverlayWeb-'+[guid]::NewGuid().ToString('N')+'.zip')
        try {
            Compress-Archive -LiteralPath $paths -DestinationPath $temp -ErrorAction Stop
            $zip=[IO.Compression.ZipFile]::OpenRead($temp)
            try {
                if ($zip.Entries.Count -ne $files.Count) {throw 'Unexpected ZIP contents.'}
                foreach ($source in $paths) {
                    $name=Split-Path -Leaf $source
                    $stream=$zip.GetEntry($name).Open()
                    try {
                        if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $source).Hash) {
                            throw "ZIP file mismatch for $name"
                        }
                    } finally { $stream.Dispose() }
                }
            } finally { $zip.Dispose() }
            Move-Item -LiteralPath $temp -Destination $archive -Force
            Write-Output "Verified embedded HTML and $($files.Count) files in $archive"
        } finally {
            if (Test-Path -LiteralPath $temp) {Remove-Item -LiteralPath $temp}
        }
    }
} finally {Pop-Location}
