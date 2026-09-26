# Vídeos do treinamento

As 23 aulas usam o catálogo de `portal/profissional/treinamento/catalogo.json`. Cada passo mostra uma captura do **portal real**, aberto pelo Playwright em um servidor local. As respostas da API são fictícias e ficam somente na memória do processo; o roteiro não acessa a produção nem usa dados de pacientes. A pessoa, as datas, os documentos e os procedimentos são exemplos sem valor clínico.

## Reproduzir

Na pasta deste projeto:

```powershell
npm ci
npx playwright install chromium
node capturar-demo.mjs
npm run lint
npm run render:aulas
node validar-aulas.mjs --mosaico
```

`capturar-demo.mjs` percorre a interface de médico, enfermagem e termos do paciente e grava PNGs em `public/capturas/`. O `manifesto.json` associa três capturas reais a cada aula. A captura falha quando falta uma rota fictícia ou um passo do catálogo não tem imagem. O Remotion também falha se uma captura necessária estiver ausente, sem recorrer a telas desenhadas.

O Playwright clica, preenche e navega no DOM verdadeiro do portal. O MP4 apresenta os estados resultantes e marca visualmente a ação de cada passo. É uma montagem didática dessas interações, não uma gravação contínua da sessão.

`render-aulas.ps1` exporta os 23 MP4s e as miniaturas em 1280 × 720 na pasta `portal/profissional/treinamento/videos/`. Cada vídeo tem 26 segundos e três passos de 7,5 segundos. As miniaturas usam um quadro da demonstração, não o cartão de abertura. `validar-aulas.mjs` verifica duração, codec, dimensão e tamanho de cada MP4 e PNG; `--mosaico` também produz uma imagem de conferência visual das capas. Sem `--mosaico`, a validação não precisa de Chromium.

## Limite da demonstração

A aula **Assinatura com SafeID** mostra a fila, o documento e o botão real do portal. A autorização no serviço externo e o arquivamento não foram executados no ambiente fictício. O próprio vídeo marca essa etapa como pendente. A assinatura dos termos do paciente é demonstrada somente na API local fictícia, sem gerar documento ou consentimento real.

A aula **Devolver e revisar infusão externa** percorre a devolução com motivo pelo médico e a criação de uma nova versão pela enfermagem. A nova versão fica aguardando SafeID; nenhuma assinatura externa é executada.

As capturas demonstram as telas e ações disponíveis para cada perfil. O profissional deve conferir paciente, dados e permissões ao usar o sistema real.
