$ErrorActionPreference = 'Stop'
$catalogo = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../../portal/profissional/treinamento/catalogo.json') -Raw | ConvertFrom-Json
$destino = Join-Path $PSScriptRoot '../../portal/profissional/treinamento/videos'
New-Item -ItemType Directory -Path $destino -Force | Out-Null
Push-Location $PSScriptRoot
try {
    foreach ($aula in $catalogo) {
        $saida = Join-Path $destino ($aula.id + '.mp4')
        Write-Host "Renderizando $($aula.id)"
        & npx remotion render src/index.ts $aula.id $saida --codec=h264 --crf=25 --concurrency=4 --log=error
        if ($LASTEXITCODE -ne 0) { throw "Falha ao renderizar $($aula.id)" }
        $capa = Join-Path $destino ($aula.id + '.png')
        & npx remotion still src/index.ts $aula.id $capa --frame=180 --log=error
        if ($LASTEXITCODE -ne 0) { throw "Falha ao renderizar capa de $($aula.id)" }
    }
} finally { Pop-Location }
