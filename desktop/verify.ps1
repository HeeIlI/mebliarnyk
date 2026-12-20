param([Parameter(Mandatory = $true)][string]$Executable)
$ErrorActionPreference = 'Stop'
$run = [guid]::NewGuid().ToString()
$folder = Join-Path ([IO.Path]::GetTempPath()) "Mebliarnyk\$run"
$log = Join-Path $folder 'check.log'
$exe = (Resolve-Path $Executable).Path
foreach ($mode in @('--verify-write', '--verify-read')) {
  $process = Start-Process -FilePath $exe -ArgumentList $mode,$run -WindowStyle Hidden -PassThru
  if (!$process.WaitForExit(90000)) {
    $process.Kill()
    throw "Window timed out during $mode"
  }
  if (Test-Path $log) { Get-Content $log }
  if ($process.ExitCode -ne 0) { throw "Window failed during $mode ($($process.ExitCode))" }
}
$project = Get-Content (Join-Path $folder 'test.mebliarnyk.json') -Raw | ConvertFrom-Json
$items = @($project.document.furniture.psobject.Properties)
$rooms = @($project.document.rooms.psobject.Properties)
if ($project.format -ne 'mebliarnyk' -or $rooms.Count -ne 1 -or $items.Count -ne 1 -or
    $items[0].Value.categoryId -ne 'sofa' -or $items[0].Value.widthMm -ne 2200) {
  throw 'Export did not contain one room and one measured sofa'
}
Copy-Item (Join-Path $folder 'window.png') (Join-Path (Split-Path $exe) 'window.png')
if (Test-Path (Join-Path $folder 'render.png')) {
  Copy-Item (Join-Path $folder 'render.png') (Join-Path (Split-Path $exe) 'render.png')
}
Get-FileHash $exe -Algorithm SHA256 | Format-List
