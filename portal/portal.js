const app = document.querySelector('#app');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data = value => value ? value.slice(0,10).split('-').reverse().join('/') : 'Não informado';
const rotulo = {pendente:'Aguardando assinatura',preparado:'Aguardando assinatura',recebido:'Assinatura recebida · arquivando',finalizando:'Assinatura recebida · arquivando',assinado:'Assinado',arquivado:'Assinado e arquivado',falha:'Assinatura recebida · verificar arquivamento',recusado:'Recusa registrada',encerrado:'Coleta encerrada',expirado:'Prazo encerrado'};
const momento = value => value ? new Date(value).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}) : '';
const tom = estado => ['arquivado','assinado'].includes(estado)?'sucesso':['recebido','finalizando','falha'].includes(estado)?'atencao':'pendente';
let csrf, sessao, timer, prazoTimer, geracao = 0, vista = 0, retorno = 0, pagina = '', coletas = [], assinatura = null, atualizarPainel = null;
const enviosAtivos = new WeakSet();
const protecao=document.querySelector('#protecao');
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('clinica-tablet-bloqueio') : null;
function aviso(text) { const el = document.querySelector('#erro'); if(el){el.textContent = text; el.scrollIntoView({block:'nearest'});} }
function montar(html, nome) { clearTimeout(timer); clearInterval(prazoTimer); atualizarPainel=null; vista++; pagina=nome; if(nome==='entrada'||nome==='bloqueado'||nome==='paciente')document.querySelector('#acesso-clinico').hidden=true; app.innerHTML=html; if(!document.hidden){app.focus({preventScroll:true});window.scrollTo(0,0);} }
const erro = '<p id="erro" class="erro" role="alert"></p>';
async function api(path, body) {
  const versao=geracao;
  const response = await fetch('/api'+path, {method:body === undefined ? 'GET':'POST', credentials:'same-origin',cache:'no-store',headers:body === undefined ? {} : {'Content-Type':'application/json','X-CSRF-TOKEN':csrf},body:body === undefined ? undefined : JSON.stringify(body)});
  if(versao!==geracao)throw new Error('O acesso mudou. Aguarde a tela atual.');
  if(!response.ok) {
    const message = await response.json().catch(()=>({}));
    if(response.status===401 || response.status===403){ geracao++;coletas=[]; assinatura=null; montar('<div class="card entrada"><h1>Acesso protegido</h1><p>Entre novamente com a conta da equipe.</p><button id="reentrar">Entrar</button></div>','bloqueado');document.querySelector('#reentrar').onclick=()=>iniciar(true); }
    throw new Error(message.erro || (response.status===429 ? 'Muitas tentativas. Aguarde um minuto antes de tentar novamente.':'Não foi possível concluir. Confira a conexão e tente novamente.'));
  }
  return response.status===204 ? null : response.json().catch(()=>null);
}
function executar(action) { return async event => {
  event?.preventDefault();
  const botao=event?.submitter || (event?.currentTarget?.tagName==='BUTTON' ? event.currentTarget:null);
  const form=event?.currentTarget?.tagName==='FORM' ? event.currentTarget : botao?.form;
  const alvo=form||botao;
  if(alvo&&enviosAtivos.has(alvo))return;
  if(alvo)enviosAtivos.add(alvo);
  const botoes=form?[...document.querySelectorAll('button')].filter(b=>b.form===form&&b.type==='submit'):botao?[botao]:[];
  const desabilitados=botoes.map(b=>[b,b.disabled]);
  for(const b of botoes)b.disabled=true;
  if(form)form.setAttribute('aria-busy','true');
  try{aviso('');await action(event);}catch(e){aviso(e.message);}finally{
    if(alvo)enviosAtivos.delete(alvo);
    if(form?.isConnected)form.removeAttribute('aria-busy');
    for(const [b,desabilitado] of desabilitados)if(b.isConnected)b.disabled=desabilitado;
  }
}; }
function avisarBloqueio(){canal?.postMessage('revalidar');}
async function iniciar(forcarEntrada=false) {
  const minha=++geracao;clearTimeout(timer);assinatura=null;coletas=[];
  montar('<p class="estado">Conferindo acesso…</p>','carregando');
  try {
    sessao=await api('/sessao');if(minha!==geracao)return;csrf=sessao.csrf;document.querySelector('#acesso-clinico').hidden=!(sessao.modo==='equipe'&&sessao.atendimento);
    if(forcarEntrada || sessao.modo==='entrada' || sessao.modo==='encerrada') entrada();
    else if(sessao.modo==='equipe') await dia();
    else await paciente();
  } catch(e){montar(`<div class="card entrada"><h1>Vamos reconectar</h1><p>${esc(e.message)}</p><button id="reconectar">Tentar novamente</button></div>`,'offline');document.querySelector('#reconectar').onclick=()=>iniciar();}
  finally{if(minha===geracao&&!document.hidden){document.body.classList.remove('privado');protecao.hidden=true;}}
}

// Trocar de aba não é trocar de acesso. Conservar o DOM mantém campos, foco,
// rolagem e canvas somente na memória desta página. O servidor continua decidindo
// se a sessão é a mesma e se ainda pode exibir os dados.
async function revalidar() {
  if(document.hidden)return;
  const tentativa=++retorno,g=geracao;
  protecao.hidden=false;
  protecao.innerHTML='<p role="status">Conferindo acesso…</p>';
  try {
    const atual=await api('/sessao');
    if(tentativa!==retorno||g!==geracao||document.hidden)return;
    if(!atual.contexto||atual.contexto!==sessao?.contexto||atual.modo!==sessao?.modo){await iniciar();return;}
    sessao=atual;csrf=atual.csrf;
    protecao.hidden=true;document.body.classList.remove('privado');
    if(pagina==='resultado')await atualizarResultado();
    else if(atualizarPainel){await atualizarPainel();agendarPainel();}
  } catch(e){
    if(tentativa!==retorno||g!==geracao||document.hidden)return;
    document.body.classList.add('privado');
    protecao.hidden=false;
    protecao.innerHTML='<h2>Vamos reconectar</h2><p>Seu preenchimento continua nesta página. Confira a conexão para retomar com segurança.</p><button id="tentar-retorno">Tentar novamente</button>';
    document.querySelector('#tentar-retorno').onclick=revalidar;
  }
}
function agendarPainel(){
  clearTimeout(timer);if(document.hidden||!atualizarPainel)return;
  const v=vista;
  timer=setTimeout(async()=>{try{await atualizarPainel?.();}catch(e){if(v===vista)aviso('Não foi possível atualizar a situação dos termos. '+e.message);}finally{if(v===vista)agendarPainel();}},30000);
}
function selos(termos){return (termos||[]).map(t=>`<span class="selo ${tom(t.estado)}"><span>${esc(t.nome)}</span> · ${esc(rotulo[t.estado]||'Conferir termo')}</span>`).join('');}
function situacao(p){
  const termos=p.termos||[], completos=termos.length>0&&termos.every(t=>['arquivado','assinado'].includes(t.estado));
  return `<section class="card situacao ${completos?'confirmada':''}" aria-label="Situação das assinaturas"><div class="linha entre"><div><p class="sobre">Assinaturas do paciente</p><h2>${completos?'Termos assinados':'Acompanhe os termos'}</h2><p class="muted">${completos?'As assinaturas estão registradas na ficha deste paciente.':'Confira abaixo o que já foi assinado e o que ainda está pendente.'}</p></div><span class="marcador" aria-hidden="true">${completos?'✓':'○'}</span></div><div class="termos-situacao">${termos.map(t=>`<article><h3>${esc(t.nome)}</h3><span class="selo ${tom(t.estado)}">${esc(rotulo[t.estado]||'Conferir termo')}</span><p class="muted">${t.assinadoEm?'Assinado em '+esc(momento(t.assinadoEm)):t.diario?'Termo referente ao dia de hoje':'Consentimento contínuo'}</p>${t.arquivado?`<a href="/api/documentos/${Number(t.documentoId)}/via" target="_blank" rel="noopener">Abrir via assinada</a>`:''}</article>`).join('')}</div></section>`;
}
function historico(documentos){
  return documentos.length?documentos.map(d=>{const estado=d.canceladoEm?'encerrado':d.pacienteRecusouEm?'recusado':d.arquivado&&d.pacienteAssinadoEm?'arquivado':d.coleta?.estado|| (d.pacienteAssinadoEm?'assinado':'pendente');return `<article><h3>${esc(d.titulo)}</h3><p class="muted">${esc(d.numero)} · ${esc(data(d.data))}</p><span class="selo ${tom(estado)}">${esc(d.canceladoEm?'Cancelado':rotulo[estado]||'Conferir termo')}</span>${d.pacienteAssinadoEm?`<p class="muted">Assinado em ${esc(momento(d.pacienteAssinadoEm))}</p>`:''}${d.alerta?'<p class="aviso">Resposta requer avaliação da equipe. A assinatura não libera o procedimento.</p>':''}${d.arquivado?`<p><a href="/api/documentos/${d.id}/via" target="_blank" rel="noopener">Abrir via assinada</a></p>`:''}${d.coleta?.estado==='falha'?`<button type="button" class="secundario" data-retomar="${esc(d.coleta.id)}">Retomar arquivamento</button>`:''}</article>`;}).join(''):'<p class="muted">Nenhum termo emitido.</p>';
}
function entrada() {
  montar(`<section class="card entrada"><p class="sobre">Termos e assinaturas</p><h1>Portal do paciente</h1><p class="muted">A equipe entra com seu usuário e senha do sistema Clinica para selecionar o paciente e preparar os termos.</p>${sessao.demo?'<p class="aviso">Demonstração local · somente pacientes fictícios.</p>':''}<form id="login" class="pilha">${erro}<label>Usuário<input name="login" autocomplete="username" required minlength="3" maxlength="80"></label><label>Senha<input name="senha" type="password" autocomplete="current-password" required maxlength="200"></label>${sessao.demo?'':'<label>Código de cadastro do tablet<input name="codigo" type="password" autocomplete="off"><small>Necessário apenas no primeiro acesso ou após renovação do cadastro.</small></label>'}<button>Entrar com segurança</button></form></section>`,'entrada');
  document.querySelector('#login').onsubmit=executar(async e=>{const form=e.currentTarget;const f=new FormData(form);await api('/entrar',{login:f.get('login'),senha:f.get('senha'),codigoTablet:f.get('codigo')});form.reset();avisarBloqueio();await iniciar();});
}
async function dia() {
  const d=await api('/dia');
  montar(`<div class="abertura linha entre"><div><p class="sobre">Painel da enfermagem · ${esc(data(d.data))}</p><h1>Termos de hoje</h1><p class="muted">Confira as assinaturas e prepare os termos de cada paciente.</p></div><button id="sair" class="secundario">Sair</button></div><div class="card"><form id="busca" class="linha"><label>Buscar paciente<input name="q" placeholder="Nome, com pelo menos 3 letras" minlength="3" maxlength="80" required autocomplete="off"></label><button>Buscar</button><button type="button" id="hoje" class="secundario">Agenda de hoje</button></form>${erro}<div class="linha entre cabecalho-lista"><h2 id="recorte">Agenda de hoje</h2><small id="atualizacao" role="status"></small></div><div id="lista" class="lista"></div><p class="muted">O paciente também pode assinar sem agendamento. Use a busca pelo nome.</p></div>`,'dia');
  let consulta=null;const v=vista;
  listar(d.pacientes,true);
  atualizarPainel=async()=>{const q=consulta;const resposta=await api(q===null?'/dia':'/pacientes?q='+encodeURIComponent(q));if(v!==vista||q!==consulta)return;listar(q===null?resposta.pacientes:resposta,q===null);};
  document.querySelector('#busca').onsubmit=executar(async e=>{consulta=new FormData(e.currentTarget).get('q').trim();await atualizarPainel();document.querySelector('#recorte').textContent='Resultado da busca';});
  document.querySelector('#hoje').onclick=executar(async()=>{consulta=null;document.querySelector('#busca').reset();await atualizarPainel();document.querySelector('#recorte').textContent='Agenda de hoje';});
  document.querySelector('#sair').onclick=executar(async()=>{await api('/sair',{});avisarBloqueio();await iniciar();});
  agendarPainel();
}
function listar(lista,agenda) {
  const el=document.querySelector('#lista');if(!el)return;
  const html=lista.length?lista.map(p=>`<button class="paciente" data-paciente="${Number(agenda?p.pacienteId:p.id)}">${agenda?`<time>${esc(p.horario.slice(11,16))}</time>`:''}<span class="paciente-dados"><strong>${esc(p.nome)}</strong><small>Nascimento: ${esc(data(p.nascimento))}</small><span class="selos-termos">${selos(p.termos)}</span></span><span class="seta" aria-hidden="true">→</span></button>`).join(''):'<p>Nenhum paciente encontrado neste recorte.</p>';
  if(el.innerHTML!==html){el.innerHTML=html;el.querySelectorAll('[data-paciente]').forEach(b=>b.onclick=executar(()=>conferir(Number(b.dataset.paciente))));}
  document.querySelector('#atualizacao').textContent='Situação atualizada às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
}
async function conferir(id) {
  const p=await api('/pacientes/'+id);
  montar(`<div class="abertura linha entre"><div><p class="sobre">Ficha de assinaturas</p><h1>${esc(p.nome)}</h1><p class="muted">Nascimento no cadastro: ${esc(data(p.nascimento))}</p></div><button class="secundario" id="voltar">Trocar paciente</button></div><div id="situacao-termos">${situacao(p)}</div><div class="colunas"><aside class="card"><h2>Antes de entregar</h2><p>Confira nome, nascimento e documento de identidade com o paciente.</p><p class="nota">A enfermeira registra a coleta. Somente o paciente assina os termos.</p></aside><section class="card"><h2>Preparar nova coleta</h2><form id="preparar" class="pilha">${erro}<label>Data de nascimento confirmada pelo paciente<input type="date" name="nascimento" required></label><label>Documento conferido presencialmente<input name="identidade" placeholder="Ex.: documento com foto conferido" required maxlength="150" autocomplete="off"></label><h3>Documentos para assinatura</h3>${p.modelos.map(m=>`<label class="escolha"><input type="checkbox" name="modelos" value="${m.id}" ${m.coberto?'disabled':''}><span>${esc(m.nome)}<small data-modelo="${m.id}">${m.coberto?'Já assinado e vigente':m.diario?'Termo válido para o dia':'Consentimento contínuo'}</small></span></label>`).join('')}<p class="nota">Ao entregar, o tablet mostrará apenas os termos deste paciente. O retorno ao painel exige uma nova entrada da equipe.</p><button id="entregar" ${!p.modelos.some(m=>!m.coberto)?'disabled':''}>Entregar tablet ao paciente</button></form><details class="historico" ${p.documentos.length?'':'open'}><summary>Histórico de documentos no prontuário</summary><div id="documentos-historico">${historico(p.documentos)}</div></details></section></div>`,'conferencia');
  const v=vista;
  const vincularRetomadas=()=>document.querySelectorAll('[data-retomar]').forEach(b=>b.onclick=executar(async()=>{await api('/coletas/'+b.dataset.retomar+'/retomar',{});await atualizarPainel();}));
  atualizarPainel=async()=>{
    const atual=await api('/pacientes/'+id);if(v!==vista)return;
    document.querySelector('#situacao-termos').innerHTML=situacao(atual);
    document.querySelector('#documentos-historico').innerHTML=historico(atual.documentos);
    for(const m of atual.modelos){const input=document.querySelector(`[name=modelos][value="${Number(m.id)}"]`);if(!input)continue;input.disabled=m.coberto;if(m.coberto)input.checked=false;document.querySelector(`[data-modelo="${Number(m.id)}"]`).textContent=m.coberto?'Já assinado e vigente':m.diario?'Termo válido para o dia':'Consentimento contínuo';}
    document.querySelector('#entregar').disabled=!atual.modelos.some(m=>!m.coberto);vincularRetomadas();
  };
  document.querySelector('#voltar').onclick=executar(dia);
  document.querySelector('#preparar').onsubmit=executar(async e=>{const f=new FormData(e.currentTarget);const modelos=f.getAll('modelos').map(Number);if(!modelos.length)throw new Error('Selecione pelo menos um termo pendente.');await api('/preparar',{pacienteId:id,modelos,nascimento:f.get('nascimento'),identidadeConferida:f.get('identidade')});avisarBloqueio();await iniciar();});
  vincularRetomadas();agendarPainel();
}
async function paciente() {
  coletas=await api('/coletas');const proxima=coletas.find(c=>c.estado==='preparado');
  if(proxima) ler(proxima);else await resultado();
}
function ler(c) {
  const d=c.documento;
  montar(`<div class="colunas"><aside class="card"><p class="sobre">Seu documento</p><h2>${esc(d.nome)}</h2><p class="muted">Nascimento: ${esc(data(d.nascimento))}</p><ol class="passos">${coletas.map((v,i)=>`<li class="${v.id===c.id?'atual':''}">${i+1}. ${['arquivado','recebido','finalizando','falha'].includes(v.estado)?(v.estado==='arquivado'?'Assinado e arquivado':'Assinatura recebida'):v.id===c.id?'Leia e assine':'Outro termo'}</li>`).join('')}</ol><p>Leia com calma. Se tiver dúvidas, chame a enfermeira antes de assinar.</p><button id="ajuda" class="secundario">Chamar a enfermeira</button><p><small>Seus termos ficam guardados no seu prontuário.</small></p></aside><section class="card"><p class="sobre">Leitura e assinatura · ${esc(d.numero)}</p><h1>${esc(d.titulo)}</h1><div class="texto-termo">${esc(d.corpo)}</div><form id="rubricar">${erro}<h2>Suas respostas</h2><p class="muted">Responda cada declaração. Nenhuma resposta vem marcada.</p>${d.itens.map(i=>`<fieldset><legend>${esc(i.descricao)}</legend>${i.detalhe?`<p class="muted">${esc(i.detalhe)}</p>`:''}<div class="radios">${['Sim','Não'].map(r=>`<label><input type="radio" name="resposta-${i.ordem}" value="${r}" required>${r}</label>`).join('')}</div>${i.codigo==='ALERGIAS_TABLET'?'<label id="relato" hidden>Quais alergias? (opcional)<textarea name="alergiasDetalhes" maxlength="500"></textarea></label><p id="alergia-aviso" class="aviso" hidden>Avise a equipe sobre suas alergias antes do procedimento. Sua resposta ficará registrada.</p>':''}</fieldset>`).join('')}<h2>Sua rubrica</h2><p id="orientacao" role="status">Responda todas as declarações, incluindo alergias, para liberar a rubrica.</p><div id="area-rubrica" class="rubrica bloqueada"><canvas id="canvas" width="1200" height="400" aria-label="Área para desenhar sua rubrica com dedo ou caneta" aria-disabled="true"></canvas></div><button type="button" class="secundario" id="limpar">Limpar rubrica</button><label class="confirmacao"><input type="checkbox" name="confirmo" required><span>Confirmo minhas respostas e desejo assinar este documento com a rubrica acima.</span></label><div class="acoes"><button id="enviar" disabled>Confirmar e assinar</button><button type="button" id="recusar" class="secundario">Não desejo assinar</button></div></form></section></div>`,'leitura');
  const form=document.querySelector('#rubricar'),canvas=document.querySelector('#canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const prazo=document.createElement('p');prazo.className='aviso';prazo.setAttribute('role','status');form.before(prazo);
  function avisarPrazo(){
    const restante=c.expiraEm-Date.now();
    if(Number.isFinite(restante)&&restante<=0){clearInterval(prazoTimer);queueMicrotask(()=>{if(prazo.isConnected)iniciar();});return;}
    prazo.textContent=(restante<=300000?'O prazo desta leitura termina em até 5 minutos. Chame a enfermeira se precisar de mais tempo. ':'')+'Você pode alternar abas e voltar para continuar. Não atualize nem feche esta página antes de enviar a rubrica.';
  }
  avisarPrazo();prazoTimer=setInterval(avisarPrazo,30000);
  let permitido=false,desenhando=false,temTraco=false,distancia=0,ultimo,pendente=null;
  function limpar(){ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);temTraco=false;distancia=0;pendente=null;form.elements.confirmo.checked=false;atualizar();}
  function atualizar(){const completas=d.itens.every(i=>form.elements['resposta-'+i.ordem].value);permitido=!!completas&&!pendente;canvas.setAttribute('aria-disabled',String(!permitido));document.querySelector('#area-rubrica').classList.toggle('bloqueada',!permitido);document.querySelector('#enviar').disabled=!(completas&&temTraco&&form.elements.confirmo.checked);document.querySelector('#orientacao').textContent=completas?'Desenhe sua rubrica com o dedo ou uma caneta.':'Responda todas as declarações, incluindo alergias, para liberar a rubrica.';}
  limpar();
  form.addEventListener('change',e=>{if(e.target.name.startsWith('resposta-')){if(temTraco)aviso('As respostas mudaram. Faça uma nova rubrica para confirmar o conteúdo atualizado.');limpar();const alergia=d.itens.find(i=>i.codigo==='ALERGIAS_TABLET');if(alergia){const sim=form.elements['resposta-'+alergia.ordem].value==='Sim';document.querySelector('#relato').hidden=!sim;document.querySelector('#alergia-aviso').hidden=!sim;if(!sim)form.elements.alergiasDetalhes.value='';}}atualizar();});
  form.elements.alergiasDetalhes?.addEventListener('input',()=>{if(temTraco)aviso('O relato mudou. Faça uma nova rubrica.');limpar();});
  const ponto=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];};
  canvas.addEventListener('pointerdown',e=>{if(!permitido)return;e.preventDefault();desenhando=true;ultimo=ponto(e);canvas.setPointerCapture(e.pointerId);ctx.strokeStyle='#18343f';ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';});
  canvas.addEventListener('pointermove',e=>{if(!desenhando)return;e.preventDefault();const p=ponto(e);ctx.beginPath();ctx.moveTo(...ultimo);ctx.lineTo(...p);ctx.stroke();distancia+=Math.hypot(p[0]-ultimo[0],p[1]-ultimo[1]);ultimo=p;temTraco=distancia>40;atualizar();});
  ['pointerup','pointercancel','lostpointercapture'].forEach(tipo=>canvas.addEventListener(tipo,()=>{desenhando=false;atualizar();}));
  document.querySelector('#limpar').onclick=limpar;
  document.querySelector('#ajuda').onclick=()=>pausar(false,c);
  document.querySelector('#recusar').onclick=()=>pausar(true,c);
  form.onsubmit=executar(async()=>{if(!temTraco || !form.reportValidity())return;const respostas=Object.fromEntries(d.itens.map(i=>[i.ordem,form.elements['resposta-'+i.ordem].value]));pendente??={idempotencia:crypto.randomUUID(),conteudoHash:c.conteudoHash,respostas,alergiasDetalhes:form.elements.alergiasDetalhes?.value||null,tracoPng:canvas.toDataURL('image/png').split(',')[1],confirmo:true};assinatura=pendente;await api('/coletas/'+c.id+'/assinar',pendente);assinatura=null;await paciente();});
}
function pausar(recusa,c){
  montar(`<section class="card concluido"><p class="sobre">${recusa?'Sua decisão':'Precisa de ajuda?'}</p><h1>${recusa?'Você pode recusar a assinatura.':'Chame a enfermeira.'}</h1><p>${recusa?'A recusa será registrada nos termos ainda não enviados. Os documentos já assinados continuam preservados.':'A equipe precisa entrar novamente para retomar o atendimento. Uma assinatura já enviada continua sendo arquivada.'}</p><form id="encerrar" class="pilha">${erro}${recusa?'<label>Motivo da recusa<textarea name="motivo" required maxlength="500"></textarea></label>':''}<button>${recusa?'Registrar recusa e encerrar':'Encerrar leitura e chamar equipe'}</button><button type="button" id="continuar" class="secundario">Continuar lendo</button></form></section>`,'pausa');
  document.querySelector('#continuar').onclick=()=>ler(c);
  document.querySelector('#encerrar').onsubmit=executar(async e=>{await api('/encerrar',{recusa,motivo:recusa?new FormData(e.currentTarget).get('motivo'):null});coletas=[];avisarBloqueio();neutro(recusa?'Recusa registrada':'Leitura encerrada','Entregue o tablet à enfermeira para continuar seu atendimento.');});
}
function neutro(titulo,texto){montar(`<section class="card concluido"><span class="icone" aria-hidden="true">✓</span><p class="sobre">Coleta de termos</p><h1>${esc(titulo)}</h1><p>${esc(texto)}</p>${erro}<button id="equipe">Retornar à equipe</button></section>`,'neutro');document.querySelector('#equipe').onclick=()=>iniciar(true);}
async function resultado(){
  const concluido=coletas.length>0&&coletas.every(c=>c.estado==='arquivado'),falha=coletas.some(c=>c.estado==='falha');
  const chave=coletas.map(c=>c.id+':'+c.estado).join('|');
  if(pagina==='resultado'&&app.dataset.resultado===chave){aviso('');if(!concluido&&!falha&&!document.hidden)timer=setTimeout(atualizarResultado,4000);return;}
  if(!coletas.length || coletas.some(c=>['expirado','encerrado','recusado'].includes(c.estado))){neutro('Coleta encerrada','Entregue o tablet à enfermeira. As rubricas já enviadas continuam preservadas.');return;}
  montar(`<section class="card concluido ${concluido?'confirmada':''}"><span class="icone" aria-hidden="true">${concluido?'✓':'◷'}</span><p class="sobre">Confirmação de assinatura</p><h1>${concluido?'Assinado e arquivado':falha?'Assinatura recebida':'Assinaturas recebidas'}</h1><p>${concluido?'Seus termos assinados foram guardados na sua ficha no sistema Clinica.':falha?'A equipe precisa verificar o arquivamento. Sua assinatura está guardada; não é necessário assinar novamente.':'Estamos guardando as vias assinadas no seu prontuário. Aguarde a confirmação abaixo.'}</p><div class="comprovantes" aria-live="polite">${coletas.map(c=>`<article><h2>${esc(c.titulo||'Termo assinado')}</h2><p class="muted">${esc(c.numero||'')}${c.recebidoEm?' · Recebido em '+esc(momento(c.recebidoEm)):''}</p><span class="selo ${tom(c.estado)}">${esc(rotulo[c.estado])}</span></article>`).join('')}</div><p class="nota">${concluido?'Coleta concluída. Entregue o tablet à enfermeira.':'Você não precisa enviar novamente. Se precisar de ajuda, chame a enfermeira.'}</p>${erro}<div class="acoes"><button id="equipe">Retornar à equipe</button>${!concluido?'<button id="verificar-resultado" class="secundario">Conferir situação</button>':''}</div></section>`,'resultado');
  app.dataset.resultado=chave;
  document.querySelector('#equipe').onclick=()=>iniciar(true);
  document.querySelector('#verificar-resultado')?.addEventListener('click',executar(atualizarResultado));
  if(!concluido&&!falha&&!document.hidden)timer=setTimeout(atualizarResultado,4000);
}
async function atualizarResultado(){
  const g=geracao,v=vista;clearTimeout(timer);
  try{const novas=await api('/coletas');if(g!==geracao||v!==vista||pagina!=='resultado')return;coletas=novas;await resultado();}
  catch(e){if(g!==geracao||v!==vista)return;aviso('Sua assinatura já foi enviada. Confira a conexão para acompanhar o arquivamento.');if(!document.hidden)timer=setTimeout(atualizarResultado,8000);}
}
canal?.addEventListener('message',()=>{document.body.classList.add('privado');revalidar();});
window.addEventListener('pageshow',e=>{if(e.persisted){document.body.classList.add('privado');revalidar();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){retorno++;clearTimeout(timer);document.body.classList.add('privado');}else revalidar();});
iniciar();
