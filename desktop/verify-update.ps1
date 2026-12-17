param(
    [Parameter(Mandatory = $true)][string]$From,
    [Parameter(Mandatory = $true)][string]$To
)
$ErrorActionPreference = 'Stop'
$fromFile = (Resolve-Path $From).Path
$toFile = (Resolve-Path $To).Path
$expected = (Get-FileHash -Algorithm SHA256 -LiteralPath $toFile).Hash
foreach ($mode in @('--verify-update-corrupt', '--verify-update')) {
    $run = [guid]::NewGuid().ToString()
    $folder = Join-Path ([IO.Path]::GetTempPath()) "Mebliarnyk\$run"
    $portable = Join-Path $folder 'portable'
    New-Item -ItemType Directory -Path $portable -Force | Out-Null
    $exe = Join-Path $portable 'Mebliarnyk.exe'
    Copy-Item -LiteralPath $fromFile -Destination $exe
    Copy-Item -LiteralPath $toFile -Destination (Join-Path $folder 'fixture.exe')
    $original = (Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash
    if ($original -eq $expected) { throw 'Test requires two different builds' }
    $hostProcess = Start-Process -FilePath $exe -ArgumentList $mode,$run -PassThru
    if (!$hostProcess.WaitForExit(90000)) {
        $hostProcess.Kill()
        throw "Timed out in $mode"
    }
    $log = Join-Path $folder 'check.log'
    if ($hostProcess.ExitCode -ne 0) {
        if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
        throw "Initial process failed in $mode"
    }
    if ($mode -eq '--verify-update-corrupt') {
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash -ne $original) {
            throw 'An unverified package changed the installed executable'
        }
        Get-Content -LiteralPath $log
        continue
    }

    $deadline = (Get-Date).AddSeconds(90)
    $marker = Join-Path $folder 'update-verified'
    while (!(Test-Path -LiteralPath $marker) -and (Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 250
    }
    Get-Content -LiteralPath $log
    if (!(Test-Path -LiteralPath $marker)) { throw 'The replacement process did not finish verification' }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash -ne $expected) {
        throw 'The installed executable did not match the update'
    }
    $before = (Get-Content -LiteralPath (Join-Path $folder 'test.mebliarnyk.json') -Raw | ConvertFrom-Json).document
    $after = (Get-Content -LiteralPath (Join-Path $folder 'updated.mebliarnyk.json') -Raw | ConvertFrom-Json).document
    $oldSofa = @($before.furniture.PSObject.Properties)
    $newSofa = @($after.furniture.PSObject.Properties)
    $oldRooms = @($before.rooms.PSObject.Properties)
    $newRooms = @($after.rooms.PSObject.Properties)
    if ($after.id -ne $before.id -or $oldRooms.Count -ne 1 -or $newRooms.Count -ne 1 -or
        $oldRooms[0].Name -ne $newRooms[0].Name -or $oldSofa.Count -ne 1 -or $newSofa.Count -ne 1 -or
        $oldSofa[0].Name -ne $newSofa[0].Name -or
        $oldSofa[0].Value.widthMm -ne 2200 -or $newSofa[0].Value.widthMm -ne 2370) {
        throw 'Project, room, sofa, or pending width edit did not survive the update'
    }
    Write-Output "Updated executable SHA-256: $expected"
    Write-Output "Project, room and sofa IDs survived. Pending width 2370 mm persisted. Evidence: $folder"
}
