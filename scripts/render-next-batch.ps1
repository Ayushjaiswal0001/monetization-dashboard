$channels = @("biohacker","nexus")
foreach ($ch in $channels) {
  Get-ChildItem ".\queue\manifests\$ch-*.json" |
    Sort-Object { [int]([regex]::Match($_.BaseName, '(\d+)$').Value) } |
    Select-Object -Skip 25 -First 6 |
    ForEach-Object {
      $m = Get-Content $_.FullName -Raw | ConvertFrom-Json
      $seed = ([regex]::Match($m.id, '\d+')).Value
      $env:CHANNEL = $ch
      $env:SEED = $seed
      $out = "D:\monetization-dashboard\queue\$ch\short-$ch-$seed.mp4"
      if (-not (Test-Path $out)) { node .\scripts\run-shorts-pipeline.mjs }
    }
}
