param([switch]$Check)
$ErrorActionPreference = "Stop"
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc = Join-Path $framework 'csc.exe'
$flags = @('/nologo','/langversion:5','/codepage:65001','/platform:x64','/optimize+',
           "/lib:$framework\WPF",'/r:PresentationCore.dll,PresentationFramework.dll,WindowsBase.dll,System.Xaml.dll,System.Web.Extensions.dll,System.Windows.Forms.dll,System.Drawing.dll')
Push-Location -LiteralPath $PSScriptRoot
try {
    $sources = (Get-ChildItem -LiteralPath src -Filter '*.cs').FullName
    if ($Check) {
        & $csc @flags /target:exe /resource:src\Panel.xaml,Panel.xaml /main:PetitOverlay.Check /out:tests\Check.exe @sources tests\Check.cs
    } else {
        & $csc @flags /target:winexe /resource:src\Panel.xaml,Panel.xaml /out:PetitOverlay.exe @sources
    }
    if ($LASTEXITCODE -ne 0) { throw "Build failed." }
} finally { Pop-Location }
