export function criarGestaoRegistros({estado,api,esc,dia,montar,executar,dialogo,toast,nav}){
  const main=document.querySelector('#conteudo');
  const modal=document.querySelector('#dialogo');
  let busca='',resultados=[],pacienteAtual=null;
  const numero=v=>String(v||'');
  const vazio=texto=>`<p class="gestao-vazio">${esc(texto)}</p>`;

  function telaBusca(){
    estado.pagina='gestao';estado.alterado=false;
    montar(`<header class="abertura"><div><span class="selo">Acesso do gerente</span><h1>Revisar registros</h1><p class="suave">Localize o paciente e confira cada registro antes de estornar ou cancelar.</p></div></header><section class="folha painel gestao-painel"><form id="gestao-busca"><label class="campo"><span>Nome do paciente</span><input id="gestao-termo" value="${esc(busca)}" minlength="3" maxlength="80" autocomplete="off" required></label><button type="submit">Buscar registros</button></form><p class="gestao-ajuda">O estorno do atendimento e o cancelamento da infusão preservam o histórico e a autoria. A prévia mostra vínculos e efeitos antes da confirmação.</p><div id="gestao-resultados">${resultados.length?resultados.map(p=>`<article class="gestao-linha"><div><strong>${esc(p.nome)}</strong><small>Nascimento: ${dia(p.nascimento)}</small></div><button class="secundario" data-gestao="paciente" data-id="${p.id}">Ver registros</button></article>`).join(''):busca?vazio('Nenhum paciente encontrado para esta busca.'):vazio('Busque um paciente para começar.')}</div><p class="erro" id="erro" role="alert"></p></section>`);
    document.querySelector('#gestao-busca').onsubmit=ev=>{ev.preventDefault();executar(async()=>{
      busca=document.querySelector('#gestao-termo').value.trim();
      resultados=await api('/gestao-registros/pacientes/buscar',{busca});
      telaBusca();
    });};
    nav();
  }

  async function abrir(){pacienteAtual=null;telaBusca();}

  async function paciente(id){
    const dados=await api(`/gestao-registros/pacientes/${id}`);
    pacienteAtual=dados.paciente;
    estado.pagina='gestao';
    montar(`<button class="discreto voltar" data-gestao="busca">← Busca de pacientes</button><header class="paciente-cabecalho"><span class="selo">Revisão administrativa</span><h1>${esc(dados.paciente.nome)}</h1><p>Nascimento: ${dia(dados.paciente.nascimento)}</p></header><section class="folha painel gestao-painel"><div class="gestao-secao"><h2>Atendimentos</h2><p class="suave">O estorno retira a sessão do fluxo operacional e anula as guias abertas.</p>${dados.atendimentos.length?dados.atendimentos.map(a=>`<article class="gestao-linha"><div><span class="selo">${esc(a.numero||'#'+a.id)}</span><strong>${dia(a.data)} · ${esc(a.modalidade)}</strong><small>${a.estornadoEm?'Estornado em '+dia(a.estornadoEm):'Atendimento ativo'}${a.agendamentoId?' · sessão #'+a.agendamentoId:''}</small></div><button class="secundario" data-gestao="atendimento" data-id="${a.id}" ${a.estornadoEm?'disabled':''}>${a.estornadoEm?'Estornado':'Revisar estorno'}</button></article>`).join(''):vazio('Nenhum atendimento encontrado.')}</div><div class="gestao-secao"><h2>Infusões</h2><p class="suave">O cancelamento preserva a folha, as assinaturas e a auditoria.</p>${dados.infusoes.length?dados.infusoes.map(p=>`<article class="gestao-linha"><div><span class="selo">${esc(p.numero)}</span><strong>${dia(p.data)} · ${esc(numero(p.hora).slice(0,5))}</strong><small>${p.canceladaEm?'Cancelada':p.devolvidaEm?'Devolvida':esc(p.situacao)}${p.origemEnfermagem?' · orientação externa':''}</small></div><button class="secundario" data-gestao="infusao" data-id="${p.id}" ${p.canceladaEm?'disabled':''}>${p.canceladaEm?'Cancelada':'Revisar cancelamento'}</button></article>`).join(''):vazio('Nenhuma infusão encontrada.')}</div><p class="erro" id="erro" role="alert"></p></section>`);
    nav();
  }

  const campoConfirmacao=numeroRegistro=>`<label class="campo"><span>Digite o número ${esc(numeroRegistro)} para confirmar</span><input id="gestao-confirmacao" autocomplete="off" required></label><label class="campo"><span>Motivo registrado na auditoria</span><textarea id="gestao-motivo" minlength="5" maxlength="500" required placeholder="Explique por que o registro deve sair do fluxo operacional."></textarea></label>`;
  function travar(botao,texto){botao.disabled=true;botao.textContent=texto;modal.setAttribute('aria-busy','true');}
  function destravar(botao,texto){botao.disabled=false;botao.textContent=texto;modal.removeAttribute('aria-busy');}

  async function previaAtendimento(id){
    const p=await api(`/gestao-registros/atendimentos/${id}/previa`);
    const efeitos=`<ul class="gestao-efeitos"><li>${p.guiasAnulaveis} guia(s) aberta(s) serão anuladas.</li><li>${p.agendamentoId?'A sessão #'+p.agendamentoId+' será liberada.':'Não há sessão vinculada.'}</li>${p.consultaRenovadaEm?'<li>Uma consulta de convênio foi renovada e não é revertida automaticamente.</li>':''}</ul>`;
    const opcoes=`${p.temCaixa?'<label class="check"><input id="gestao-caixa" type="checkbox">Desfazer lançamento no caixa</label>':''}${p.temPacote?'<label class="check"><input id="gestao-pacote" type="checkbox">Devolver sessão ao pacote</label>':''}${p.temInsumo?'<label class="check"><input id="gestao-insumo" type="checkbox">Devolver insumos ao estoque</label>':''}`;
    dialogo('Revisar estorno do atendimento',`<p><strong>${esc(p.paciente)}</strong> · ${esc(p.numero)} · ${dia(p.data)}</p><p>Confira os efeitos do estorno antes de continuar. O atendimento permanece no histórico.</p>${efeitos}${p.impedimento?`<p class="erro" role="alert">${esc(p.impedimento)}</p>`:`${opcoes}${campoConfirmacao(p.numero)}`}`,
      `<button class="secundario" data-fechar>Voltar</button>${p.impedimento?'':`<button id="gestao-estornar" class="perigo">Estornar atendimento</button>`}`);
    const botao=modal.querySelector('#gestao-estornar');if(!botao)return;
    botao.onclick=()=>executar(async()=>{
      travar(botao,'Estornando…');
      try{
        await api(`/gestao-registros/atendimentos/${id}/estornar`,{numeroConfirmado:modal.querySelector('#gestao-confirmacao').value,
          motivo:modal.querySelector('#gestao-motivo').value,desfazerCaixa:!!modal.querySelector('#gestao-caixa')?.checked,
          devolverSessaoDoPacote:!!modal.querySelector('#gestao-pacote')?.checked,
          devolverInsumoAoEstoque:!!modal.querySelector('#gestao-insumo')?.checked});
        modal.close();await paciente(pacienteAtual.id);toast('Atendimento estornado e registrado na auditoria.');
      }finally{destravar(botao,'Estornar atendimento');}
    });
  }

  async function previaInfusao(id){
    const p=await api(`/gestao-registros/infusoes/${id}/previa`);
    dialogo('Revisar cancelamento da infusão',`<p><strong>${esc(p.paciente||pacienteAtual?.nome)}</strong> · ${esc(p.numero)} · ${dia(p.data)}</p><dl class="gestao-dados"><div><dt>Situação</dt><dd>${esc(p.situacao)}</dd></div><div><dt>Itens</dt><dd>${p.itens}</dd></div><div><dt>Checagens</dt><dd>${p.checagens}</dd></div><div><dt>Assinaturas</dt><dd>${p.assinaturas}</dd></div></dl><p>O cancelamento preserva a folha e seu histórico.</p>${p.impedimento?`<p class="erro" role="alert">${esc(p.impedimento)}</p>`:campoConfirmacao(p.numero)}`,
      `<button class="secundario" data-fechar>Voltar</button>${p.impedimento?'':`<button id="gestao-cancelar" class="perigo">Cancelar infusão</button>`}`);
    const botao=modal.querySelector('#gestao-cancelar');if(!botao)return;
    botao.onclick=()=>executar(async()=>{
      travar(botao,'Cancelando…');
      try{
        await api(`/gestao-registros/infusoes/${id}/cancelar`,{numeroConfirmado:modal.querySelector('#gestao-confirmacao').value,
          versao:p.versao,motivo:modal.querySelector('#gestao-motivo').value});
        modal.close();await paciente(pacienteAtual.id);toast('Infusão cancelada e registrada na auditoria.');
      }finally{destravar(botao,'Cancelar infusão');}
    });
  }

  main.addEventListener('click',ev=>{
    const botao=ev.target.closest('[data-gestao]');if(!botao)return;
    const acao=botao.dataset.gestao,id=Number(botao.dataset.id);
    executar(async()=>{
      if(acao==='busca')telaBusca();
      else if(acao==='paciente')await paciente(id);
      else if(acao==='atendimento')await previaAtendimento(id);
      else if(acao==='infusao')await previaInfusao(id);
    });
  });
  return {abrir};
}
