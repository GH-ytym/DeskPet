# Invoke via archive-win.mjs. Paths are passed as environment variables, not shell fragments.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
$root = $env:DESKPET_BUNDLE
$archive = $env:DESKPET_ZIP
$manifest = Get-Content -LiteralPath (Join-Path $root 'DeskPet.manifest.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$source = Join-Path $root 'DeskPet'
$written = [IO.Compression.ZipFile]::Open($archive, 'Create')
try {
  foreach ($item in $manifest) {
    if ($item.file -notmatch '^[a-zA-Z0-9_.+/-]+$' -or $item.file -match '(^|/)\.\.(/|$)|^/') {
      throw "Invalid file name: $($item.file)"
    }
    $path = Join-Path $source $item.file
    $entry = $written.CreateEntry("DeskPet/$($item.file)", [IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = [DateTimeOffset]'2000-01-01T00:00:00+00:00'
    $file = [IO.File]::OpenRead($path)
    try {
      $sink = $entry.Open()
      try { $file.CopyTo($sink) } finally { $sink.Dispose() }
    } finally {
      $file.Dispose()
    }
  }
} finally {
  $written.Dispose()
}
$check = [IO.Compression.ZipFile]::OpenRead($archive)
$sha = [Security.Cryptography.SHA256]::Create()
try {
  if ($check.Entries.Count -ne $manifest.Count) { throw 'Incomplete archive.' }
  foreach ($item in $manifest) {
    $stream = $check.GetEntry("DeskPet/$($item.file)").Open()
    try {
      $sum = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '')
      if ($sum -ne $item.sha256) { throw "Hash mismatch: $($item.file)" }
    } finally {
      $stream.Dispose()
    }
  }
} finally {
  $check.Dispose()
  $sha.Dispose()
}
Write-Host "Verified $($manifest.Count) files."
