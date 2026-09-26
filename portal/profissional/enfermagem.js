// Registros de enfermagem preservam a sessão médica; conclusão e guias ficam com o médico.
export function criarFluxoEnfermagem({estado,api,esc,dia,executar,recibo,formulario,campo,area,val,salvar,infusao,limparRecibo}){
  const hoje=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
  const select=(id,titulo,opcoes)=>`<label class="campo"><span>${titulo}</span><select id="${id}" aria-label="${titulo}" required>${opcoes}</select></label>`;
  const sessao=()=>select('en-sessao','Sessão do atendimento','<option value="">Carregando sessões…</option>');
  async function carregarSessoes(paciente,dataId,comMedicos=false){
    const data=document.getElementById(dataId),lista=document.getElementById('en-sessao');let geracao=0;
    const medico=comMedicos?document.getElementById('in-medico'):null;
    const tentarNovamente=document.createElement('button');
    tentarNovamente.type='button';tentarNovamente.className='secundario';tentarNovamente.textContent='Tentar carregar sessões novamente';tentarNovamente.hidden=true;
    lista.closest('label').after(tentarNovamente);
    async function atualizar(){
      const atual=++geracao,dataConsultada=data.value,erro=document.querySelector('#erro-dialogo');
      lista.disabled=true;lista.innerHTML='<option value="">Carregando sessões…</option>';tentarNovamente.hidden=true;
      if(medico){medico.disabled=true;medico.innerHTML='<option value="">Carregando médicos…</option>';}
      if(erro)erro.textContent='';
      try{
        const r=await api(`/posto/pacientes/${paciente}/enfermagem/contexto?data=${encodeURIComponent(dataConsultada)}`);
        if(atual!==geracao||!lista.isConnected||data.value!==dataConsultada)return;
        const sessoes=comMedicos?r.sessoes:r.sessoes.filter(a=>a.permiteEvolucaoEnfermagem===true);
        lista.innerHTML=(comMedicos?'<option value="">Escolha a sessão ou registro avulso</option><option value="avulso">Registro avulso — sem vínculo com sessão</option>':`<option value="">${sessoes.length?'Escolha a sessão BSV':'Nenhuma sessão BSV nesta data'}</option>`)+sessoes.map(a=>`<option value="${a.id}" data-medico="${a.profissionalId||''}" data-en-chegada="${esc(a.chegadaHora||'')}" data-en-fim="${esc(a.aposAplicacaoHora||'')}">Sessão #${a.id} · ${esc(a.dataHora.slice(11,16))} · ${esc(a.profissional||'Responsável não informado')}${a.fimAtendimentoEm?' · concluída':''}</option>`).join('');
        lista.disabled=false;
        if(medico){medico.innerHTML='<option value="">Escolha o médico responsável</option>'+r.medicos.map(m=>`<option value="${m.id}">${esc(m.nome)}</option>`).join('');medico.disabled=false;}
      }catch(e){
        if(atual!==geracao||!lista.isConnected||data.value!==dataConsultada)return;
        lista.innerHTML='<option value="">Sessões indisponíveis</option>';tentarNovamente.hidden=false;
        if(erro)erro.textContent=e.message;
      }
    }
    data.onchange=()=>{void atualizar();};tentarNovamente.onclick=()=>{void atualizar();};await atualizar();
    if(comMedicos)lista.onchange=()=>{const id=lista.selectedOptions[0]?.dataset.medico;if(id)document.querySelector('#in-medico').value=id;};
  }
  function vinculo(){const v=val('en-sessao');if(!v||document.querySelector('#en-sessao').disabled)throw new Error('Escolha a sessão ou informe que o registro é avulso.');return v==='avulso'?null:Number(v);}
  async function vincular(id){
    const f=estado().ficha,n=f.enfermagem.find(e=>e.id===id),p=f.paciente.id;
    formulario('Vincular evolução à sessão',`<p>Observação de ${dia(n.data)}. O vínculo preserva a data original, a conclusão do médico e as guias existentes.</p>${campo('en-data','Data da sessão',n.data,'date','required')}${sessao()}${area('en-motivo','Motivo do vínculo','',500)}`,()=>{const agendamentoId=vinculo();if(!agendamentoId)throw new Error('Escolha a sessão à qual pertence a evolução.');return salvar(`/posto/pacientes/${p}/enfermagem/${id}/vincular`,'vinculo-enfermagem-'+id,{agendamentoId,motivo:val('en-motivo')},p,'enfermagem');},'Vincular à sessão original');
    await carregarSessoes(p,'en-data');
  }
  async function registrarInfusao(anterior=null){
    const f=estado().ficha,p=f.paciente.id,c=anterior?.itens?.[0]?.checagem;
    const vias=['Endovenosa','Intramuscular','Subcutanea','Intradermica','Oral','Inalatoria','Topica','Outra'];
    const rotulosVias=['Endovenosa','Intramuscular','Subcutânea','Intradérmica','Oral','Inalatória','Tópica','Outra / conforme orientação'];
    const viaAnterior=anterior?.itens?.[0]?.via,indiceVia=typeof viaAnterior==='number'?viaAnterior:vias.indexOf(viaAnterior);
    formulario(anterior?'Revisar infusão devolvida':'Infusão com orientação médica externa',`<p>${anterior?`O médico devolveu a folha ${esc(anterior.numero)}: ${esc(anterior.motivoDevolucao)}. A folha e a assinatura anteriores permanecem no histórico; esta será uma nova versão.`:'Registre o que já foi realizado e a orientação recebida fora do sistema. Sua assinatura ficará na execução; o médico responsável assinará a validação depois.'}</p>${campo('in-data','Data da execução',c?.data||hoje(),'date','required')}${campo('in-hora','Hora da execução',c?.hora?.slice(0,5)||'','time','required')}${campo('in-data-prescricao','Data da prescrição / orientação',anterior?.data||hoje(),'date','required')}${campo('in-hora-prescricao','Hora da prescrição / orientação',anterior?.hora?.slice(0,5)||'','time','required')}${sessao()}${select('in-medico','Médico responsável','<option value="">Carregando…</option>')}${area('in-orientacao','Orientação médica recebida fora do sistema',anterior?.orientacaoExterna||'',2000)}${area('in-texto','Infusão realizada — descrição completa',anterior?.itens?.[0]?.descricao||'',20000)}<div class="grade">${select('in-via','Via de administração','<option value="">Escolha a via</option>'+vias.map((_,i)=>`<option value="${i}" ${indiceVia===i?'selected':''}>${rotulosVias[i]}</option>`).join(''))}${campo('in-diluente','Diluente',anterior?.itens?.[0]?.diluente||'SF 0,9%','text','maxlength="120"')}${campo('in-volume','Volume',anterior?.itens?.[0]?.volume||'','text','maxlength="60"')}${campo('in-tempo','Tempo de infusão',anterior?.itens?.[0]?.tempoInfusao||'1h','text','maxlength="60"')}</div><p class="alergias">Alergias: ${f.problemas.filter(a=>a.tipo==='Alergia'&&a.situacao!=='Descartado').map(a=>esc(a.descricao)).join('; ')||'nenhuma cadastrada; confira com o paciente.'}</p><label class="check"><input type="checkbox" id="in-conferiu" required>Conferi paciente, orientação médica, alergias e o procedimento realizado.</label>`,async()=>{
      const via=val('in-via');if(via==='')throw new Error('Escolha a via de administração.');
      const dados={pacienteId:p,medicoId:Number(val('in-medico')),agendamentoId:vinculo(),data:val('in-data'),hora:val('in-hora')+':00',dataPrescricao:val('in-data-prescricao'),horaPrescricao:val('in-hora-prescricao')+':00',texto:val('in-texto'),orientacao:val('in-orientacao'),diluente:val('in-diluente'),volume:val('in-volume'),tempo:val('in-tempo'),via:Number(via),confirmouAlergia:document.querySelector('#in-conferiu').checked,retificaPrescricaoId:anterior?.id||null};
      const chave='infusao-externa-'+p+(anterior?'-retificacao-'+anterior.id:''),r=await api(`/posto/pacientes/${p}/infusoes-externas`,recibo(chave,{dados}));limparRecibo(chave);document.querySelector('#dialogo').close();await infusao(r.id);
    },'Salvar registro e revisar assinatura');
    await carregarSessoes(p,'in-data',true);
    if(anterior){
      const sessao=document.querySelector('#en-sessao');sessao.value=anterior.agendamentoId&&[...sessao.options].some(o=>o.value===String(anterior.agendamentoId))?String(anterior.agendamentoId):'avulso';
      document.querySelector('#in-medico').value=String(anterior.profissionalId);
    }
  }
  return {sessao,carregarSessoes,vinculo,vincular,registrarInfusao};
}

