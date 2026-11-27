import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const WINDOWS_CONVERT_SCRIPT = `
param([string]$Dir)
Add-Type -AssemblyName System.Drawing
$results = @()
$files = Get-ChildItem -Path $Dir -File | Where-Object { $_.Extension -match '^\\.(wmf|emf)$' }
foreach ($f in $files) {
  try {
    $img = [System.Drawing.Image]::FromFile($f.FullName)
    $rawW = [double]$img.Width
    $rawH = [double]$img.Height
    $dpiX = [double]$img.HorizontalResolution
    $dpiY = [double]$img.VerticalResolution
    if ($dpiX -le 0) { $dpiX = 96 }
    if ($dpiY -le 0) { $dpiY = 96 }

    # True screen pixel size at 96 DPI (WMF MathType files often use 1440/2540 DPI logical units!)
    $physW = [int][Math]::Round($rawW / $dpiX * 96.0)
    $physH = [int][Math]::Round($rawH / $dpiY * 96.0)
    if ($physW -le 0) { $physW = 48 }
    if ($physH -le 0) { $physH = 20 }

    # Render PNG at 3x physical size for crisp Retina MathType formulas (capped at 1600px)
    $scale = if ($physH -le 90) { 3 } else { 1.5 }
    $targetW = [int][Math]::Min(1600, [Math]::Max(1, [Math]::Round($physW * $scale)))
    $targetH = [int][Math]::Min(1600, [Math]::Max(1, [Math]::Round($physH * $scale)))

    $bmp = New-Object System.Drawing.Bitmap($targetW, $targetH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($img, 0, 0, $targetW, $targetH)

    $outPath = [System.IO.Path]::ChangeExtension($f.FullName, '.png')
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose()
    $bmp.Dispose()
    $img.Dispose()

    $id = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $results += @{ id = $id; width = $physW; height = $physH; ok = $true }
  } catch {
    $id = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
    $results += @{ id = $id; width = 0; height = 0; ok = $false; error = $_.Exception.Message }
  }
}
if ($results.Count -eq 0) {
  Write-Output '[]'
} else {
  $results | ConvertTo-Json -Compress
}
`;

/**
 * Batch-convert an array of { id, ext, buffer } WMF/EMF files (including MathType OLE equations)
 * to crisp PNG data URLs in a single native process invocation.
 *
 * Returns Map<id, { dataUrl, width, height, isInlineMath }>.
 */
export async function convertWmfBatchToPng(items) {
  const outputMap = new Map();
  if (!items || items.length === 0) return outputMap;

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'wmcp-wmf-'));
  try {
    // Write all WMF/EMF files into tempDir
    await Promise.all(
      items.map((item) =>
        fs.writeFile(path.join(tempDir, `${item.id}.${item.ext}`), item.buffer)
      )
    );

    let metaList = [];

    if (process.platform === 'win32') {
      const psScriptPath = path.join(tempDir, 'convert.ps1');
      await fs.writeFile(psScriptPath, WINDOWS_CONVERT_SCRIPT, 'utf8');
      const { stdout } = await execFileAsync(
        'powershell',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScriptPath, '-Dir', tempDir],
        { timeout: 30000, maxBuffer: 8 * 1024 * 1024 }
      );
      const trimmed = String(stdout || '').trim();
      if (trimmed) {
        const parsed = JSON.parse(trimmed);
        metaList = Array.isArray(parsed) ? parsed : [parsed];
      }
    } else {
      // Fallback for Linux/macOS: LibreOffice headless
      const inputPaths = items.map((item) => path.join(tempDir, `${item.id}.${item.ext}`));
      await execFileAsync(
        'soffice',
        ['--headless', '--convert-to', 'png', '--outdir', tempDir, ...inputPaths],
        { timeout: 30000 }
      );
      metaList = items.map((item) => ({ id: item.id, width: 0, height: 0, ok: true }));
    }

    for (const meta of metaList) {
      if (!meta?.ok || !meta.id) continue;
      const pngPath = path.join(tempDir, `${meta.id}.png`);
      try {
        const pngBuf = await fs.readFile(pngPath);
        const width = Number(meta.width || 0);
        const height = Number(meta.height || 0);
        // MathType inline equations typically have compact height (<= 75px)
        const isInlineMath = height > 0 ? height <= 75 && width <= 550 : true;
        outputMap.set(String(meta.id), {
          dataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
          width,
          height,
          isInlineMath,
        });
      } catch {
        // Skip if PNG file wasn't created
      }
    }
  } catch {
    // Graceful fallback: return whatever succeeded (empty map leaves unsupported badge)
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }

  return outputMap;
}
