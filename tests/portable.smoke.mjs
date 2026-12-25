// Windows x64, no build: node tests/portable.smoke.mjs [path-to-trusted-zip]
// Checks the real Trial.cmd and native windows, not tray clicks or two physical PCs.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Requires Windows x64')
const zip = resolve(process.argv[2] || 'release/DeskPet-Windows-x64.zip')
const checksum = readFileSync(zip + '.sha256', 'utf8').trim()
const hash = createHash('sha256')
for await (const data of createReadStream(zip)) hash.update(data)
assert.equal(
  checksum,
  hash.digest('hex') + '  ' + basename(zip),
  'ZIP checksum or filename mismatch',
)

// Windows PowerShell provides .NET ZIP, process and TCP APIs without a global install.
// The job handle belongs only to this helper: on timeout the OS closes the handle
// and tears down this trial tree, never another DeskPet instance.
const check = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Get-Command Get-NetTCPConnection -ErrorAction Stop | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($env:TRIAL_ZIP, $env:TRIAL_ROOT)
$base = Join-Path $env:TRIAL_ROOT 'DeskPet'
$exe = Join-Path $base 'DeskPet.exe'
if (!(Test-Path -LiteralPath $exe) -or !(Test-Path -LiteralPath (Join-Path $base 'Trial.cmd'))) {
  throw 'Trial entry point missing'
}

Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.ComponentModel;
public static class TrialJob {
  // Windows x64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION; only LimitFlags is nonzero.
  [StructLayout(LayoutKind.Explicit, Size = 144)]
  struct Limits { [FieldOffset(16)] public uint Flags; }
  [DllImport("kernel32.dll", SetLastError=true)]
  static extern IntPtr CreateJobObject(IntPtr attributes, string name);
  [DllImport("kernel32.dll", SetLastError=true)]
  static extern bool SetInformationJobObject(IntPtr job, int type, ref Limits limits, int size);
  [DllImport("kernel32.dll", SetLastError=true)]
  static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", SetLastError=true)]
  static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
  [DllImport("kernel32.dll", SetLastError=true)]
  public static extern bool SetHandleInformation(IntPtr handle, uint mask, uint flags);
  [DllImport("kernel32.dll")]
  static extern bool CloseHandle(IntPtr handle);
  static IntPtr job;
  public static void Attach(Process p) {
    job = CreateJobObject(IntPtr.Zero, null);
    var limits = new Limits { Flags = 0x2000 }; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    if (job == IntPtr.Zero || !SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits))
        || !AssignProcessToJobObject(job, p.Handle)) throw new Win32Exception();
  }
  public static bool Owns(Process p) {
    bool member;
    return IsProcessInJob(p.Handle, job, out member) && member;
  }
  public static void Close() { if (job != IntPtr.Zero) CloseHandle(job); }
}
"@

function Owned([int]$number) {
  $p = [Diagnostics.Process]::GetProcessById($number)
  if (![TrialJob]::Owns($p) -or $p.Path -ne $exe) { throw 'Unexpected process on trial port' }
  return $p
}
function Listeners {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
}
function CheckHealth {
  $listener = @(Listeners)
  if ($listener.Count -ne 1 -or $listener[0].LocalAddress -ne '127.0.0.1') {
    throw 'Expected exactly one loopback listener'
  }
  $server = Owned $listener[0].OwningProcess
  $request = [Net.HttpWebRequest]::Create("http://127.0.0.1:$port/health")
  $request.Proxy = $null
  $request.Timeout = 2500
  $request.ReadWriteTimeout = 2500
  $request.KeepAlive = $false
  $request.AllowAutoRedirect = $false
  $response = $request.GetResponse()
  try {
    $text = [IO.StreamReader]::new($response.GetResponseStream()).ReadToEnd()
    if ($response.StatusCode -ne 200 -or $text -ne 'within-reach/1') { throw 'Invalid health response' }
  } finally { $response.Close() }
  return $server
}
function Connected {
  Get-NetTCPConnection -LocalAddress 127.0.0.1 -RemoteAddress 127.0.0.1 -RemotePort $port -State Established -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique
}
function CloseSeat($seat) {
  $seat.Refresh()
  if ($seat.HasExited -or ![TrialJob]::Owns($seat) -or $seat.Path -ne $exe -or !$seat.CloseMainWindow()) {
    throw 'Cannot gracefully close trial window'
  }
  if (!$seat.WaitForExit(10000) -or $seat.ExitCode -ne 0) { throw 'Abnormal desktop exit' }
}

# Hold the random port until our isolated command is ready to start.
$reserve = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$reserve.ExclusiveAddressUse = $true
$reserve.Start()
$port = $reserve.LocalEndpoint.Port
$env:PORT = [string]$port
$batch = $null
try {
  # .NET Framework sockets are inheritable. Keep the reservation in this process only.
  if (![TrialJob]::SetHandleInformation($reserve.Server.Handle, 1, 0)) { throw 'Port reservation failed' }
  # Block on stdin so no client can be created before job membership is established.
  $start = [Diagnostics.ProcessStartInfo]::new()
  $start.FileName = Join-Path $env:SystemRoot 'System32\cmd.exe'
  $start.WorkingDirectory = $base
  $start.Arguments = '/d /q /c "set /p TRIAL_GATE= && Trial.cmd"'
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardInput = $true
  $batch = [Diagnostics.Process]::Start($start)
  [TrialJob]::Attach($batch)
  $reserve.Stop()
  $batch.StandardInput.WriteLine('ready')
  $batch.StandardInput.Close()

  $timer = [Diagnostics.Stopwatch]::StartNew()
  do {
    if ($batch.HasExited) { throw "Trial.cmd exited early ($($batch.ExitCode))" }
    if ($timer.Elapsed.TotalSeconds -gt 35) { throw 'Timed out waiting for two connected native windows' }
    Start-Sleep -Milliseconds 350
    $seats = @(foreach ($number in (Connected)) {
      $p = Owned $number
      if ($p.MainWindowHandle -ne [IntPtr]::Zero -and $p.MainWindowTitle -like '*Within Reach*') { $p }
    })
  } until ($seats.Count -eq 2)
  $server = CheckHealth
  foreach ($seat in @('a','b')) {
    $file = Get-Item -LiteralPath (Join-Path $env:DESKPET_DATA "$seat\deskpet.bin")
    if (!$file.Length) { throw 'Empty isolated profile' }
  }
  $db = Join-Path $env:LOCALAPPDATA 'WithinReach\trial-server\world.sqlite'
  if (!(Test-Path -LiteralPath $db -PathType Leaf)) { throw 'Missing isolated database' }
  Write-Output 'PASS trial: two connected native windows, isolated profiles a/b, SQLite, loopback health'
  CloseSeat $seats[0]
  if ($batch.HasExited -or $seats[1].HasExited -or (CheckHealth).Id -ne $server.Id -or
      @(Connected) -notcontains $seats[1].Id) { throw 'Second seat or service stopped prematurely' }
  CloseSeat $seats[1]
  if (!$batch.WaitForExit(10000) -or $batch.ExitCode -ne 0 -or !$server.WaitForExit(5000) -or @(Listeners).Count) {
    throw 'Trial.cmd or service did not shut down'
  }
  Write-Output 'PASS trial: first exit retained service, second exit closed batch and listener'
} finally {
  [TrialJob]::Close()
  $reserve.Stop()
  if ($batch) { $batch.Dispose() }
}
`

const root = mkdtempSync(join(tmpdir(), '咫尺 便携测试-'))
try {
  const env = {
    ...process.env,
    TRIAL_ROOT: root,
    TRIAL_ZIP: zip,
    DESKPET_DATA: join(root, '临时 档案'),
    APPDATA: join(root, 'Roaming'),
    LOCALAPPDATA: join(root, 'Local'),
    TEMP: root,
    TMP: root,
    HOST: '127.0.0.1',
  }
  for (const name of Object.keys(env))
    if (
      /^(?:CARE_|ELECTRON_|NODE_OPTIONS$|DESKPET_SERVER$|DESKPET_MANAGED_PROFILE$|DATA_DIR$)/i.test(
        name,
      )
    )
      delete env[name]
  for (const path of [env.APPDATA, env.LOCALAPPDATA, env.DESKPET_DATA]) mkdirSync(path)
  const proc = spawnSync(
    join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', check],
    {
      env,
      windowsHide: true,
      timeout: 90000,
      encoding: 'utf8',
    },
  )
  if (proc.stdout) process.stdout.write(proc.stdout)
  if (proc.error) throw proc.error
  if (proc.status !== 0) throw Error(proc.stderr || 'Portable smoke test failed')
  console.log('PASS ZIP SHA-256:', checksum)
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 })
}
