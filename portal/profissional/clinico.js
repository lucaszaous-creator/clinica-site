import {criarPlanejamentoEnfermagem} from './planejamento-enfermagem.js';
import {criarContinuidade,botaoLiberacao,continuidadeAtiva} from './continuidade.js';
import {criarA1} from './a1.js';
import {criarSafeId,podeAssinar,safeIdDisponivel} from './safeid.js';
import {criarProgressoInfusao,textoProgressoInfusao} from './progresso-infusao.js';
import {perguntarMateriais} from './materiais.js';
import {prepararModelos} from './modelos-documento.js';
import {criarBibliotecaModelos} from './modelos.js';
import {criarPosto} from './posto.js';
import {imprimirPdf,limparImpressaoPdf} from './impressao-pdf.js';
import {resumoFaturamento,assinaturasInfusao,rotuloPrescricao} from './confirmacoes.js';
import {criarEntrada} from './entrada-dois-fatores.js';
const main=document.querySelector('#conteudo'), dialog=document.querySelector('#dialogo'), shield=document.querySelector('#protecao');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dia=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'Não informado';
const hora=v=>v?String(v).slice(11,16):'';
const hoje=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const nomes={AcupunturaSimples:'Acupuntura',AcupunturaComEletro:'Acupuntura e eletro',BsvComAcupuntura:'Infusão e acupuntura',BsvApenas:'Infusão',Consulta:'Consulta'};
const campos=[['queixaPrincipal','Queixa principal'],['historiaDoencaAtual','História da doença atual'],['exameFisico','Exame físico'],['hipoteseDiagnostica','Hipótese diagnóstica'],['conduta','Conduta'],['orientacoes','Orientações'],['planoTerapeutico','Plano terapêutico']];
const tecnicas=['Agulha','Eletroacupuntura','Moxa','Ventosa','Auriculoterapia','Laser','Outra'];
let estado={sessao:null,csrf:null,data:hoje(),pagina:'entrada',registro:null,rascunho:null,aba:'evolucao',alterado:false,ocupado:false,safeid:false};
let geracao=0,ocultarTimer,inatividade,ultimaInteracao=Date.now(),ultimaMensagemAtividade=0,ultimoPing=Date.now(),ultimaTentativaPing=0,pingPendente=null,erroPing=null,pdfAberto=null,revisaoAcesso=0;const envios=new Map();
const canal='BroadcastChannel'in window?new BroadcastChannel('clinica-tablet-bloqueio'):null;
const erroHTML='<p id="erro" class="erro" role="alert"></p>';
const progressoInfusao=criarProgressoInfusao();
function avisar(t){const e=dialog.open?dialog.querySelector('#erro-dialogo'):document.querySelector('#erro');if(e)e.textContent=t;}
function toast(t,confirmado=false){const e=document.querySelector('#mensagem');e.classList.toggle('confirmado',confirmado);e.replaceChildren();if(confirmado){const icone=document.createElement('span');icone.textContent='✓';icone.setAttribute('aria-hidden','true');e.append(icone,document.createTextNode(' '));}e.append(document.createTextNode(t));e.hidden=false;clearTimeout(ocultarTimer);ocultarTimer=setTimeout(()=>e.hidden=true,6500);}
function limparPdf(){limparImpressaoPdf();if(pdfAberto){const antigo=pdfAberto;pdfAberto=null;antigo.destroy().catch(()=>{});}dialog.querySelector('#pdf-paginas')?.replaceChildren();}
dialog.addEventListener('close',limparPdf);
dialog.addEventListener('close',()=>{if(!dialog.open)dialog.replaceChildren();});
const menuAreas=document.querySelector('#menu-areas'),navAreas=document.querySelector('#nav-areas');
function fecharMenuAreas(){document.body.classList.remove('menu-aberto');menuAreas.setAttribute('aria-expanded','false');}
menuAreas.addEventListener('click',()=>{const aberto=document.body.classList.toggle('menu-aberto');menuAreas.setAttribute('aria-expanded',String(aberto));});
navAreas.addEventListener('click',e=>{if(e.target.closest('.nav-item')&&document.body.classList.contains('menu-aberto')){fecharMenuAreas();main.focus({preventScroll:true});}});
navAreas.addEventListener('focusin',e=>{
  const item=e.target.closest('.nav-item');
  if(!item)return;
  requestAnimationFrame(()=>{
    if(document.activeElement!==item||navAreas.scrollWidth<=navAreas.clientWidth+1)return;
    const area=navAreas.getBoundingClientRect(),alvo=item.getBoundingClientRect(),folga=8;
    if(alvo.right>area.right-folga)navAreas.scrollLeft+=alvo.right-area.right+folga;
    else if(alvo.left<area.left+folga)navAreas.scrollLeft+=alvo.left-area.left-folga;
  });
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-aberto')){fecharMenuAreas();menuAreas.focus();}});
matchMedia('(max-width: 600px)').addEventListener('change',fecharMenuAreas);
function limpar(){geracao++;progressoInfusao.limpar();clearTimeout(inatividade);inatividade=undefined;pingPendente=null;erroPing=null;ultimaTentativaPing=0;limparPdf();posto.limparContadores();clearTimeout(ocultarTimer);ocultarTimer=undefined;const mensagem=document.querySelector('#mensagem');mensagem.textContent='';mensagem.hidden=true;estado.registro=null;estado.rascunho=null;estado.ficha=null;estado.infusao=null;estado.alterado=false;envios.clear();if(dialog.open)dialog.close();dialog.replaceChildren();}
function atualizarSelecaoNavegacao(){
  const pagina=estado.pagina;
  const selecionado=({agenda:'meu-dia',atendimento:'meu-dia','planejamento-enfermagem':'nav-planejamento','sessoes-enfermagem':'nav-enfermagem',infusoes:'nav-infusoes',infusao:'nav-infusoes',pendencias:'nav-pendencias',documentos:'nav-documentos',pacientes:'nav-pacientes',ficha:'nav-pacientes',modelos:'nav-modelos',conta:'nav-segundo-fator'})[pagina];
  document.querySelectorAll('.topbar .nav-item').forEach(item=>{
    if(item.id===selecionado)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  });
}
function montar(html){fecharMenuAreas();main.innerHTML=html;atualizarSelecaoNavegacao();if(!document.hidden)main.focus({preventScroll:true});}
function proteger(t='Conferindo seu acesso…'){document.body.classList.add('protegido');shield.hidden=false;document.querySelector('#texto-protecao').textContent=t;}
function desproteger(){document.body.classList.remove('protegido');shield.hidden=true;}
// opcoes.entrada: as rotas de login respondem 401/410 como resposta do passo (senha ou código errado),
// não como sessão perdida; o erro leva .status e .servidor para a tela de entrada decidir.
async function api(path,body,opcoes={}){
  if(body!==undefined&&path!=='/clinico/atividade'&&/^\/(clinico|posto)\//.test(path)&&estado.pagina!=='entrada'){
    if(pingPendente)await pingPendente;
    if(erroPing&&Date.now()-ultimaTentativaPing<45000)throw erroPing;
  }
  const textoProgresso=textoProgressoInfusao(path,body);
  if(textoProgresso&&body!==undefined){clearTimeout(ocultarTimer);document.querySelector('#mensagem').hidden=true;}
  const concluirProgresso=progressoInfusao.iniciar(textoProgresso);
  try {
  const g=geracao;let r;
  try{r=await fetch('/api'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json','X-CSRF-TOKEN':estado.csrf},body:body===undefined?undefined:JSON.stringify(body)});}
  catch{throw new Error('Não foi possível confirmar o envio. Confira a conexão e tente novamente; o mesmo envio será reutilizado.');}
  if(g!==geracao)throw new Error('O acesso mudou. Entre novamente.');
  const data=r.status===204?null:await r.json().catch(()=>null);
  if(!r.ok){if(!opcoes.entrada&&(r.status===401||r.status===403)){limpar();entrada();desproteger();}const falha=new Error(data?.erro||(r.status===429?'Aguarde um minuto antes de tentar novamente.':'Não foi possível concluir. Tente novamente.'));falha.status=r.status;falha.servidor=typeof data?.erro==='string'?data.erro:undefined;throw falha;}
  return data;
  } finally { concluirProgresso(); }
}
function renovarAtividade(){
  if(estado.pagina==='entrada'||!estado.csrf||Date.now()-ultimoPing<45000)return pingPendente||Promise.resolve();
  if(pingPendente)return pingPendente;
  if(erroPing&&Date.now()-ultimaTentativaPing<45000)return Promise.reject(erroPing);
  ultimaTentativaPing=Date.now();
  const minhaGeracao=geracao;
  const pedido=api('/clinico/atividade',{}).then(()=>{if(geracao===minhaGeracao){ultimoPing=Date.now();erroPing=null;}},e=>{if(geracao===minhaGeracao)erroPing=e;throw e;});
  pingPendente=pedido;
  pedido.finally(()=>{if(pingPendente===pedido)pingPendente=null;}).catch(()=>{});
  return pedido;
}
async function executar(fn){if(estado.ocupado)return;estado.ocupado=true;avisar('');try{await fn();}catch(e){avisar(e.message);}finally{estado.ocupado=false;}}
function recibo(chave,body){const texto=JSON.stringify(body),anterior=envios.get(chave);if(anterior?.texto===texto)return anterior.pedido;const pedido={...body,idempotencia:crypto.randomUUID()};envios.set(chave,{texto,pedido});return pedido;}
function mudanca(){estado.alterado=true;const el=document.querySelector('#situacao-gravacao');if(el)el.textContent='Alterações ainda não salvas';}
const entradaEquipe=criarEntrada({
  montar,esc,informar:t=>toast(t),
  api:(caminho,corpo)=>api(caminho,corpo,{entrada:true}),
  renovarCsrf:async()=>{estado.csrf=(await api('/sessao',undefined,{entrada:true})).csrf;},
  aoPosto:async({gestao})=>{estado.gestao=gestao;canal?.postMessage('revalidar');await iniciar();},
  sessaoPerdida:()=>{limpar();entrada();desproteger();avisar('Sua sessão terminou. Entre novamente.');}
});
function entrada(){
  estado.pagina='entrada';estado.gestao=false;document.querySelector('#nav-gestao').hidden=true;document.querySelector('#nav-segundo-fator').hidden=true;document.body.classList.remove('portal-autenticado');document.querySelector('.topbar nav').hidden=true;document.querySelector('#nav-enfermagem').hidden=true;document.querySelector('#nav-pendencias').hidden=true;document.querySelector('#nav-pacientes').hidden=true;document.querySelector('#nav-documentos').hidden=true;document.querySelector('#nav-infusoes').hidden=true;document.querySelector('#nav-modelos').hidden=true;document.querySelector('#nav-treinamento').hidden=true;document.querySelector('#sair').hidden=true;document.querySelector('#meu-certificado').hidden=true;estado.a1=null;estado.safeid=false;document.querySelector('#portal-termos').hidden=true;
  entradaEquipe.mostrar();
}
async function iniciar(){
  const s=await api('/sessao');estado.csrf=s.csrf;estado.sessao=s;document.querySelector('#demo').hidden=!s.demo&&!s.homologacao;if(s.homologacao)document.querySelector('#demo').textContent='Homologação · pacientes fictícios · não usar para assistência';
  // Só gestão, sem posto: a página certa é /gestao/, não o aviso de vínculo profissional.
  if(s.modo==='equipe'&&Array.isArray(s.destinos)&&!s.destinos.includes('posto')&&s.destinos.includes('gestao')){location.replace('/gestao/');return;}
  if(s.modo!=='equipe'||!s.atendimento){entrada();if(s.modo==='paciente')avisar('Este tablet está com o paciente. Entre novamente para retomar como profissional.');else if(s.modo==='equipe')avisar('Seu usuário precisa estar vinculado a um profissional ativo e ter permissão para atender.');return;}
  estado.permissoes=await api('/clinico/acesso');document.querySelector('#sair').hidden=false;document.querySelector('#portal-termos').hidden=!s.coleta;
  await a1.carregar();await safeid.carregar();
  // Retorno da Safeweb: a API devolve o tablet com ?assinatura=<id>; o identificador sai da barra na hora.
  const assinatura=new URL(location.href).searchParams.get('assinatura');
  if(assinatura)history.replaceState(null,'',location.pathname);
  let retomada=false,erroRetomada='';
  if(assinatura){const g=geracao;try{await safeid.retomar(assinatura);retomada=true;}catch(e){if(g!==geracao)throw e;erroRetomada=e.message;}}
  if(!retomada){if(estado.permissoes.sessoesEnfermagem)await posto.sessoesEnfermagem();else if(estado.permissoes.enfermagem&&!estado.permissoes.atender)await posto.fila();else await agenda();}
  // Quem também é da gestão vê o atalho (o grupo segue o item em posto.nav()). Depois de recarregar,
  // /api/sessao traz os destinos e é a fonte da verdade; a memória da aba cobre a API que ainda não os envia.
  if(Array.isArray(s.destinos))estado.gestao=s.destinos.includes('gestao');
  document.querySelector('#nav-gestao').hidden=!estado.gestao;
  // Segundo fator opcional: enquanto não estiver ativo, o menu oferece a ativação (grupo Conta).
  document.querySelector('#nav-segundo-fator').hidden=s.segundoFatorAtivo!==false;
  posto.nav();ultimoPing=0;atividade();if(erroRetomada)avisar(erroRetomada);
}
const iconesAtalho={
  fila:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c2.8 4.1 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 3.2-6.9 6-11Z"/><path d="M9 16a3 3 0 0 0 3 3"/></svg>',
  documentos:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 2.5h7l4 4V21H7a2 2 0 0 1-2-2V4.5a2 2 0 0 1 2-2Z"/><path d="M14 2.5v4h4M9 12h6M9 16h6"/></svg>',
  pacientes:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.3-3.5 2.9-5.5 7-5.5s6.7 2 7 5.5H5Z"/></svg>'
};
// A AGENDA DE QUEM (24/11/2026, decisão do dono): o perfil Gerente escolhe a agenda — "Eu" (o padrão quando há
// vínculo), "Todos os profissionais" ou um profissional — no Meu dia e nas Sessões sem evolução. Quem decide é o
// servidor (AgendaDoConsultorio): para os outros perfis ele ignora a escolha, e o seletor nem aparece.
function agendaQs(){const p=estado.permissoes;return p?.qualquerAgenda&&estado.agendaDe?'&profissional='+encodeURIComponent(estado.agendaDe):'';}
function seletorAgenda(id){
  const p=estado.permissoes;if(!p?.qualquerAgenda)return '';
  const atual=estado.agendaDe||(p.profissionalId?'eu':'todos');
  const opcoes=[...(p.profissionalId?[['eu','Eu']]:[]),['todos','Todos os profissionais'],...(p.profissionais||[]).filter(x=>x.id!==p.profissionalId).map(x=>[String(x.id),x.nome])];
  return `<label class="sr-only" for="${id}">Agenda de</label><select class="data" id="${id}" title="Agenda de">${opcoes.map(([v,t])=>`<option value="${esc(v)}"${v===atual?' selected':''}>${esc(t)}</option>`).join('')}</select>`;
}
window.portalAgenda={qs:agendaQs,seletor:seletorAgenda,escolher:v=>{estado.agendaDe=v;}};
async function agenda(){
  const d=await api((estado.permissoes?.atender===false?'/posto/agenda?data=':'/clinico/dia?data=')+encodeURIComponent(estado.data)+agendaQs());estado.pagina='agenda';estado.registro=null;estado.ficha=null;estado.infusao=null;estado.rascunho=null;estado.alterado=false;
  const pendentes=d.horarios.filter(h=>!h.finalizado).length;
  montar(`<header class="abertura"><div><span class="selo">${esc(d.profissional)}</span><h1>Meu dia</h1><p class="suave">Seus pacientes, do início à conclusão.</p></div><div class="linha">${seletorAgenda('agenda-de')}<button class="secundario" data-acao="hoje">Hoje</button><label class="sr-only" for="data-agenda">Dia da agenda</label><input class="data" id="data-agenda" type="date" value="${esc(estado.data)}"><button class="discreto" data-acao="atualizar">Atualizar</button></div></header>${erroHTML}<section class="folha" aria-label="Seus atendimentos"><div class="agenda-cabecalho"><strong>${dia(estado.data)}</strong><span class="suave">${d.horarios.length} atendimentos · ${pendentes} a concluir</span></div><ol class="agenda">${d.horarios.map(h=>`<li class="horario"><time>${hora(h.dataHora)}</time><div><h2>${esc(h.nome)}</h2><p class="suave">${esc(nomes[h.modalidade]||h.modalidade)} · Nascimento: ${dia(h.nascimento)}${estado.permissoes?.qualquerAgenda&&h.profissionalNome&&h.profissionalId!==estado.permissoes.profissionalId?` · ${esc(h.profissionalNome)}`:''}</p><span class="status ${h.finalizado?'concluido':h.chegadaEm?'chegou':''}">${h.finalizado?'Concluído':h.inicioAtendimentoEm?'Em atendimento':h.chegadaEm?'Paciente chegou':'Agendado'}${h.temEvolucao&&!h.finalizado?' · evolução registrada':''}</span></div><div class="acoes"><button class="${h.finalizado?'secundario':''}" ${estado.permissoes?.atender===false?`data-posto="ficha" data-id="${h.pacienteId}"`:`data-acao="abrir" data-id="${h.id}"`}>${estado.permissoes?.atender===false?'Ver ficha':h.finalizado?'Ver atendimento':'Atender'} <span aria-hidden="true">→</span></button></div></li>`).join('')}</ol>${!d.horarios.length?'<div class="vazio"><h2>Agenda livre nesta data</h2><p>Escolha outro dia ou continue pelas áreas de trabalho abaixo.</p></div>':''}</section><section class="acesso-rapido" aria-label="Áreas de trabalho"><div><span class="selo">ACESSO RÁPIDO</span><h2>Continue seu trabalho</h2><p>Abra as filas e registros ligados ao seu acesso.</p></div><div class="acesso-rapido-links">${estado.permissoes?.prescrever?`<button class="acesso-rapido-item" data-posto="fila">${iconesAtalho.fila}<span><strong>Fila de infusões</strong><small>Execuções e assinaturas</small></span><span class="acesso-numero" id="atalho-infusoes-count" hidden></span><span aria-hidden="true">→</span></button><button class="acesso-rapido-item" data-posto="documentos">${iconesAtalho.documentos}<span><strong>Documentos para assinar</strong><small>Rascunhos pendentes</small></span><span aria-hidden="true">→</span></button>`:''}<button class="acesso-rapido-item" data-posto="buscar">${iconesAtalho.pacientes}<span><strong>Pacientes</strong><small>Consultar prontuário</small></span><span aria-hidden="true">→</span></button></div></section>`);
  document.querySelector('#data-agenda').onchange=e=>executar(async()=>{estado.data=e.target.value;await agenda();});
  const agendaDe=document.querySelector('#agenda-de');if(agendaDe)agendaDe.onchange=e=>executar(async()=>{estado.agendaDe=e.target.value;await agenda();});
}
async function abrir(id){const r=await api('/clinico/atendimentos/'+id);estado.registro=r;estado.rascunho=structuredClone(r.evolucao);estado.alterado=false;estado.aba='evolucao';estado.pagina='atendimento';estado.ficha=null;estado.infusao=null;renderAtendimento();}
function renderAtendimento(){
  const r=estado.registro,finalizado=r.agendamento.finalizado;
  montar(`<button class="discreto voltar" data-acao="voltar">← Meu dia</button><header class="paciente-cabecalho"><span class="selo">${esc(nomes[r.agendamento.modalidade]||'Atendimento')} · ${dia(r.agendamento.dataHora)} · ${hora(r.agendamento.dataHora)}</span><h1>${esc(r.paciente.nome)}</h1><p class="suave">Nascimento: ${dia(r.paciente.nascimento)} · ${esc(r.profissional)}${finalizado?' · Atendimento concluído':''}</p>${r.agendamento.agendaDeOutro?`<p role="status"><span class="selo">${esc(r.agendamento.agendaDeOutro)}</span></p>`:''}<button class="secundario" data-posto="ficha" data-id="${r.agendamento.pacienteId}">Ficha completa</button>${r.novoBsv?.podeIndicar?`<button class="secundario" data-acao="novo-bsv" ${r.novoBsv.indicado?'disabled':''}>${r.novoBsv.indicado?'Em acompanhamento BSV':'Novo paciente de BSV'}</button>`:''}</header><section class="folha editor"><div class="abas" role="tablist" aria-label="Atendimento">${[['evolucao','Evolução'],['historico','Histórico'],['documentos','Prescrições e documentos'],['mapa','Mapa corporal']].map(([id,t])=>`<button class="aba" id="aba-${id}" role="tab" aria-selected="${estado.aba===id}" aria-controls="painel-${id}" tabindex="${estado.aba===id?0:-1}" data-aba="${id}">${t}</button>`).join('')}</div><section class="painel" id="painel-${estado.aba}" role="tabpanel" aria-labelledby="aba-${estado.aba}">${conteudoAba()}</section>${erroHTML}${!finalizado?`<p class="efeito-salvar" id="efeito-salvar">${esc(r.orientacaoConclusao||"Ao salvar, o atendimento será concluído e as guias aplicáveis serão geradas.")}</p>`:""}${r.pendenciaConclusao?`<p class="alergias" role="status">${esc(r.pendenciaConclusao)}</p>`:""}<footer class="rodape-editor"><small id="situacao-gravacao">${finalizado?'Sessão concluída e vinculada ao atendimento.':estado.alterado?'Alterações ainda não salvas':estado.rascunho.id?'Evolução salva; conclusão pendente':'Preencha a evolução e salve a sessão.'}</small>${!finalizado?`<div class="acoes"><button data-acao="salvar" aria-describedby="efeito-salvar">Salvar e concluir atendimento</button></div>`:r.materiaisHabilitados?'<button class="secundario" data-acao="materiais">Registrar materiais</button>':''}</footer></section>${resumoFaturamento(r.faturamento,esc,dia,hora)}`);
  main.querySelectorAll('[data-campo]').forEach(el=>el.addEventListener('input',()=>{const k=el.dataset.campo;estado.rascunho[k]=el.type==='number'?(el.value===''?null:Number(el.value)):el.value;mudanca();}));
  const modelo=document.querySelector('#modelo-evolucao');if(modelo)modelo.onchange=()=>{const m=r.modelos.find(x=>String(x.id)===modelo.value);if(m)confirmarCopia(()=>copiarTexto(m),'Usar este modelo na evolução?');};
  if(estado.aba==='mapa')conectarMapa();
  main.querySelectorAll('[role=tab]').forEach(el=>el.onkeydown=e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();const abas=['evolucao','historico','documentos','mapa'];let i=abas.indexOf(estado.aba);i=e.key==='Home'?0:e.key==='End'?3:(i+(e.key==='ArrowRight'?1:3))%4;estado.aba=abas[i];renderAtendimento();document.querySelector('#aba-'+estado.aba).focus();});
}
function textarea(k,t,extra=''){return `<label class="campo"><span id="rotulo-${k}">${t}</span><textarea aria-labelledby="rotulo-${k}" data-campo="${k}" maxlength="${({queixaPrincipal:1000,hipoteseDiagnostica:1000,planoTerapeutico:1000,orientacoes:2000})[k]||20000}" ${extra} ${estado.registro.agendamento.finalizado?'readonly':''}>${esc(estado.rascunho[k])}</textarea></label>`;}
function conteudoAba(){
  const r=estado.registro,ro=r.agendamento.finalizado;
  if(estado.aba==='evolucao')return `${r.alertas.alergias.length?`<p class="alergias"><strong>Alergias registradas:</strong> ${r.alertas.alergias.map(esc).join(' · ')}</p>`:''}${!ro?`<div class="ferramentas"><button class="secundario" data-acao="copiar-ultima" ${!r.historico.length?'disabled':''}>Copiar última evolução</button><label class="sr-only" for="modelo-evolucao">Modelo de evolução</label><select id="modelo-evolucao"><option value="">Usar um modelo…</option>${r.modelos.map(m=>`<option value="${m.id}">${esc(m.nome)}</option>`).join('')}</select></div>`:''}${textarea('textoEvolucao','Evolução','class="evolucao" placeholder="Escreva, cole ou copie uma evolução anterior. Revise o conteúdo para esta sessão."')}<div class="eva"><strong>Dor (EVA)</strong>${['Antes','Depois'].map(t=>`<label>${t}<input data-campo="eva${t}" type="number" min="0" max="10" step="1" inputmode="numeric" value="${esc(estado.rascunho['eva'+t])}" ${ro?'readonly':''} aria-label="EVA ${t.toLowerCase()}, de zero a dez"></label>`).join('')}<small>0 a 10 · opcional</small></div><details class="detalhes"><summary>Complementar o registro clínico</summary><div class="grade">${campos.map(([k,t])=>textarea(k,t)).join('')}<label class="campo"><span>CID <small>(opcional)</small></span><input data-campo="cidSessao" maxlength="20" value="${esc(estado.rascunho.cidSessao)}" ${ro?'readonly':''}></label></div></details>`;
  if(estado.aba==='historico')return `<div class="linha"><h2>Evoluções anteriores</h2><span class="suave">${r.historico.length} registros recentes</span></div>${r.historico.map(h=>`<article class="historico-item"><span class="selo">${dia(h.data)}</span><h3>${esc(h.profissional||'Profissional não informado')}</h3><p class="texto">${esc([h.textoEvolucao,...campos.map(([k,t])=>h[k]?t+':\n'+h[k]:null),h.cidSessao?'CID: '+h.cidSessao:null].filter(Boolean).join('\n\n'))}</p>${!ro?`<div class="acoes"><button class="secundario" data-acao="copiar-evolucao" data-id="${h.id}">Copiar para esta sessão</button>${h.temMapa?`<button class="discreto" data-acao="copiar-mapa" data-id="${h.id}">Copiar mapa corporal</button>`:''}</div>`:''}</article>`).join('')}${!r.historico.length?'<p class="vazio">Este paciente ainda não tem evoluções anteriores.</p>':''}`;
  if(estado.aba==='documentos'){
    const docs=[...r.documentos.filter(d=>['Receita','Atestado','PedidoExame','Comparecimento','RelatorioEvolucao','Anamnese'].includes(d.tipo)).map(d=>({...d,classe:'documento'})),...r.infusoes.map(d=>({...d,tipo:'Infusão',classe:'infusao',assinadoEm:d.assinadaEm}))].sort((a,b)=>b.data.localeCompare(a.data)||b.id-a.id);
    return `<div class="linha"><div><h2>Prescrições e documentos</h2><p class="suave">${continuidadeAtiva(estado)?'Salve seus documentos. A assinatura digital e a impressão podem ser feitas depois.':'Texto livre. Copie, revise e assine com seu certificado.'}</p></div>${!ro&&r.podePrescrever?'<button class="direita" data-acao="novo-documento">Nova prescrição</button>':''}</div>${!estado.a1?.habilitado?`<p class="rodape-nota">${estado.safeid?'Receitas e documentos podem ser assinados com o SafeID. A assinatura de infusões no portal aguarda a habilitação do A1.':'A assinatura digital no portal aguarda habilitação da clínica.'} Cada documento exibe sua situação de assinatura.</p>`:''}${docs.map(d=>`<article class="documento-linha"><div><span class="selo">${esc(d.tipo)} · ${esc(d.numero)}</span><h3>${dia(d.data)} · ${d.situacao==='Devolvida'?'Devolvida à enfermagem':d.assinadoEm?'Assinado':'Não assinado'}</h3><p class="texto">${esc(textoDocumento(d))}</p>${d.motivoDevolucao?`<p class="alergias">Motivo da devolução: ${esc(d.motivoDevolucao)}</p>`:''}${d.classe==='infusao'?assinaturasInfusao(d,esc,dia,hora):''}</div><div class="acoes">${botaoLiberacao(d,estado)}<button class="secundario" data-acao="abrir-pdf" data-id="${d.id}" data-tipo="${d.classe}">${d.classe==='infusao'?rotuloPrescricao(d):'Abrir PDF'}</button>${d.proprio&&!d.assinadoEm&&!d.pacienteAssinadoEm&&(d.classe!=='infusao'||d.situacao==='Rascunho')&&r.podePrescrever?`<button class="secundario" data-editar-ficha="rascunho" data-id="${d.id}" data-tipo="${d.classe}">Corrigir rascunho</button><button class="discreto" data-editar-ficha="cancelar-rascunho" data-id="${d.id}" data-tipo="${d.classe}">Cancelar rascunho</button>`:''}${!ro&&r.podePrescrever?`<button class="discreto" data-acao="copiar-documento" data-id="${d.id}" data-tipo="${d.classe}">Copiar</button>`:''}${(!continuidadeAtiva(estado)||podeAssinar(estado,d.classe))&&d.proprio&&!d.liberadaSemAssinaturaEm&&d.agendamentoId===r.agendamento.id&&!d.assinadoEm&&d.situacao!=='Devolvida'&&r.podePrescrever?`<button data-acao="assinar" data-id="${d.id}" data-tipo="${d.classe}" ${!podeAssinar(estado,d.classe)||(d.origemEnfermagem&&!d.assinaturas?.some(a=>a.papel==='Executante'&&a.prescricaoArquivada))?'disabled':''}>${d.origemEnfermagem?'Validar e assinar como médico':'Assinar documento'}</button>`:''}</div></article>`).join('')}${!docs.length?'<div class="vazio"><h3>Nenhuma prescrição registrada.</h3><p>Crie uma receita, uma infusão, um atestado ou um pedido de exame.</p></div>':''}`;
  }
  return conteudoMapa();
}
function copiarTexto(h){for(const [k]of campos)estado.rascunho[k]=h[k]??'';estado.rascunho.textoEvolucao=h.textoEvolucao??'';estado.rascunho.cidSessao=h.cidSessao??'';mudanca();estado.aba='evolucao';renderAtendimento();toast('Texto copiado. Revise para esta sessão; os valores de dor foram preservados.');}
function confirmarCopia(fn,titulo){if(!estado.alterado&&!estado.rascunho.id){fn();return;}confirmar(titulo,'Os campos de texto serão substituídos. A versão anterior no prontuário permanece preservada.',fn,'Copiar e revisar');}
function abrirDialogo(titulo,conteudo,acoes){limparPdf();dialog.innerHTML=`<header class="dialogo-cabecalho"><h2 id="titulo-dialogo">${titulo}</h2><button class="discreto" data-fechar aria-label="Fechar">✕</button></header><div class="dialogo-corpo">${estado.registro?`<p class="paciente-dialogo"><strong>${esc(estado.registro.paciente.nome)}</strong> · Nascimento: ${dia(estado.registro.paciente.nascimento)}</p>`:""}${conteudo}<p class="erro" role="alert" id="erro-dialogo"></p></div><footer class="dialogo-acoes">${acoes}</footer>`;dialog.querySelectorAll('[data-fechar]').forEach(b=>b.onclick=()=>dialog.close());dialog.querySelectorAll('.dialogo-corpo input[type="date"]').forEach(input=>{const valor=document.createElement('output');valor.className='valor-data-integral';valor.setAttribute('aria-hidden','true');const atualizar=()=>{valor.textContent=input.value?dia(input.value):'Data ainda não selecionada';};input.after(valor);input.addEventListener('input',atualizar);input.addEventListener('change',atualizar);atualizar();});if(!dialog.open)dialog.showModal();}
function confirmar(titulo,texto,fn,acao='Continuar'){abrirDialogo(titulo,`<p>${esc(texto)}</p>`,'<button class="secundario" data-fechar>Voltar</button><button id="confirmar">'+esc(acao)+'</button>');const botao=document.querySelector('#confirmar');botao.onclick=()=>executar(async()=>{await fn();if(botao.isConnected)dialog.close();});}
async function salvar(){
  const id=estado.registro.agendamento.id;
  const enviar=async pedido=>{
    if(estado.registro?.agendamento.id!==id)throw new Error('O atendimento mudou. Confira a sessão antes de salvar.');
    const editor=main.querySelector('.editor'),salvarBotao=main.querySelector('[data-acao="salvar"]');
    if(editor)editor.setAttribute('aria-busy','true');
    if(salvarBotao)salvarBotao.textContent='Salvando atendimento…';
    main.querySelectorAll('input,textarea,select,button').forEach(e=>e.disabled=true);
    const botao=dialog.querySelector('#confirmar-materiais');if(botao)botao.disabled=true;
    try{const result=await api(`/clinico/atendimentos/${id}/salvar`,pedido);envios.delete('salvar-'+id);estado.alterado=false;if(dialog.open)dialog.close();await abrir(id);toast(result.finalizado?`Sessão salva e concluída. ${result.guias} guia(s) aplicável(is).`:'Evolução salva; conclusão e guias ainda pendentes.');if(result.avisos.length)avisar(result.avisos.join('\n'));}
    catch(e){if(estado.registro)renderAtendimento();throw e;}
    finally{if(botao)botao.disabled=false;}
  };
  const pendente=envios.get('salvar-'+id)?.pedido;
  if(pendente&&JSON.stringify(pendente.evolucao)===JSON.stringify(estado.rascunho)){await enviar(pendente);return;}
  await enviar(recibo('salvar-'+id,{evolucao:structuredClone(estado.rascunho),finalizar:false,concluirAoSalvar:true,houveEnfermagem:null}));
}

async function registrarMateriais(){
  const id=estado.registro.agendamento.id;
  const dados=await api(`/clinico/atendimentos/${id}/materiais`);
  if(estado.registro?.agendamento.id!==id)return;
  perguntarMateriais({dados,dialog,abrirDialogo,esc,confirmar:consumo=>executar(async()=>{
    if(estado.registro?.agendamento.id!==id)throw new Error('O atendimento mudou. Confira a sessão.');
    const botao=dialog.querySelector('#confirmar-materiais');botao.disabled=true;
    try{
      const pedido=recibo('materiais-'+id,{consumo});
      const resultado=await api(`/clinico/atendimentos/${id}/materiais`,pedido);
      envios.delete('materiais-'+id);dialog.close();
      await registrarMateriais();toast(resultado.mensagem);
    }finally{if(botao.isConnected)botao.disabled=false;}
  })});
}

const vias=[['Endovenosa','Endovenosa'],['Intramuscular','Intramuscular'],['Subcutanea','Subcutânea'],['Intradermica','Intradérmica'],['Oral','Oral'],['Inalatoria','Inalatória'],['Topica','Tópica'],['Outra','Outra / conforme texto']];
function textoDocumento(d,copiar=false){
  if(!d)return '';
  const infusao=d.situacao!==undefined||d.classe==='infusao';
  const itens=(d.itens||[]).map(i=>infusao?[i.suspensoEm&&'[SUSPENSO na prescrição de origem]',i.suspensoEm&&i.motivoSuspensao&&'Motivo: '+i.motivoSuspensao,i.descricao,i.dose&&'Dose: '+i.dose,(!copiar||d.itens.length>1)&&i.via&&'Via: '+(vias.find(v=>v[0]===i.via)?.[1]||i.via),i.horaPrevista&&'Horário previsto: '+i.horaPrevista,i.seNecessario&&'Se necessário',i.observacoes,((!copiar||d.itens.length>1)&&i.diluente)&&'Diluente: '+i.diluente,((!copiar||d.itens.length>1)&&i.volume)&&'Volume: '+i.volume,((!copiar||d.itens.length>1)&&i.tempoInfusao)&&'Tempo de infusão: '+i.tempoInfusao].filter(Boolean).join('\n'):[i.descricao,i.detalhe,i.quantidade&&'Quantidade: '+i.quantidade].filter(Boolean).join('\n'));
  return [d.corpo,d.indicacao&&'Indicação: '+d.indicacao,...itens.filter(i=>i!=='Solicitação conforme texto acima.'),d.observacoes].filter(Boolean).join('\n\n');
}
async function novoDocumento(origem=null){
  const tipo=origem?.situacao!==undefined?'infusao':({Receita:'receita',Atestado:'atestado',PedidoExame:'exame',Comparecimento:'comparecimento',RelatorioEvolucao:'relatorio',Anamnese:'anamnese'}[origem?.tipo]||'receita');
  const suspensos=tipo==='infusao'?(origem?.itens||[]).filter(i=>i.suspensoEm).length:0;
  if(suspensos)origem={...origem,itens:origem.itens.filter(i=>!i.suspensoEm)};
  const item=tipo==='infusao'&&origem?.itens?.length===1?origem.itens[0]:null;
  const via=item?.via||(origem&&tipo==='infusao'?'Outra':'Endovenosa');
  abrirDialogo('Nova prescrição',`${suspensos?'<p class="alergias">Os itens suspensos na prescrição anterior não foram copiados. Revise os itens ativos para esta sessão.</p>':''}<label class="campo"><span>Documento</span><select id="tipo-documento" aria-label="Documento">${[['receita','Receituário'],['infusao','Infusão'],['atestado','Atestado'],['exame','Pedido de exame'],['comparecimento','Declaração de comparecimento'],['relatorio','Relatório clínico'],['anamnese','Anamnese']].map(([v,t])=>`<option value="${v}" ${tipo===v?'selected':''}>${t}</option>`).join('')}</select></label><div id="modelos-documento"></div><details class="detalhes" id="guardar-modelo-documento"><summary>Guardar texto como modelo</summary><p class="suave">O modelo ficará disponível à equipe. Use conteúdo reutilizável, sem nome, documento ou informações pessoais do paciente.</p><label class="campo"><span>Nome do novo modelo</span><input id="nome-modelo-documento" maxlength="120"></label><button type="button" class="secundario" id="salvar-modelo-documento">Salvar texto como modelo</button></details><div class="campo"><span>Prescrição em texto livre</span><textarea id="texto-documento" aria-label="Prescrição em texto livre" class="evolucao" maxlength="20000" placeholder="Escreva ou cole o conteúdo completo.">${esc(textoDocumento(origem,true))}</textarea></div><div class="sugestoes"><label class="check"><input type="checkbox" data-sugestao="Orientações:\n">Adicionar orientações</label><label class="check"><input type="checkbox" data-sugestao="Observações:\n">Adicionar observações</label></div><div id="campos-infusao" ${tipo!=='infusao'?'hidden':''}><div class="grade"><label class="campo"><span>Data da prescrição</span><input id="data-prescricao" type="date" required value="${esc(origem?.data||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()))}"></label><label class="campo"><span>Hora da prescrição</span><input id="hora-prescricao" type="time" required value="${esc(origem?.hora?.slice(0,5)||new Date().toLocaleTimeString('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}))}"></label><label class="campo"><span>Via de administração</span><select id="via-documento">${vias.map(([v,t],i)=>`<option value="${i}" ${v===via?'selected':''}>${t}</option>`).join('')}</select></label><label class="campo"><span>Diluente da infusão</span><input id="diluente" value="${esc(origem?(item?.diluente??''):'SF 0,9%')}" maxlength="120"></label><label class="campo"><span>Tempo de infusão</span><input id="tempo-infusao" value="${esc(origem?(item?.tempoInfusao??''):'1h')}" maxlength="60"></label><label class="campo"><span>Volume total (mL) <small>(opcional)</small></span><input id="volume" maxlength="60" value="${esc(item?.volume)}"></label></div></div><label id="campo-dias" class="campo" ${tipo!=='atestado'?'hidden':''}><span>Dias de afastamento</span><input id="dias" type="number" min="1" max="365" value="${esc(origem?.diasAfastamento||1)}"></label><p class="suave">${continuidadeAtiva(estado)?'Confira o texto antes de salvar. Infusões precisam ser liberadas para a enfermagem após a revisão.':'Confira o texto antes de emitir. Use Emitir e assinar para assinar em seguida, ou assine depois pela lista.'}</p>`,'<button class="secundario" data-fechar>Voltar</button><button id="emitir-documento" class="secundario">Emitir documento</button><button id="emitir-assinar">Emitir e assinar</button>');
  // "Emitir e assinar" (out/2026): emite e já abre a assinatura DESTE documento, com as mesmas
  // conferências (alergias, endereço, revisão). Só aparece quando há como assinar o tipo escolhido.
  const classeDoTipo=t=>t==='infusao'?'infusao':'documento';
  const mostrarEmitirAssinar=()=>{const b=document.querySelector('#emitir-assinar'),pode=podeAssinar(estado,classeDoTipo(document.querySelector('#tipo-documento').value));b.hidden=!pode;document.querySelector('#emitir-documento').className=pode?'secundario':'';};
  document.querySelector('#tipo-documento').onchange=e=>{document.querySelector('#campos-infusao').hidden=e.target.value!=='infusao';document.querySelector('#campo-dias').hidden=e.target.value!=='atestado';mostrarEmitirAssinar();};
  mostrarEmitirAssinar();
  const modelosEditor=await prepararModelos({dialog,api,executar,recibo,limparRecibo:k=>envios.delete(k),paciente:estado.registro.agendamento.pacienteId,toast,esc,vias,origem,somenteAplicar:true});
  if(!dialog.open||!document.querySelector('#emitir-documento'))return;
  const emitir=assinarDepois=>executar(async()=>{
    const ficha=estado.pagina==='ficha',id=ficha?estado.ficha.paciente.id:estado.registro.agendamento.id,tipo=document.querySelector('#tipo-documento').value;
    const body={tipo,diluicaoUnica:tipo==='infusao',diluenteGlobal:document.querySelector('#diluente').value,volumeTotal:document.querySelector('#volume').value,texto:document.querySelector('#texto-documento').value,diluente:document.querySelector('#diluente').value,tempoInfusao:document.querySelector('#tempo-infusao').value,volume:document.querySelector('#volume').value,via:Number(document.querySelector('#via-documento').value),assinaturaEnfermagem:false,diasAfastamento:tipo==='atestado'?Number(document.querySelector('#dias').value):null};
    if(tipo==='infusao'){body.dataPrescricao=document.querySelector('#data-prescricao').value;body.horaPrescricao=document.querySelector('#hora-prescricao').value+':00';if(!body.dataPrescricao||!document.querySelector('#hora-prescricao').value)throw new Error('Informe data e hora da prescrição.');}
    Object.assign(body,modelosEditor.dados());
    const result=await api(ficha?`/posto/pacientes/${id}/documentos`:`/clinico/atendimentos/${id}/documentos`,recibo((ficha?'documento-avulso-':'documento-')+id,body));envios.delete((ficha?'documento-avulso-':'documento-')+id);dialog.close();
    const classe=result?.tipo||classeDoTipo(tipo),assinarAgora=assinarDepois&&result?.id&&podeAssinar(estado,classe);
    if(ficha){await posto.ficha(id,0,'documentos');if(assinarAgora){assinar(classe,result.id);return;}toast(continuidadeAtiva(estado)?'Documento salvo. Para infusão, use Liberar para enfermagem sem A1.':'Documento emitido no prontuário. Confira o PDF antes de assinar.',true);return;}
    const dados=await api('/clinico/atendimentos/'+id);estado.registro=dados;estado.aba='documentos';renderAtendimento();
    if(assinarAgora){assinar(classe,result.id);return;}
    toast(continuidadeAtiva(estado)?'Documento salvo. O PDF está disponível; a impressão é opcional.':'Documento emitido. Confira o PDF e assine quando estiver pronto.',true);
  });
  document.querySelector('#emitir-documento').onclick=()=>emitir(false);
  document.querySelector('#emitir-assinar').onclick=()=>emitir(true);
}
async function abrirImagem(paciente,id){
  const g=geracao,contexto=estado.sessao?.contexto;
  const r=await fetch(`/api/posto/pacientes/${paciente}/anexos/${id}/conteudo`,{credentials:'same-origin',cache:'no-store'});
  if(!r.ok){const erro=await r.json().catch(()=>null);if(r.status===401||r.status===403){limpar();entrada();}throw new Error(erro?.erro||'Não foi possível abrir a imagem.');}
  if(!['image/png','image/jpeg'].includes(r.headers.get('Content-Type')?.split(';')[0]))throw new Error('Formato de imagem indisponível.');
  const blob=await r.blob(),sessao=await api('/sessao');
  if(sessao.contexto!==contexto||sessao.modo!=='equipe'){limpar();entrada();throw new Error('O acesso mudou. Entre novamente.');}
  await api('/clinico/acesso');
  if(g!==geracao||estado.ficha?.paciente.id!==paciente)return;
  const bitmap=await createImageBitmap(blob);
  try{
    if(g!==geracao||estado.ficha?.paciente.id!==paciente)return;
    abrirDialogo('Anexo da ficha','<canvas id="imagem-anexo" class="pdf-pagina" role="img" aria-label="Imagem anexada ao prontuário"></canvas>','<button class="secundario" data-fechar>Fechar imagem</button>');
    const canvas=document.querySelector('#imagem-anexo'),escala=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.round(bitmap.width*escala);canvas.height=Math.round(bitmap.height*escala);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  }finally{bitmap.close();}
}
async function abrirPdf(tipo,id,url=null){
  const g=geracao,agendamento=estado.registro.agendamento.id,paciente=estado.registro.agendamento.pacienteId;
  const r=await fetch(url||`/api/clinico/atendimentos/${agendamento}/${tipo}/${id}/pdf`,{credentials:'same-origin',cache:'no-store'});
  if(!r.ok){const erro=await r.json().catch(()=>null);if(r.status===401||r.status===403){limpar();entrada();}throw new Error(erro?.erro||'Não foi possível abrir o PDF.');}
  if(r.headers.get('Content-Type')?.split(';')[0]!=='application/pdf')throw new Error('A via não está disponível.');
  const conteudo=new Uint8Array(await r.arrayBuffer());
  if(g!==geracao||estado.registro?.agendamento.id!==agendamento||estado.registro?.agendamento.pacienteId!==paciente)return;
  const sessao=await api('/sessao');
  if(sessao.contexto!==estado.sessao?.contexto||sessao.modo!=='equipe'){limpar();entrada();throw new Error('O acesso mudou. Entre novamente.');}
  await api('/clinico/acesso');
  const pdfjs=await import('./pdfjs/pdf.min.mjs');
  if(g!==geracao)return;
  pdfjs.GlobalWorkerOptions.workerSrc='/profissional/pdfjs/pdf.worker.min.mjs';
  abrirDialogo('Documento clínico','<p id="pdf-situacao" role="status">Preparando a visualização…</p><div id="pdf-paginas"></div><div class="acoes"><button class="secundario" id="pdf-anterior" disabled>Página anterior</button><button class="secundario" id="pdf-proxima" disabled>Próxima página</button></div><p class="rodape-nota">A visualização é temporária e acompanha o bloqueio deste atendimento.</p>','<button class="secundario" data-fechar>Fechar documento</button><button id="imprimir-pdf" disabled>Imprimir PDF</button>');
  const tarefa=pdfjs.getDocument({data:conteudo,disableFontFace:true,useWasm:false,enableXfa:false,cMapUrl:'/profissional/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/profissional/pdfjs/standard_fonts/'});pdfAberto=tarefa;
  try{
    const doc=await tarefa.promise;let numero=1;
    async function mostrar(){
      if(pdfAberto!==tarefa)return;
      const anterior=dialog.querySelector('#pdf-anterior'),proxima=dialog.querySelector('#pdf-proxima');anterior.disabled=true;proxima.disabled=true;
      const pagina=await doc.getPage(numero),container=dialog.querySelector('#pdf-paginas');
      if(pdfAberto!==tarefa||!container)return;
      container.replaceChildren();const canvas=document.createElement('canvas');canvas.className='pdf-pagina';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Página ${numero} do documento`);container.append(canvas);
      const viewport=pagina.getViewport({scale:Math.min(2,Math.max(1,container.clientWidth/pagina.getViewport({scale:1}).width))*Math.min(2,devicePixelRatio||1)});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await pagina.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
      if(pdfAberto!==tarefa)return;
      const texto=await pagina.getTextContent();
      if(pdfAberto!==tarefa)return;
      const detalhes=document.createElement('details'),titulo=document.createElement('summary'),paragrafo=document.createElement('p');detalhes.className='detalhes';titulo.textContent='Ler o texto desta página';paragrafo.className='texto';paragrafo.textContent=texto.items.map(i=>i.str+(i.hasEOL?'\n':' ')).join('');detalhes.append(titulo,paragrafo);container.append(detalhes);
      dialog.querySelector('#pdf-situacao').textContent=`Página ${numero} de ${doc.numPages}`;anterior.disabled=numero===1;proxima.disabled=numero===doc.numPages;
    }
    const imprimir=dialog.querySelector('#imprimir-pdf');
    imprimir.onclick=()=>executar(async()=>{
      imprimir.disabled=true;
      try{
        await imprimirPdf(doc,{
          vigente:()=>pdfAberto===tarefa&&g===geracao&&dialog.open,
          validar:async()=>{
            const atual=await api('/sessao');
            if(atual.contexto!==estado.sessao?.contexto||atual.modo!=='equipe'){limpar();entrada();throw new Error('O acesso mudou. Entre novamente.');}
            await api('/clinico/acesso');
          },
          progresso:texto=>{const situacao=dialog.querySelector('#pdf-situacao');if(situacao)situacao.textContent=texto;}
        });
      }finally{
        if(pdfAberto===tarefa&&imprimir.isConnected){imprimir.disabled=false;dialog.querySelector('#pdf-situacao').textContent=`Página ${numero} de ${doc.numPages}`;}
      }
    });
    dialog.querySelector('#pdf-anterior').onclick=()=>executar(async()=>{numero--;await mostrar();});dialog.querySelector('#pdf-proxima').onclick=()=>executar(async()=>{numero++;await mostrar();});await mostrar();if(pdfAberto===tarefa)imprimir.disabled=false;
  }catch(e){if(pdfAberto===tarefa)throw new Error('Não foi possível visualizar esta via. Feche e tente novamente.');}
}
function assinar(tipo,id){
  // Infusão e execução: só A1. Receitas e documentos: A1 e SafeID convivem e o médico escolhe aqui.
  const comA1=estado.a1?.habilitado===true,comSafeId=safeIdDisponivel(estado,tipo);
  const explicacao=comA1&&comSafeId?'<p>Confira o PDF antes de autorizar e escolha como assinar: com seu certificado A1, informando a senha dele, ou com o SafeID, o certificado em nuvem autorizado pelo celular na página da Safeweb.</p>'
    :comSafeId?'<p>Confira o PDF antes de autorizar. A assinatura será feita com o SafeID: o portal abrirá a página da Safeweb para você autorizar no celular e, na volta, pedirá a confirmação final.</p>'
    :'<p>Confira o PDF antes de autorizar. A assinatura será feita com seu certificado A1.</p>';
  const botoes=`${comSafeId?'<button id="autorizar-safeid">Assinar com SafeID</button>':''}${comA1||!comSafeId?`<button id="autorizar-a1">${comSafeId?'Assinar com A1':'Continuar assinatura'}</button>`:''}`;
  abrirDialogo('Assinar documento',`${explicacao}<p class="alergias"><strong>Alergias no cadastro:</strong> ${estado.registro.alertas.alergias.length?estado.registro.alertas.alergias.map(esc).join(" · "):"Nenhuma cadastrada. Confira com o paciente."}</p>${tipo==='documento'?'<div id="endereco-assinatura"><p>Conferindo os dados da receita…</p></div>':''}<label class="check"><input id="confirmar-prescricao" type="checkbox">${tipo==='execucao'?'Revisei a execução registrada e confirmo minha assinatura.':'Revisei o conteúdo e as alergias registradas e confirmo esta prescrição.'}</label>`,`<button class="secundario" data-fechar>Voltar</button>${botoes}`);
  const autorizar=[...document.querySelectorAll('#autorizar-a1,#autorizar-safeid')],liberar=v=>autorizar.forEach(b=>b.disabled=!v);
  if(tipo==='documento'){
    const area=document.querySelector('#endereco-assinatura');
    const caminho=`/clinico/atendimentos/${estado.registro.agendamento.id}/documento/${id}/assinatura/endereco`;
    liberar(false);
    api(caminho).then(r=>{
      if(!area.isConnected)return;
      if(!r.precisaEndereco){area.replaceChildren();liberar(true);return;}
      area.innerHTML='<p class="atencao" role="status">Falta o endereço residencial do paciente para assinar esta receita. Você pode completá-lo aqui.</p><label class="campo"><span>Endereço residencial do paciente</span><input id="endereco-prescricao" maxlength="300" autocomplete="off" aria-describedby="endereco-ajuda" placeholder="Rua, número, complemento, bairro, cidade e UF"></label><p id="endereco-ajuda" class="suave">Confirme o endereço com o paciente. Ele será salvo no cadastro e incluído na receita.</p><button id="salvar-endereco-prescricao" class="secundario">Salvar endereço no cadastro</button>';
      document.querySelector('#salvar-endereco-prescricao').onclick=()=>executar(async()=>{
        const endereco=area.querySelector('input').value.trim();
        if(endereco.length<5)throw new Error('Informe o endereço residencial completo do paciente.');
        await api(caminho,{endereco});
        if(!area.isConnected)return;
        area.innerHTML='<p role="status">Endereço salvo no cadastro. Confira o PDF atualizado antes de autorizar a assinatura.</p><button id="conferir-pdf-endereco" class="secundario">Conferir PDF atualizado</button>';
        document.querySelector('#confirmar-prescricao').checked=false;
        liberar(true);
        document.querySelector('#conferir-pdf-endereco').onclick=()=>executar(async()=>{
          await abrirPdf(tipo,id);
          if(!dialog.open||!dialog.querySelector('#pdf-paginas'))return;
          const voltar=document.createElement('button');voltar.textContent='Voltar à assinatura';
          voltar.onclick=()=>assinar(tipo,id);dialog.querySelector('.dialogo-acoes').append(voltar);
        });
      });
    }).catch(e=>{if(area.isConnected)avisar(e.message);});
  }
  const conferir=()=>{if(!document.querySelector('#confirmar-prescricao').checked)throw new Error('Confirme a revisão antes de continuar.');};
  const botaoA1=document.querySelector('#autorizar-a1'),botaoSafeId=document.querySelector('#autorizar-safeid');
  if(botaoA1)botaoA1.onclick=()=>executar(async()=>{conferir();if(estado.alterado)throw new Error('Salve a evolução antes de assinar.');await a1.assinar(tipo,id,estado.registro.agendamento.id);});
  if(botaoSafeId)botaoSafeId.onclick=()=>executar(async()=>{conferir();if(estado.alterado)throw new Error('Salve a evolução antes de sair para o SafeID.');await safeid.autorizar(tipo,id,estado.registro.agendamento.id);});
}

function conteudoMapa(){
  const m=estado.rascunho.mapa||{pontos:[],observacoes:''},ro=estado.registro.agendamento.finalizado;
  // Geometria fornecida pelo domínio: a mesma definição do desktop e do PDF.
  const g=estado.registro.silhueta;
  const silhueta=g.formas.map(f=>f.tipo==='elipse'?`<ellipse cx="${f.x}" cy="${f.y}" rx="${f.largura}" ry="${f.altura}"/>`:`<rect x="${f.x}" y="${f.y}" width="${f.largura}" height="${f.altura}" rx="${f.raio}" ry="${f.raio}"/>`).join('');
  return `<div class="linha"><div><h2>Mapa corporal</h2><p class="suave">Toque para marcar. Os pontos são salvos junto com a evolução.</p></div></div>${!ro?`<div class="ferramentas"><label>Técnica<select id="tecnica-mapa">${tecnicas.map((t,i)=>`<option value="${i}">${t}</option>`).join('')}</select></label><label>Ponto <small>(opcional)</small><input id="nome-ponto" maxlength="40" placeholder="Ex.: IG4"></label><label>Modelo<select id="modelo-mapa"><option value="">Escolher modelo…</option>${estado.registro.protocolos.map(p=>`<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label><button class="secundario" data-acao="modelo-mapa">Guardar pontos como modelo</button></div>`:''}<div class="corpos">${[0,1].map(face=>`<div class="corpo-coluna"><strong>${face===0?'Frente':'Costas'}</strong><svg class="corpo" data-face="${face}" viewBox="0 0 220 460" role="img" aria-label="Mapa ${face===0?'frente':'costas'}; use também os campos abaixo para incluir pontos"><g class="silhueta">${silhueta}${face===1?`<line x1="${g.coluna.x}" y1="${g.coluna.topo}" x2="${g.coluna.x}" y2="${g.coluna.base}" stroke-dasharray="3 3"/>`:""}</g>${m.pontos.filter(p=>p.face===face).map(p=>`<circle class="ponto" cx="${p.x*220}" cy="${p.y*460}" r="6"/><text class="ponto-nome" x="${Math.min(p.x*220+8,180)}" y="${p.y*460-8}">${esc(p.nome)}</text>`).join('')}</svg></div>`).join('')}</div><label class="campo"><span>Observações do mapa</span><textarea id="observacoes-mapa" maxlength="1000" ${ro?'readonly':''}>${esc(m.observacoes)}</textarea></label><h3>${m.pontos.length} ponto(s) marcado(s)</h3><ul class="pontos-lista">${m.pontos.map((p,i)=>`<li><span>${esc(p.nome||'Ponto '+(i+1))} · ${p.face===0?'frente':'costas'} · ${esc(tecnicas[p.tecnica])}</span>${!ro?`<button class="discreto perigo" data-acao="remover-ponto" data-id="${i}" aria-label="Remover ${esc(p.nome||'ponto '+(i+1))}">Remover</button>`:''}</li>`).join('')}</ul>${!ro?'<details class="detalhes"><summary>Adicionar ponto pelo teclado</summary><div class="grade"><label class="campo"><span>Face</span><select id="face-manual"><option value="0">Frente</option><option value="1">Costas</option></select></label><label class="campo"><span>Posição horizontal (%)</span><input id="x-manual" type="number" min="0" max="100" value="50"></label><label class="campo"><span>Posição vertical (%)</span><input id="y-manual" type="number" min="0" max="100" value="50"></label></div><button class="secundario" data-acao="ponto-manual">Adicionar ponto</button></details>':''}`;
}
function adicionarPonto(face,x,y){if(estado.registro.agendamento.finalizado)return;if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)throw new Error('Informe posições entre zero e cem.');const m=estado.rascunho.mapa??={pontos:[],observacoes:''};if(m.pontos.length>=80)throw new Error('O mapa aceita até 80 pontos.');const tecnica=Number(document.querySelector('#tecnica-mapa').value),nome=document.querySelector('#nome-ponto').value;m.pontos.push({face,x,y,tecnica,nome});mudanca();renderAtendimento();document.querySelector('#tecnica-mapa').value=tecnica;document.querySelector('#nome-ponto').value=nome;}
function conectarMapa(){const ro=estado.registro.agendamento.finalizado;if(ro)return;document.querySelector('#observacoes-mapa').oninput=e=>{estado.rascunho.mapa??={pontos:[],observacoes:''};estado.rascunho.mapa.observacoes=e.target.value;mudanca();};main.querySelectorAll('[data-face]').forEach(svg=>svg.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());try{adicionarPonto(Number(svg.dataset.face),p.x/220,p.y/460);}catch(err){avisar(err.message);}});document.querySelector('#modelo-mapa').onchange=e=>{const p=estado.registro.protocolos.find(p=>String(p.id)===e.target.value);if(p)confirmar('Usar este modelo?','Os pontos atuais serão substituídos pelos pontos do modelo. Revise antes de salvar.',()=>{estado.rascunho.mapa={pontos:structuredClone(p.pontos),observacoes:p.descricao||''};mudanca();renderAtendimento();},'Usar modelo');};}
async function copiarMapa(id){const m=await api(`/clinico/atendimentos/${estado.registro.agendamento.id}/mapas/${id}`);if(!m)throw new Error('Este registro não tem mapa corporal.');confirmar('Copiar mapa anterior?','Os pontos atuais serão substituídos. Revise para a sessão de hoje.',()=>{estado.rascunho.mapa=m;estado.aba='mapa';mudanca();renderAtendimento();},'Copiar mapa');}
function guardarModeloMapa(){
  if(!estado.rascunho.mapa?.pontos.length){avisar('Marque ao menos um ponto no mapa.');return;}
  abrirDialogo('Guardar modelo de pontos','<label class="campo"><span>Nome do modelo</span><input id="nome-modelo-mapa" maxlength="100" placeholder="Ex.: Sessão habitual"></label><p class="suave">Este modelo ficará disponível para as próximas sessões deste paciente. A evolução continua sendo salva separadamente.</p>','<button class="secundario" data-fechar>Voltar</button><button id="guardar-modelo">Guardar modelo</button>');
  document.querySelector('#guardar-modelo').onclick=()=>executar(async()=>{
    const id=estado.registro.agendamento.id,nome=document.querySelector('#nome-modelo-mapa').value;
    await api(`/clinico/atendimentos/${id}/modelos-mapa`,recibo('modelo-'+id,{nome,mapa:structuredClone(estado.rascunho.mapa)}));
    envios.delete('modelo-'+id);estado.registro=await api('/clinico/atendimentos/'+id);dialog.close();renderAtendimento();toast('Modelo de pontos guardado para este paciente.');
  });
}
function sairDaTela(fn){if(document.querySelector('.termos-na-evolucao[data-coleta-ativa="true"]')){avisar('Volte à evolução pelo botão da coleta antes de mudar de área.');return;}if(estado.alterado)confirmar('Sair sem salvar?','Há alterações na evolução que ainda não foram gravadas.',()=>{estado.alterado=false;return fn();},'Sair sem salvar');else executar(fn);}
main.addEventListener('click',e=>{const b=e.target.closest('[data-acao],[data-aba]');if(!b)return;if(b.dataset.aba){estado.aba=b.dataset.aba;renderAtendimento();return;}const a=b.dataset.acao,id=Number(b.dataset.id);if(a==='voltar'){sairDaTela(agenda);return;}if(a==='novo-documento'){executar(()=>novoDocumento());return;}if(a==='modelo-mapa'){guardarModeloMapa();return;}if(a==='copiar-ultima'||a==='copiar-evolucao'){const h=a==='copiar-ultima'?estado.registro.historico[0]:estado.registro.historico.find(h=>h.id===id);if(h)confirmarCopia(()=>copiarTexto(h),'Copiar esta evolução?');return;}if(a==='copiar-documento'){const d=(b.dataset.tipo==='infusao'?estado.registro.infusoes:estado.registro.documentos).find(d=>d.id===id);executar(()=>novoDocumento(d));return;}if(a==='assinar'){assinar(b.dataset.tipo,id);return;}executar(async()=>{if(a==='abrir-pdf')await abrirPdf(b.dataset.tipo,id);else if(a==='abrir')await abrir(id);else if(a==='hoje'){estado.data=hoje();await agenda();}else if(a==='atualizar')await agenda();else if(a==='novo-bsv'){
  const registro=estado.registro;
  const resultado=await api(`/clinico/atendimentos/${registro.agendamento.id}/novo-bsv`,{});
  if(estado.registro===registro){registro.novoBsv=resultado;renderAtendimento();toast('Paciente incluído no acompanhamento BSV da recepção.');}
}else if(a==='salvar')await salvar();else if(a==='materiais')await registrarMateriais();else if(a==='copiar-mapa')await copiarMapa(id);else if(a==='remover-ponto'){estado.rascunho.mapa.pontos.splice(id,1);mudanca();renderAtendimento();}else if(a==='ponto-manual')adicionarPonto(Number(document.querySelector('#face-manual').value),Number(document.querySelector('#x-manual').value)/100,Number(document.querySelector('#y-manual').value)/100);});});
const posto=criarPosto({estado:()=>estado,api,esc,dia,hora,montar,executar,recibo,abrir,dialogo:abrirDialogo,confirmar,toast,textoDocumento,assinar,abrirPdf,sairDaTela,abrirImagem,limparRecibo:chave=>envios.delete(chave),atualizarDocumentos:async()=>{if(estado.pagina==='ficha')await posto.ficha(estado.ficha.paciente.id,0,'documentos');else{estado.registro=await api('/clinico/atendimentos/'+estado.registro.agendamento.id);renderAtendimento();}}});
criarContinuidade({estado:()=>estado,api,recibo,esc,dialogo:abrirDialogo,executar,toast,recarregar:id=>posto.infusao(id)});
const biblioteca=criarBibliotecaModelos({estado:()=>estado,api,esc,montar,executar,recibo,limparRecibo:chave=>envios.delete(chave),toast,sairDaTela,confirmar,vias});
document.querySelector('#nav-pendencias').onclick=()=>sairDaTela(()=>posto.pendencias());
const planejamento=criarPlanejamentoEnfermagem({estado:()=>estado,api,esc,dia,hora,montar,executar,recibo,toast,dialogo:abrirDialogo,nav:()=>posto.nav()});
document.querySelector('#nav-planejamento').onclick=()=>sairDaTela(()=>planejamento.abrir());

document.querySelector('#nav-enfermagem').onclick=()=>sairDaTela(()=>posto.sessoesEnfermagem());
document.querySelector('#nav-pacientes').onclick=()=>sairDaTela(posto.buscarTela);
document.querySelector('#nav-documentos').onclick=()=>sairDaTela(()=>posto.documentos());
document.querySelector('#nav-modelos').onclick=()=>sairDaTela(()=>biblioteca.abrir());
document.querySelector('#nav-infusoes').onclick=()=>sairDaTela(()=>posto.fila());
document.querySelector('#meu-dia').onclick=()=>sairDaTela(estado.permissoes?.sessoesEnfermagem?()=>posto.sessoesEnfermagem():agenda);
document.querySelector('#sair').onclick=()=>sairDaTela(async()=>{await api('/sair',{});canal?.postMessage('revalidar');limpar();entrada();});
document.querySelector('#portal-termos').onclick=e=>{if(estado.alterado){e.preventDefault();sairDaTela(async()=>location.assign('/profissional/termos.html'));}};
document.querySelector('#nav-treinamento').onclick=e=>{if(estado.alterado){e.preventDefault();sairDaTela(async()=>location.assign('/profissional/treinamento/'));}};
async function revalidar(exibirProtecao=true){
  if(estado.pagina==='entrada'){desproteger();return;}
  const revisao=++revisaoAcesso;
  // Voltar de outra aba confere o acesso em segundo plano, sem cobrir o rascunho.
  // Uma troca explícita de acesso continua protegida até a confirmação.
  const bloquear=exibirProtecao||!shield.hidden;
  if(bloquear)proteger();
  try{
    const s=await api('/sessao');
    if(revisao!==revisaoAcesso||document.hidden)return;
    if(s.contexto!==estado.sessao?.contexto||s.modo!=='equipe'||!s.atendimento){
      limpar();estado.sessao=s;estado.csrf=s.csrf;entrada();
    }else{
      const permissoes=await api('/clinico/acesso');
      if(revisao!==revisaoAcesso||document.hidden)return;
      estado.csrf=s.csrf;estado.permissoes=permissoes;posto.nav();
    }
    desproteger();
  }catch(e){
    if(revisao!==revisaoAcesso||document.hidden)return;
    if(estado.pagina==='entrada'){desproteger();avisar(e.message);}
    else if(bloquear)proteger(e.message);
    else toast('Não foi possível atualizar a conexão. Seu preenchimento permanece nesta tela.');
  }
}
async function encerrarPorInatividade(){
  if(estado.pagina==='entrada')return;
  if(Date.now()-ultimaInteracao<900000){atividade();return;}
  const token=estado.csrf,controle=new AbortController();
  const prazo=setTimeout(()=>controle.abort(),8000);
  const revogacao=fetch('/api/sair',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-TOKEN':token},body:'{}',signal:controle.signal}).catch(()=>null);
  proteger('Encerrando a sessão por inatividade…');
  limpar();entrada();proteger('Sua sessão foi encerrada por inatividade. Entre novamente.');
  canal?.postMessage('revalidar');
  const minhaGeracao=geracao;
  const resposta=await revogacao;clearTimeout(prazo);canal?.postMessage('revalidar');
  if(geracao!==minhaGeracao||estado.pagina!=='entrada')return;
  desproteger();
  avisar(resposta?.ok||[401,403].includes(resposta?.status)?'Sessão encerrada por inatividade. Entre novamente.':'Não foi possível confirmar a saída pela rede. Entre novamente antes de continuar.');
}
function atividade(interacao=false){
  ultimaInteracao=Date.now();clearTimeout(inatividade);
  if(estado.pagina==='entrada')return;
  inatividade=setTimeout(encerrarPorInatividade,900000);
  if(interacao){
    if(Date.now()-ultimaMensagemAtividade>=30000){ultimaMensagemAtividade=Date.now();canal?.postMessage({tipo:'atividade'});}
    renovarAtividade().catch(()=>{});
  }
}
['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev,e=>{if(e.isTrusted)atividade(true);},{passive:true}));
document.addEventListener('visibilitychange',()=>{if(document.hidden)revisaoAcesso++;else revalidar(false);});
window.addEventListener('pageshow',e=>{if(e.persisted)revalidar(false);});
canal?.addEventListener('message',e=>{if(e.data?.tipo==='atividade')atividade();else revalidar();});
document.querySelector('#retomar').onclick=()=>revalidar();
window.addEventListener('beforeunload',e=>{if(estado.alterado){e.preventDefault();e.returnValue='';}});
// Renova apenas enquanto o profissional está usando a tela visível.
setInterval(()=>{if(!document.hidden&&estado.pagina!=='entrada'&&Date.now()-ultimaInteracao<65000)revalidar(false);},60000);


const a1=criarA1({api,dialogo:abrirDialogo,executar,esc,dia,toast,estado:()=>estado,concluido:async(tipo,id,agendaId)=>{
  if(agendaId>0){await abrir(agendaId);estado.aba='documentos';renderAtendimento();}
  else if(tipo==='execucao'||tipo==='infusao')await posto.infusao(id);
  if(agendaId===0&&tipo==='documento'&&estado.ficha)await posto.ficha(estado.ficha.paciente.id,0,'documentos');
  await posto.atualizarContadores(true);
}});
const safeid=criarSafeId({api,confirmar,toast,avisar,estado:()=>estado,acessoAtual:()=>geracao,reabrir:async(tipo,id,agendaId,pacienteId)=>{
  if(agendaId>0){await abrir(agendaId);estado.aba='documentos';renderAtendimento();}
  else if(tipo==='execucao'||tipo==='infusao')await posto.infusao(id);
  else await posto.ficha(pacienteId,0,'documentos');
  await posto.atualizarContadores(true);
}});
document.querySelector('#meu-certificado').onclick=()=>executar(()=>a1.gerenciar());
const voltarAoDia=()=>estado.permissoes?.sessoesEnfermagem?posto.sessoesEnfermagem():agenda();
document.querySelector('#nav-segundo-fator').onclick=()=>sairDaTela(()=>{estado.pagina='conta';atualizarSelecaoNavegacao();return entradaEquipe.ativarSegundoFator({
  aoConcluir:async()=>{document.querySelector('#nav-segundo-fator').hidden=true;posto.nav();await voltarAoDia();},
  aoCancelar:voltarAoDia
});});
iniciar().catch(e=>{entrada();avisar(e.message);});
