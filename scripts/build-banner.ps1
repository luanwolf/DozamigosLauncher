# Regenerates the README banner in the same card style as the other Heyash repos (GlowBar, LED Controller, Tela Auxiliar):
# dark rounded card, glow behind the app icon, name and one line about the app. Saved as UTF-8 with BOM for the accents.
#   powershell -ExecutionPolicy Bypass -File scripts/build-banner.ps1

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'assets/banner.png'
$w = 1040; $h = 300
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'; $g.InterpolationMode = 'HighQualityBicubic'

function Col([string]$hex, [int]$a = 255) { [System.Drawing.Color]::FromArgb($a, [System.Drawing.ColorTranslator]::FromHtml($hex)) }
function Round([float]$x, [float]$y, [float]$cw, [float]$ch, [float]$r) {
    $p = New-Object System.Drawing.Drawing2D.GraphicsPath; $d = 2 * $r
    $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc($x + $cw - $d, $y, $d, $d, 270, 90)
    $p.AddArc($x + $cw - $d, $y + $ch - $d, $d, $d, 0, 90); $p.AddArc($x, $y + $ch - $d, $d, $d, 90, 90)
    $p.CloseFigure(); $p
}

# dark card with a violet glow behind the icon
$card = Round 0 0 $w $h 28
$g.FillPath((New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0, 0), (New-Object System.Drawing.Point $w, $h), (Col '#221A30'), (Col '#120F18')), $card)
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath; $glow.AddEllipse(-60, -90, 460, 480)
$pb = New-Object System.Drawing.Drawing2D.PathGradientBrush $glow
$pb.CenterColor = Col '#A855F7' 95; $pb.SurroundColors = @((Col '#A855F7' 0))
$g.SetClip($card); $g.FillPath($pb, $glow); $g.ResetClip()

$icon = [System.Drawing.Image]::FromFile((Join-Path $root 'src-tauri/icons/icon.png'))
$g.DrawImage($icon, 54, 50, 200, 200)
$icon.Dispose()

$white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$g.DrawString('Dozamigos Launcher', (New-Object System.Drawing.Font 'Segoe UI Variable Display Semibold', 50), $white, 286, 74)
$g.DrawString("Launcher em português para Fortnite e Epic Games:`nloja, contas, Salve o Mundo e lhamas", (New-Object System.Drawing.Font 'Segoe UI Variable Text', 17), (New-Object System.Drawing.SolidBrush (Col '#C9BFD9')), 293, 160)

$g.Dispose()
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Host "wrote $out ($w x $h)"
