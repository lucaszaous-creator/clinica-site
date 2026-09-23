# Google Analytics e conversões de contato do site institucional

Tags da clínica: **G-J1MTJLNVRS** (Analytics) e **AW-18453315168** (Ads),
com um único carregador no cabeçalho comum das páginas geradas. `analytics.py`
envia a conversão de WhatsApp ou telefone somente no clique do link. Cada ação
foi configurada no Ads como principal, com contagem de uma e valor zero;
visualização de página foi movida para secundária. Nenhuma ação prova uma
mensagem enviada, ligação atendida ou consulta confirmada. O portal de
assinaturas tem outro build e não recebe as tags.

A tag desativa a personalização de anúncios e a visualização automática de
página para o destino Ads. Não ativamos conversões otimizadas, não incluímos
conteúdo de mensagens, cadastros ou prontuários nos eventos e não vinculamos
a propriedade Analytics ao Ads.

O Nginx permite o carregador `gtag/js`, a inicialização pelo seu hash SHA-256 e
os destinos de medição necessários ao Analytics e Ads. Scripts locais arbitrários, eventos inline e `eval`
continuam bloqueados. A configuração segue a
[documentação de CSP do Google](https://developers.google.com/tag-platform/security/guides/csp).
Alterações na inicialização exigem atualizar o hash de `infra/nginx.conf`; o
teste de segurança detecta divergências.

## Publicação

O CI gera o pacote do branch `publicado` após as verificações. O atualizador
de conteúdo da VPS instala somente arquivos estáticos: **não troca a
configuração do Nginx**. Para ativar esta primeira integração, o administrador
deve aplicar também `infra/nginx.conf` à configuração montada no contêiner,
conferir `nginx -t` e recarregar o Nginx. Preservar uma cópia da configuração
anterior para reversão. Publicar apenas o HTML deixa a nova inicialização
bloqueada pelo hash da CSP anterior.

Depois, conferir no domínio público as duas configurações de tag e o cabeçalho
`Content-Security-Policy`, além de validar a coleta no Google Ads/Tag Assistant.
O acesso aos relatórios depende da conta Google da clínica.

## Verificação

O verificador exige exatamente uma inicialização e um carregador da tag por
página e continua rejeitando outros scripts. A suíte de navegador intercepta
o Google Analytics para não enviar as visitas de teste à propriedade real.
O teste sobre Nginx confere o hash, a execução da inicialização, o carregamento
simulado, os eventos de clique, a conexão de coleta simulada e o bloqueio dos
scripts não autorizados.

```text
python ferramentas/baixar-fontes.py
python construir.py --limpar
python verificar.py --autoteste
python verificar.py --publicar
python seo.py
python -m unittest discover -s tests -v
```

Os testes HTTP e de navegador continuam no CI existente, usando Nginx real.
