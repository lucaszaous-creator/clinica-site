# Consultório no tablet

Entrada: `/profissional/`, no mesmo host privado do portal. Requer a API clínica
do repositório `Clinica`, com `Portal:AtendimentoHabilitado=true`. Não publicar
esta pasta junto do site institucional: ela faz parte do pacote `portal-release`.

O profissional vê sua agenda, evolução, histórico, prescrições em texto livre,
infusões e mapa corporal. Copiar traz conteúdo para revisão; salvar mantém o
registro anterior. Ao salvar a sessão médica, conclui o atendimento e gera as guias aplicáveis.
Modelos de pontos cadastrados aqui ficam vinculados ao paciente.

## Áreas de trabalho

A navegação separa trabalho do dia (agenda, fila de infusões e pendências),
prontuário (pacientes, documentos para assinar e modelos) e termos presenciais.
A página atual é identificada também para leitores de tela. No celular, as áreas
autorizadas se organizam em linhas visíveis, com alvos de toque preservados.

“Documentos” usa os rascunhos próprios de `GET /api/posto/pendencias` e abre
diretamente a aba de documentos da ficha. Documentos já emitidos são consultados
pela ficha do paciente; a lista de pendências não se apresenta como catálogo de
todos os documentos.

A fila de infusões usa `GET /api/posto/infusoes`. O `resumo` traz as contagens
globais por etapa autorizada e `acaoPendente` identifica a próxima ação de cada
linha: execução, assinatura da enfermagem, assinatura médica, regularização do
arquivamento ou revisão de rascunho. O portal mantém a leitura de `situacao`
quando os campos aditivos ainda não estão disponíveis. Assinatura recebida com
arquivamento pendente é apresentada como conferência, sem solicitar nova assinatura.
Quando o médico devolve uma infusão externa assinada, a fila mostra o motivo à
enfermagem responsável. A revisão cria outra folha vinculada; o PDF original
continua no histórico e a nova folha exige novamente as duas assinaturas. Essa
ação depende da migration `20260926120000_DevolucaoInfusaoExterna` no backend.

## Treinamento

O menu **Ajuda → Treinamento** abre aulas em vídeo para as funções do consultório.
A busca, os filtros e a lista de aulas funcionam também no celular. Os vídeos são
renderizados com Remotion a partir de capturas da interface real em um servidor
local com API e paciente fictícios; nenhuma captura acessa dados de produção.
A aula SafeID identifica a autorização externa como etapa não executada na
demonstração. Os comandos para recapturar, renderizar e validar estão em
`ferramentas/treinamento-remotion/README.md`.

## Enfermagem e conclusão da sessão

O médico usa “Salvar sessão”, que conclui a parte médica e gera as guias aplicáveis.
Em BSV e BSV + acupuntura, a evolução de enfermagem ausente continua pendente e pode
ser registrada depois. “Salvar sessão” na enfermagem salva somente suas observações,
preservando a conclusão médica e as guias. O formulário tem uma data e uma sessão,
dois blocos iniciais de hora/evolução e permite adicionar ou remover blocos (até 20
por envio). Cada bloco preenchido gera uma evolução própria com autoria, sinais e
intercorrência próprios. Blocos vazios são ignorados; os preenchidos são gravados
em uma transação, com recibo de repetição segura. Retificações continuam individuais.
O campo de alergia fica visível ao lado do botão Nega, sem resposta pré-selecionada.
Nega registra “Alergia: NEGA.” no texto daquela evolução, sem cadastrar uma alergia
falsa nem remover alertas anteriores. O servidor recusa negativa e descrição de
alergia simultâneas; a escolha não substitui o preenchimento da evolução.
Publicar esta interface somente após a API oferecer POST
`/api/posto/pacientes/{id}/enfermagem/observacoes`.
Registros avulsos podem ser vinculados depois à sessão original, mesmo concluída,
com justificativa e auditoria. A seleção da sessão é explícita.

Infusão realizada com orientação médica externa é registrada pela enfermagem e
assinada na área de execução. O responsável recebe a pendência para validar e
assinar o mesmo PDF, preservando a assinatura anterior. Não há conclusão de
atendimento nessa operação. Implantar junto da API com a migration
`20260917185911_EnfermagemVinculadaEValidacaoInfusao` e o serviço de conclusão por prazo.

Design: tokens de `Clinica/tokens`, logo original do site, superfícies planas,
azul-royal, controles para toque e navegação por teclado. Ao atualizar os tokens,
copiar os três arquivos de origem e verificar o espelho no repositório Clinica.
O desenho do corpo vem da API, da mesma definição usada pelo desktop e pelo PDF.

Sem Analytics, fontes externas, service worker, cache de prontuário, localStorage
ou sessionStorage. O rascunho existe em memória até Salvar evolução. Mudanças de
visibilidade escondem os dados e revalidam a sessão. A entrega ao paciente no
portal bloqueia o consultório, inclusive nas outras abas. Inatividade exige login.
O consultório envia `POST /api/clinico/atividade` após interação real de teclado ou
ponteiro (no máximo a cada 45 segundos) e aguarda a resposta antes de gravar dados
clínicos. Leituras e verificações automáticas não renovam o prazo. Após 15 minutos
sem interação, chama `POST /api/sair`, limpa a tela e exige nova entrada; a API
também deve expirar a atividade clínica nesse prazo para proteger o refresh quando
a rede falhar. As abas do mesmo navegador compartilham apenas o sinal de atividade,
sem transmitir dados clínicos.

PDF.js é empacotado localmente, com versão travada no package-lock e licença
Apache 2.0. `npm ci` e `python ferramentas/preparar-pdf-portal.py` preparam os
arquivos; o empacotamento também os prepara. A via é renderizada por página,
sem iframe, aba avulsa, scripts do PDF ou download automático. Fechar o diálogo
ou mudar o acesso elimina o visualizador e seus dados da interface. Texto extraído
fica disponível para leitura acessível.

SafeID: somente URL de autorização e identificador opaco chegam ao navegador.
O retorno exige a sessão original e confirmação em POST protegido. A assinatura
fica desativada até a configuração/homologação no backend; não existe assinatura
simulada apresentada como válida. Infusões assinadas no desktop também exibem
seu estado real.

Em 16/09/2026, a assinatura foi confirmada na homologação e a correção da cadeia
de certificados foi aplicada ao serviço de produção. A primeira assinatura em
produção ainda precisa ser conferida pelo titular. Evidências e escopo em
[`docs/safeid-producao-2026-09-16.md`](../../docs/safeid-producao-2026-09-16.md).

## Verificação

`node ferramentas/testar-interface-clinico.mjs` usa um contrato fictício obtido da
API de demonstração: cópia, pontos, modelos, texto livre, reenvio idempotente,
conclusão, modo paciente, XSS, largura de 320–1180 px, fonte 200% e axe/WCAG.
Os testes HTTP e de banco estão no Clinica. O CI do portal executa os percursos
antigo e novo antes do empacotamento.

Para usar a demonstração real, executar `tools/iniciar-demo-tablet.ps1 -Site ...`
no Clinica e entrar em `/profissional/` com `medica.demo` / `TabletDemo#2026`.
Essas credenciais só são criadas no modo Development com banco fictício isolado.
