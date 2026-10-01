// O horário é sugerido; a realização nunca é marcada automaticamente.
export function criarExecucaoDireta({api,recibo,limparRecibo,executar,dialogo,esc,recarregar,toast}){
  let folha=null,horarios=new Map(),horaComum='',data='',conferida=false,ocupado=false,primeiroId=null;
  const hoje=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
  function preparar(p){primeiroId=p.itens.find(i=>!i.checagem&&!i.suspensoEm)?.id??null;const feita=p.itens.find(i=>i.checagem);if(feita){horaComum=feita.checagem.hora.slice(0,5);primeiroId=null;}if(folha!==p.id){folha=p.id;horarios=new Map();horaComum=feita?.checagem.hora.slice(0,5)||'';data=feita?.checagem.data||hoje();conferida=false;}}
  function cabecalho(p){preparar(p);return `<section class="execucao-direta" aria-label="Conferência da execução"><h2>Execução de enfermagem</h2><p>O horário informado no primeiro item é aplicado a todos os medicamentos desta infusão.</p><label class="campo"><span>Data da execução</span><input id="direta-data" type="date" value="${esc(data)}" required></label><label class="check"><input id="direta-conferida" type="checkbox" ${conferida?'checked':''}>Conferi paciente, prescrição e alergias.</label><p class="suave">Marque o que ocorreu em cada medicamento. Nenhuma opção vem selecionada.</p></section>`;}
  function item(i){return `<div class="execucao-linha" data-execucao-item="${i.id}"><label class="campo hora-item"><span>Hora da execução</span><input type="time" data-hora-item="${i.id}"  aria-label="Hora de ${esc(i.descricao)}" value="${esc(horarios.get(i.id)??horaComum)}" required></label><fieldset class="execucao-opcoes"><legend>Executado?</legend>${[[0,'Sim'],[1,'Não'],[2,'Não executável']].map(([v,t])=>`<label><input type="radio" name="direta-${i.id}" value="${v}" data-direta="${i.id}">${t}</label>`).join('')}</fieldset></div>`;}
  function vincular(p){
    const dt=document.querySelector('#direta-data'),conf=document.querySelector('#direta-conferida');if(!dt||!conf)return;
    dt.onchange=()=>data=dt.value;conf.onchange=()=>conferida=conf.checked;
    const inputs=[...document.querySelectorAll('[data-hora-item]')];
    inputs.forEach((input,index)=>input.oninput=()=>{
      const anterior=horaComum;horarios.set(Number(input.dataset.horaItem),input.value);
      if(index===0){horaComum=input.value;for(const outro of inputs.slice(1)){const id=Number(outro.dataset.horaItem);outro.value=input.value;horarios.set(id,input.value);}}
    });
    for(const radio of document.querySelectorAll('[data-direta]'))radio.onchange=()=>{
      const id=Number(radio.dataset.direta),i=p.itens.find(i=>i.id===id),situacao=Number(radio.value);
      // Só a resposta confirmada pela API aparece como registro salvo.
      radio.checked=false;
      executar(async()=>{
        if(ocupado)return;
        const h=document.querySelector(`[data-hora-item="${id}"]`);let hora=h.value;
        const gravar=async(justificativa='')=>{
          if(!data||!hora||!conferida)throw new Error('Preencha a data e a hora e confirme a conferência de paciente, prescrição e alergias.');
          if(situacao!==0&&!justificativa.trim())throw new Error('Informe a justificativa.');
          if(ocupado)return;ocupado=true;
          document.querySelectorAll('[data-direta]').forEach(r=>r.disabled=true);
          try{
            const chave='checagem-'+id;
            await api(`/posto/infusoes/${p.id}/checar`,recibo(chave,{itemId:id,versao:p.versao,situacao,data,hora:hora+':00',justificativa,alergiaObservada:null,confirmouAlergia:true,motivoRetificacao:null}));
            limparRecibo(chave);document.querySelector('#dialogo')?.close();await recarregar(p.id);toast('Execução registrada com sua identificação.',true);
          }finally{ocupado=false;document.querySelectorAll('[data-direta]').forEach(r=>r.disabled=false);}
        };
        if(situacao===0){await gravar();return;}
        dialogo(situacao===2?'Justificar item não executável':'Justificar item não realizado',`<h3>${esc(i.descricao)}</h3><p>A justificativa é obrigatória para esta resposta.</p><label class="campo"><span>Justificativa</span><textarea id="direta-justificativa" maxlength="1000" required placeholder="Descreva o que impediu a execução"></textarea></label><label class="campo"><span>Data da execução</span><input id="direta-data-motivo" type="date" value="${esc(data)}" required></label><label class="campo"><span>Hora da execução</span><input id="direta-hora-motivo" type="time" value="${esc(hora)}" required></label><label class="check"><input id="direta-conferida-motivo" type="checkbox" ${conferida?'checked':''}>Conferi paciente, prescrição e alergias.</label>`,'<button class="secundario" data-fechar>Voltar</button><button id="direta-salvar">Salvar justificativa</button>');
        document.querySelector('#direta-salvar').onclick=()=>executar(async()=>{const j=document.querySelector('#direta-justificativa').value.trim();if(!j)throw new Error('Informe a justificativa.');data=document.querySelector('#direta-data-motivo').value;hora=document.querySelector('#direta-hora-motivo').value;conferida=document.querySelector('#direta-conferida-motivo').checked;horarios.set(id,hora);await gravar(j);});
        document.querySelector('#direta-justificativa').focus();
      });
    };
  }
  return {cabecalho,item,vincular};
}
