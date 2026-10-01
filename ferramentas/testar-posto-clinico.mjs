import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),file=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
  if(!/^\/(profissional\/|marca\/)[a-zA-Z0-9/._-]+$/.test(file)&&!['/portal.js','/portal.css'].includes(file)){res.writeHead(404).end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(path.join('portal',file)));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:820,height:1180},hasTouch:true}),page=await context.newPage();
page.setDefaultTimeout(15000);
let permissoesAdicionais=false,paginarEnfermagem=false;
let enfermagem=false,modo='entrada',perder=true,bloquearEdicao=false,pendenteAntigo=null,rascunhoAntigo=false,consultasFila=0,ultimaEtapaFila=null,revisaoEnviada=null,liberarContextoAntigo=null;const erros=[],emissoes=[],checagens=[];
let liberarChecagem; const tentativasChecagem=[];
let marcarContextoAntigo;
const contextoAntigoEmCurso=new Promise(resolve=>{marcarContextoAntigo=resolve;});
const enviosEnfermagem=[];
const modelosEnfermagem=[{id:5,nome:'Passagem fictícia',texto:'Texto base fictício',versao:'v1'}];
const modelosEvolucao=[];
const ficha={paciente:{id:1,nome:'Paciente fictício <script>teste</script>',dataNascimento:'1980-03-12',convenioNome:'Convênio fictício'},podeAtender:true,podePrescrever:true,podeExecutar:false,pagina:0,mais:false,sessoes:[],evolucoes:[],documentos:[],infusoes:[],medidas:[],anexos:[],problemas:[],enfermagem:[]};
Object.assign(ficha,{podeEditarFicha:true,podeAnexar:true,versaoAnamnese:'vazia',tiposMedida:[{codigo:'PA',nome:'Pressão arterial',unidade:'mmHg',minimo:20,maximo:300,rotuloSegundoValor:'Diastólica'}]});
const gravacoes=[];
const infusao={id:7,numero:'FICTICIO/7',data:'2026-09-16',pacienteId:1,paciente:'Paciente fictício',nascimento:'1980-03-12',situacao:'Assinada',versao:'original',execucaoCompleta:false,exigeAssinaturaEletronicaDaExecucao:true,execucaoAssinadaEletronicamente:false,alergias:[],itens:[{id:10,descricao:'Item fictício sem valor assistencial',via:'Endovenosa',diluente:'SF 0,9%',tempoInfusao:'1h',situacao:'Pendente'}]};
page.on('pageerror',e=>erros.push(e.message));
await page.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname,body=req.method()==='POST'?req.postDataJSON():null;let json={};
  if(p==='/api/sessao')json={csrf:'teste',modo,contexto:'ficticio',demo:true,atendimento:modo==='equipe',coleta:true};
  else if(p==='/api/entrar')modo='equipe';
  else if(p==='/api/sair')modo='entrada';
  else if(p==='/api/pacientes/1')json={id:1,nome:'Paciente de demonstração',nascimento:'1980-03-12',termos:[{nome:'TCLE — BSV',diario:false,estado:'pendente'},{nome:'Termo da sessão — BSV',diario:true,estado:'pendente'}],modelos:[{id:1,nome:'TCLE — BSV',coberto:false},{id:2,nome:'Termo da sessão — BSV',diario:true,coberto:false}],documentos:[]};
  else if(p==='/api/clinico/atividade')json={};
  else if(p==='/api/clinico/acesso')json={nome:'Profissional fictício',atender:!enfermagem||permissoesAdicionais,prescrever:!enfermagem||permissoesAdicionais,enfermagem,sessoesEnfermagem:enfermagem,modalidades:[{codigo:0,nome:'Acupuntura'}]};
  else if(p==='/api/posto/enfermagem/sessoes/buscar'){assert.equal(u.search,'');if(body.situacao==='Hoje'){const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());assert.equal(body.inicio,today);assert.equal(body.fim,today);json={itens:[],mais:false};}else{assert.equal(body.fim,new Date(Date.parse(new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())+'T12:00:00Z')-86400000).toISOString().slice(0,10));if(body.paciente){assert.equal(body.paciente,'Paciente');assert.equal(body.situacao,'Pendentes');}json={itens:[{id:101,pacienteId:1,paciente:ficha.paciente.nome,dataHora:'2026-09-16T10:00:00',medico:'Médico fictício',modalidadeTexto:'BSV + acupuntura',situacao:'Evolução pendente',atendimento:'Concluído — permite registro tardio',registrada:ficha.enfermagem.some(e=>e.faseAtendimento==='Chegada')&&ficha.enfermagem.some(e=>e.faseAtendimento==='AposAplicacao'),chegadaRegistrada:ficha.enfermagem.some(e=>e.faseAtendimento==='Chegada'),concluida:true}],mais:false};json.itens[0].situacao=json.itens[0].registrada?'Chegada e após aplicação registrados':json.itens[0].chegadaRegistrada?'Chegada registrada · após aplicação pendente':'Chegada e após aplicação pendentes';}}
  else if(p==='/api/clinico/safeid')json={habilitado:false};
  else if(p==='/api/posto/modelos-documento'&&req.method()==='GET')json=[...(gravacoes.some(g=>g.nome==='Modelo de teste')?[{id:99,nome:'Modelo de teste',tipo:'Receita',corpo:'Receituário fictício\nTexto livre completo',itens:[],versao:'v1'}]:[]),{id:1,nome:'Modelo fictício',tipo:'Receita',corpo:'Texto de modelo fictício',itens:[]}];
  else if(p==='/api/posto/modelos-evolucao'&&req.method()==='GET')json=modelosEvolucao;
  else if(p==='/api/posto/modelos-evolucao'){assert.ok(body.idempotencia);assert.equal(body.textoEvolucao,'Evolução clínica fictícia');modelosEvolucao.push({...body,id:3,versao:'v1'});json=modelosEvolucao[0];}
  else if(p==='/api/posto/modelos-documento'){gravacoes.push(body);assert.equal(body.tipo,0);assert.equal(body.nome,'Modelo de teste');json={id:99};}
  else if(p==='/api/posto/pacientes/1/enfermagem/edicao'){
    if(bloquearEdicao&&!body.liberar){await route.fulfill({status:409,json:{erro:'Esta sessão está aberta para edição de enfermagem por Enfermeira B fictícia. Seu texto permanece nesta tela.'}});return;}
    assert.ok(body.editorId);json={liberada:!!body.liberar,expiraEm:Date.now()+120000};
  }
  else if(p==='/api/posto/modelos-enfermagem'&&req.method()==='GET')json=modelosEnfermagem;
  else if(p==='/api/posto/modelos-enfermagem'){
    assert.ok(body.idempotencia);assert.ok(body.nome);assert.ok(body.texto);
    const id=body.id||6,anterior=modelosEnfermagem.findIndex(m=>m.id===id);
    if(anterior>=0){assert.equal(body.versao,modelosEnfermagem[anterior].versao);modelosEnfermagem[anterior]={id,nome:body.nome,texto:body.texto,versao:'v2'};}
    else modelosEnfermagem.push({id,nome:body.nome,texto:body.texto,versao:'v1'});
    json=modelosEnfermagem.find(m=>m.id===id);
  }
  else if(p==='/api/clinico/dia')json={profissional:'Profissional fictício',horarios:[]};
  else if(p==='/api/posto/pacientes/buscar'){assert.equal(u.search,'');assert.equal(body.busca,'Paciente');json=[{id:1,nome:ficha.paciente.nome,nascimento:'1980-03-12'}];}
  else if(p==='/api/posto/pacientes/1'){json={...ficha,pagina:Number(u.searchParams.get('pagina')||0),podeAtender:!enfermagem,podePrescrever:!enfermagem,podeExecutar:enfermagem,podeEditarFicha:!enfermagem,podeRegistrarEnfermagem:enfermagem};if(paginarEnfermagem){const pagina=Number(u.searchParams.get('pagina')||0);json.enfermagem=ficha.enfermagem.slice(pagina*2,pagina*2+2);json.maisPorAba={enfermagem:(pagina+1)*2<ficha.enfermagem.length};}}
  else if(p==='/api/posto/pacientes/1/enfermagem/contexto'){
    const dataConsulta=u.searchParams.get('data');
    if(dataConsulta==='2026-09-17'){
      await new Promise(resolve=>{liberarContextoAntigo=resolve;marcarContextoAntigo();});
      json={sessoes:[{id:103,dataHora:'2026-09-17T10:00:00',profissionalId:2,profissional:'Médico fictício'}],medicos:[{id:2,nome:'Médico fictício'}]};
    }else if(dataConsulta==='2026-09-18')json={sessoes:[{id:104,dataHora:'2026-09-18T10:00:00',profissionalId:2,profissional:'Médico fictício'}],medicos:[{id:2,nome:'Médico fictício'}]};
    else json={sessoes:[{id:101,dataHora:'2026-09-16T10:00:00',profissionalId:2,profissional:'Médico fictício',fimAtendimentoEm:'2026-09-16T11:00:00',permiteEvolucaoEnfermagem:true,chegadaHora:ficha.enfermagem.find(e=>e.faseAtendimento==='Chegada')?.hora||null,aposAplicacaoHora:ficha.enfermagem.find(e=>e.faseAtendimento==='AposAplicacao')?.hora||null},{id:102,dataHora:'2026-09-16T12:00:00',profissionalId:2,profissional:'Médico fictício',permiteEvolucaoEnfermagem:false}],medicos:[{id:2,nome:'Médico fictício'}]};
  }
  else if(p==='/api/posto/pacientes/1/enfermagem/22/vincular'){assert.equal(body.agendamentoId,101);assert.equal(body.motivo,'Registro tardio de teste');ficha.enfermagem[0].agendamentoId=101;json={id:22};}
  else if(p==='/api/posto/pacientes/1/infusoes-externas'){assert.equal(body.dados.medicoId,2);assert.equal(body.dados.agendamentoId,102);assert.equal(body.dados.via,1);assert.equal(body.dados.diluente,'SF 0,9%');assert.equal(body.dados.tempo,'1h');assert.equal(body.dados.confirmouAlergia,true);if(body.dados.retificaPrescricaoId)revisaoEnviada=body.dados;infusao.situacao='AguardaEnfermagem';infusao.origemEnfermagem=true;infusao.orientacaoExterna=body.dados.orientacao;infusao.itens[0].via='Intramuscular';infusao.assinaturas=[];infusao.execucaoAssinadaEletronicamente=false;infusao.podeAssinarExecucao=true;json={id:7};}
  else if(p==='/api/posto/pacientes/1/exames'){gravacoes.push(body);ficha.exames=[{id:21,...body}];json={id:21};}
  else if(p==='/api/posto/pacientes/1/enfermagem'){gravacoes.push(body);assert.equal(body.hora,'10:20:00');assert.equal(body.agendamentoId,101);ficha.enfermagem=[{id:22,...body,podeVincular:true,autorNome:'Enfermeira fictícia',autorConselho:'COREN fictício',diagnosticos:[],cuidados:[]}];json={id:22};}
  else if(p==='/api/posto/pacientes/1/enfermagem/observacoes'){
    enviosEnfermagem.push(body);assert.equal(body.agendamentoId,101);
    if(body.observacoes[0].faseAtendimento==='Chegada'){
      assert.equal(body.observacoes.length,3);
      assert.deepEqual(body.observacoes.map(o=>o.hora),['10:20:00','10:40:00','10:55:00']);
      assert.equal(body.observacoes[1].intercorrencia,true);
      assert.equal(body.observacoes[0].negaAlergia,true);assert.equal(body.observacoes[0].alergiaObservada,null);
      assert.deepEqual(body.observacoes[0].sinais,{pressaoSistolica:120,pressaoDiastolica:80,frequenciaCardiaca:72,frequenciaRespiratoria:18,temperatura:null,saturacaoOxigenio:98,dor:null});
      if(enviosEnfermagem.length===1){await route.abort();return;}
      assert.deepEqual(body,enviosEnfermagem[0]);json={ids:[22,23,24]};
    }else{
      assert.equal(body.observacoes[0].faseAtendimento,'AposAplicacao');
      assert.equal(body.observacoes.length,1);assert.equal(body.observacoes[0].hora,'11:30:00');
      assert.equal(body.observacoes[0].sinais.pressaoSistolica,118);
      assert.equal(body.observacoes[0].alergiaObservada,'Dipirona — relato revisado');assert.equal(body.observacoes[0].negaAlergia,false);
      json={ids:[25]};
    }
    ficha.enfermagem.push(...body.observacoes.map((o,i)=>({id:22+ficha.enfermagem.length+i,...o,data:body.data,agendamentoId:body.agendamentoId,podeVincular:true,autorNome:'Enfermeira fictícia',autorConselho:'COREN fictício',diagnosticos:[],cuidados:[]})));
  }
  else if(p==='/api/posto/pacientes/1/documentos'){
    emissoes.push(body);if(perder){perder=false;await route.abort();return;}
    ficha.documentos=[{id:8,numero:'FICTICIO/8',tipo:'Receita',corpo:body.texto,data:'2026-09-16',proprio:true,itens:[]}];json={id:8,tipo:'documento'};
  }
  else if(p==='/api/posto/pendencias')json={desde:'2026-06-18',ate:'2026-09-16',pagina:0,mais:true,maisDocumentos:false,sessoes:[],documentos:(pendenteAntigo?[pendenteAntigo]:ficha.documentos).map(d=>({...d,pacienteId:1,paciente:ficha.paciente.nome})),infusoes:[],podeExecutar:enfermagem};
  else if(p==='/api/posto/pacientes/1/anamnese'){gravacoes.push(body);ficha.anamnese=body;ficha.versaoAnamnese='revisada';}
  else if(p==='/api/posto/pacientes/1/medidas'){gravacoes.push(body);assert.equal(body.valorSecundario,80);ficha.medidas=[{id:11,data:body.data,tipoNome:'Pressão arterial',valor:body.valor,valorSecundario:body.valorSecundario,unidade:'mmHg',versao:'medida'}];}
  else if(p==='/api/posto/pacientes/1/problemas'){gravacoes.push(body);ficha.problemas=[{id:12,tipo:'Alergia',descricao:body.descricao,situacao:'Ativo',versao:'alergia'}];}
  else if(p==='/api/posto/pacientes/1/anexos'&&req.method()==='POST'){gravacoes.push(body);assert.ok(Buffer.from(body.conteudo,'base64').subarray(0,5).equals(Buffer.from('%PDF-')));ficha.anexos=[{id:13,titulo:body.titulo,nomeArquivo:body.nomeArquivo,tipoConteudo:body.tipoConteudo,disponivel:true,data:body.data}];}
  else if(p==='/api/posto/pacientes/1/rascunhos/documento/8'&&req.method()==='GET')json={...ficha.documentos[0],tipo:'documento',versao:'doc-original',tipoDocumento:'Receita'};
  else if(p==='/api/posto/pacientes/1/rascunhos/documento/18'&&req.method()==='GET'){assert.ok(pendenteAntigo);json={...pendenteAntigo,tipo:'documento',versao:'doc-antigo',tipoDocumento:'Receita'};}
  else if(p==='/api/posto/pacientes/1/rascunhos/infusao/7'&&req.method()==='GET'){assert.ok(rascunhoAntigo);json={...infusao,tipo:'infusao',versao:'infusao-antiga',indicacao:'Rascunho fictício antigo'};}
  else if(p==='/api/posto/pacientes/1/rascunhos/documento/8'){gravacoes.push(body);assert.equal(body.versao,'doc-original');ficha.documentos=[{...ficha.documentos[0],id:18,numero:'FICTICIO/18',corpo:body.corpo}];}
  else if(p==='/api/posto/infusoes'){consultasFila++;ultimaEtapaFila=u.searchParams.get('etapa');const registroPendente=enfermagem&&infusao.execucaoAssinadaEletronicamente&&!infusao.registroExecucaoArquivado;json={pagina:0,mais:false,total:1,resumo:{execucaoEnfermagem:enfermagem&&!registroPendente?1:0,assinaturaEnfermagem:enfermagem?2:0,assinaturaMedica:enfermagem?0:1,devolvidasEnfermagem:enfermagem&&infusao.devolvidaEm?1:0,registroPendente:registroPendente?1:0,rascunhosMedicos:rascunhoAntigo?1:0},itens:[{...infusao,...(!enfermagem&&!rascunhoAntigo?{situacao:'AguardaMedico',podeValidarMedico:true,origemEnfermagem:true,execucaoAssinadaEletronicamente:true,registroExecucaoArquivado:true}:{}),situacao:rascunhoAntigo?'Rascunho':infusao.devolvidaEm?'Devolvida':!enfermagem?'AguardaMedico':infusao.situacao,acaoPendente:rascunhoAntigo?'revisarRascunho':infusao.devolvidaEm?'revisarDevolucao':!enfermagem?'assinarMedico':registroPendente?'regularizarRegistro':'executar',pendentes:1}]};if(infusao.devolvidaEm&&!enfermagem||ultimaEtapaFila&&json.itens[0].acaoPendente!==ultimaEtapaFila){json.itens=[];json.total=0;}}
  else if(p==='/api/posto/infusoes/7')json=infusao;
  else if(p==='/api/posto/infusoes/7/checar'){
    tentativasChecagem.push(body);
    await new Promise(resolve=>{liberarChecagem=resolve;});
    if(tentativasChecagem.length===1){await route.abort();return;}
    assert.deepEqual(body,tentativasChecagem[0],'retry conserva o recibo');
    checagens.push(body);infusao.versao='checado';infusao.execucaoCompleta=true;infusao.itens[0].checagem={situacao:'Realizado',data:body.data,hora:body.hora,justificativa:body.justificativa,executanteNome:'Enfermeira fictícia',executanteConselho:'COREN fictício'};infusao.itens[0].situacao='Realizado';
  }
  else if(p==='/api/posto/infusoes/7/encerrar'){assert.equal(body.versao,'checado');infusao.situacao='Encerrada';}
  else if(p==='/api/posto/infusoes/7/devolver'){assert.equal(body.versao,infusao.versao);assert.ok(body.motivo.length>=5);infusao.situacao='Devolvida';infusao.devolvidaEm='2026-09-26T12:00:00';infusao.motivoDevolucao=body.motivo;infusao.podeDevolver=false;infusao.podeValidarMedico=false;infusao.podeRetificar=true;}
  else throw new Error('Rota inesperada '+p);
  if(p==='/api/posto/infusoes')for(const item of json.itens){
    item.etapas=item.origemEnfermagem?[
      {codigo:'execucao',titulo:'Execução registrada',concluida:true},
      {codigo:'enfermagem',titulo:'Assinatura da enfermagem',concluida:true},
      {codigo:'medico',titulo:'Avaliação e assinatura médica',atual:true},
      {codigo:'conclusao',titulo:'Concluída · documentos arquivados'}
    ]:[
      {codigo:'medico',titulo:'Prescrição e assinatura médica',concluida:true},
      {codigo:'execucao',titulo:'Execução e encerramento',atual:true},
      {codigo:'enfermagem',titulo:'Assinatura da enfermagem'},
      {codigo:'conclusao',titulo:'Concluída · documentos arquivados'}
    ];
  }
  await route.fulfill({json});
});
async function validar(){
  for(const width of [320,820,1180]){
    await page.setViewportSize({width,height:1180});await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('#conteudo *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right]));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Largura '+width+' '+JSON.stringify(overflow));
    await page.evaluate(()=>document.documentElement.style.fontSize='');
  }
  await page.setViewportSize({width:820,height:1180});
  const violacoes=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,html:n.html,help:n.failureSummary}))}));
  assert.deepEqual(violacoes,[]);
}
async function capturarEnfermagem(nome){
  await page.evaluate(()=>{document.querySelector('.pular').style.visibility='hidden';scrollTo(0,document.documentElement.scrollHeight);});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
  await page.screenshot({path:'artifacts/'+nome,fullPage:true});
  await page.evaluate(()=>{document.querySelector('.pular').style.visibility='';});
}
async function entrar(){await page.getByLabel('Usuário',{exact:true}).fill('ficticio');await page.getByLabel('Senha',{exact:true}).fill('ficticio');await page.getByRole('button',{name:'Entrar no consultório'}).click();}
try{
  await page.goto(`http://127.0.0.1:${server.address().port}/profissional/`);await entrar();
  await page.getByRole('heading',{name:'Meu dia',exact:true}).waitFor();
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('portal-autenticado')),true);
  assert.ok(await page.locator('.topbar').evaluate(el=>el.getBoundingClientRect().height>=innerHeight),'navegação ocupa a lateral no desktop');
  assert.ok(await page.locator('main').evaluate(el=>el.getBoundingClientRect().left>=224),'conteúdo não fica sob a lateral');
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/portal-desktop.png',fullPage:true});
  await page.setViewportSize({width:320,height:900});
  await page.getByRole('button',{name:'Áreas'}).click();
  assert.equal(await page.locator('#menu-areas').getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('#nav-infusoes').isVisible(),true,'menu móvel expõe todas as áreas');
  assert.equal(await page.getByRole('group',{name:'Atendimento presencial'}).isVisible(),true,'menu inclui coleta de termos habilitada');
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'menu móvel cabe com fonte 200%');
  assert.ok(await page.locator('.topbar img').evaluate(el=>el.getBoundingClientRect().width>=120),'marca permanece legível com fonte ampliada');
  const violacoesMenu=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations.map(v=>({id:v.id,alvos:v.nodes.map(n=>n.target)}));
  assert.deepEqual(violacoesMenu,[],'menu móvel aberto com fonte 200% não tem violação WCAG AA');
  await page.screenshot({path:'artifacts/menu-celular-fonte-ampliada.png',fullPage:true});
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.screenshot({path:'artifacts/menu-celular.png',fullPage:true});
  await page.locator('#nav-modelos').click();await page.getByRole('heading',{name:'Modelos',exact:true}).waitFor();
  assert.equal(await page.locator('#menu-areas').getAttribute('aria-expanded'),'false','escolher uma área recolhe o menu móvel');
  assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('menu-aberto')),false);
  await page.setViewportSize({width:820,height:1180});
  assert.equal(await page.locator('#nav-enfermagem').isVisible(),false);
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  assert.equal(await page.locator('#nav-areas').evaluate(el=>el.scrollWidth>el.clientWidth),true,'menu do tablet tem rolagem horizontal com fonte ampliada');
  await page.locator('#meu-dia').focus();
  for(const id of ['nav-infusoes','nav-pendencias','nav-pacientes','nav-documentos','nav-modelos','portal-termos','nav-treinamento']){
    await page.keyboard.press('Tab');
    await page.waitForFunction(alvo=>{
      const area=document.querySelector('#nav-areas'),item=document.activeElement;
      if(item?.id!==alvo)return false;
      const a=area.getBoundingClientRect(),r=item.getBoundingClientRect();
      return r.left>=a.left-1&&r.right<=a.right+1;
    },id);
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  assert.deepEqual(await page.locator('[data-modelos-aba]').evaluateAll(abas=>abas.map(aba=>aba.tabIndex)),[0,-1],'somente a categoria selecionada entra na ordem de Tab');
  await page.getByRole('tab',{name:'Evolução clínica'}).focus();
  await page.getByRole('tab',{name:'Evolução clínica'}).press('ArrowRight');
  await page.waitForFunction(()=>document.activeElement?.id==='modelos-aba-documentos'&&document.activeElement?.getAttribute('aria-selected')==='true');
  assert.equal(await page.locator('#modelos-painel').getAttribute('aria-labelledby'),'modelos-aba-documentos');
  await page.getByRole('tab',{name:'Receitas, prescrições e documentos'}).press('Home');
  await page.waitForFunction(()=>document.activeElement?.id==='modelos-aba-evolucao'&&document.activeElement?.getAttribute('aria-selected')==='true');
  await page.getByRole('tab',{name:'Receitas, prescrições e documentos'}).focus();
  await page.getByRole('tab',{name:'Receitas, prescrições e documentos'}).press('Enter');
  await page.waitForFunction(()=>document.activeElement?.id==='modelos-aba-documentos'&&document.activeElement?.getAttribute('aria-selected')==='true');
  await page.getByRole('tab',{name:'Receitas, prescrições e documentos'}).press('ArrowLeft');
  await page.waitForFunction(()=>document.activeElement?.id==='modelos-aba-evolucao'&&document.activeElement?.getAttribute('aria-selected')==='true');
  await page.getByRole('button',{name:'Novo modelo'}).click();
  await page.locator('#modelo-form input[name=nome]').fill('Modelo clínico fictício');
  await page.locator('#modelo-form textarea[name=textoEvolucao]').fill('Evolução clínica fictícia');
  await page.getByRole('button',{name:'Salvar modelo'}).click();
  assert.equal(modelosEvolucao.length,1);
  await page.getByRole('tab',{name:'Receitas, prescrições e documentos'}).click();
  await page.locator('#texto-documento-editor').fill('Receituário fictício\nTexto livre completo');
  await page.getByLabel('Nome do modelo').fill('Modelo de teste');await page.getByRole('button',{name:'Salvar novo modelo',exact:true}).click();
  await page.getByText('Modelo salvo e disponível na busca.',{exact:false}).waitFor();await validar();
  await page.locator('#nav-pacientes').click();await page.getByLabel('Nome ou documento do paciente').fill('Paciente');await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.setViewportSize({width:1440,height:900});await page.screenshot({path:'artifacts/busca-pacientes-desktop.png',fullPage:true});
  await page.getByRole('button',{name:'Abrir ficha'}).click();await page.getByRole('heading',{name:ficha.paciente.nome,exact:true}).waitFor();await validar();
  await page.setViewportSize({width:1440,height:900});await page.screenshot({path:'artifacts/ficha-paciente-desktop.png',fullPage:true});await page.setViewportSize({width:820,height:1180});
  assert.equal(await page.locator('#conteudo script').count(),0);
  await page.getByRole('button',{name:'Emitir documento',exact:true}).click();await page.locator('#texto-documento-editor').fill('Receituário fictício\nTexto livre completo');
  assert.equal(await page.locator('#guardar-modelo-documento').isVisible(),false);
  await page.locator('.dialogo-corpo').evaluate(el=>el.scrollTop=0);
  await mkdir('artifacts',{recursive:true});
  await page.getByLabel('Digite parte do nome').fill('teste');await page.getByRole('option',{name:'Modelo de teste'}).click();assert.equal(await page.locator('#usar-modelo').isEnabled(),true);
  await page.screenshot({path:'artifacts/modelos-portal-integrado.png',fullPage:true});
  await page.locator('#dialogo').getByRole('button',{name:'Emitir documento',exact:true}).click();await page.getByText(/Não foi possível confirmar o envio/).waitFor();
  await page.locator('#dialogo').getByRole('button',{name:'Emitir documento',exact:true}).click();await page.getByRole('button',{name:'Abrir PDF'}).waitFor();
  assert.equal(emissoes[0].idempotencia,emissoes[1].idempotencia);assert.equal(emissoes[1].texto,'Receituário fictício\nTexto livre completo');await validar();
  await page.getByRole('button',{name:'Corrigir rascunho',exact:true}).click();await page.getByLabel('Texto do documento',{exact:true}).fill('Texto fictício corrigido');await page.getByLabel('Motivo da correção',{exact:true}).fill('Erro de digitação');await validar();await page.getByRole('button',{name:'Salvar correção',exact:true}).click();await page.getByRole('tabpanel',{name:'Documentos',exact:true}).getByText('Texto fictício corrigido',{exact:true}).waitFor();
  await page.getByRole('tab',{name:'Dados e alertas',exact:true}).click();await page.getByRole('button',{name:'Colher / revisar anamnese',exact:true}).click();await page.getByLabel('Antecedentes pessoais',{exact:true}).fill('Informação fictícia <script>teste</script>');await validar();await page.getByRole('button',{name:'Salvar no prontuário',exact:true}).click();await page.getByText('Informação fictícia <script>teste</script>',{exact:true}).waitFor();assert.equal(await page.locator('#conteudo script').count(),0);
  await page.getByRole('button',{name:'Registrar medida',exact:true}).click();await page.getByLabel('Valor',{exact:true}).fill('120');await page.getByLabel('Segundo valor',{exact:true}).fill('80');await validar();await page.getByRole('button',{name:'Salvar no prontuário',exact:true}).click();await page.getByText('Pressão arterial: 120/80 mmHg',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Registrar problema ou alergia',exact:true}).click();await page.getByLabel('Natureza',{exact:true}).selectOption('1');await page.getByLabel('Descrição',{exact:true}).fill('Alergia fictícia');await page.getByRole('button',{name:'Salvar no prontuário',exact:true}).click();await page.getByText('Alergia fictícia',{exact:true}).waitFor();
  await page.getByRole('tab',{name:'Exames e avaliações',exact:true}).click();await page.getByRole('button',{name:'Registrar resultado de exame',exact:true}).click();await page.getByLabel('Nome do exame',{exact:true}).fill('Exame fictício');await page.getByLabel('Resultado conforme o laudo',{exact:true}).fill('Resultado de teste');await validar();await page.getByRole('button',{name:'Salvar no prontuário',exact:true}).click();await page.getByText('Exame fictício',{exact:true}).waitFor();
  await page.getByRole('tab',{name:'Anexos',exact:true}).click();await page.getByRole('button',{name:'Enviar anexo',exact:true}).click();await page.getByLabel('Arquivo',{exact:true}).setInputFiles({name:'teste.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\n% ficticio')});await page.getByLabel('Título',{exact:true}).fill('Laudo fictício');await validar();await page.locator('#dialogo').getByRole('button',{name:'Enviar anexo',exact:true}).click();await page.getByRole('button',{name:'Abrir anexo PDF',exact:true}).waitFor();
  await page.locator('#nav-pendencias').click();await page.getByRole('heading',{name:'Minhas pendências',exact:true}).waitFor();assert.equal(await page.getByRole('heading',{name:/Infusões para avaliar/}).count(),0);assert.equal(await page.locator('#nav-pendencias').getAttribute('aria-current'),'page');await validar();
  pendenteAntigo={...ficha.documentos[0],data:'2026-09-16'};
  ficha.documentos=Array.from({length:25},(_,i)=>({...pendenteAntigo,id:100+i,numero:'FICTICIO/'+(100+i),data:'2026-09-17'}));
  ficha.mais=true;ficha.maisPorAba={sessoes:true,historico:false,exames:false,documentos:false,enfermagem:false,anexos:false};
  await page.locator('#nav-documentos').click();await page.getByRole('heading',{name:'Documentos para assinar'}).waitFor();assert.equal(await page.locator('#nav-documentos').getAttribute('aria-current'),'page');assert.equal(await page.getByRole('button',{name:'Próxima'}).count(),0,'lista de documentos com uma página não mostra paginação');await page.screenshot({path:'artifacts/documentos-pendentes.png',fullPage:true});await page.getByRole('button',{name:'Abrir este documento'}).click();assert.equal(await page.getByRole('tab',{name:'Documentos',exact:true}).getAttribute('aria-selected'),'true');
  const selecionado=page.locator('[data-documento-selecionado]');await selecionado.getByText('FICTICIO/18').waitFor();assert.equal(await page.locator('.documento-linha').first().getAttribute('data-documento-selecionado'),'true','o documento escolhido deve aparecer primeiro');assert.equal(await selecionado.locator('[data-acao="abrir-pdf"][data-id="18"]').count(),1,'o documento antigo da fila precisa estar acessível');assert.equal(await page.getByRole('button',{name:'Mais antigos'}).count(),0,'documentos com uma página não mostram paginação');
  assert.equal(await page.locator('#aviso-safeid-ficha').isVisible(),true,'assinatura indisponível tem explicação na ficha');
  await page.getByRole('tab',{name:'Sessões',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Mais antigos'}).isEnabled(),true);await page.getByRole('button',{name:'Mais antigos'}).click();await page.getByText('Página 2 · até 25 registros por seção').waitFor();await page.getByRole('tab',{name:'Documentos',exact:true}).click();await page.getByRole('button',{name:'Mais antigos'}).waitFor({state:'hidden'});await validar();
  ficha.documentos=[pendenteAntigo];pendenteAntigo=null;
  // Um médico pode revisar a própria prescrição, mas não executar atos da enfermagem.
  const infusaoAntesDoPerfil=structuredClone(infusao);
  Object.assign(infusao,{podeCancelar:true,proprio:true,origemEnfermagem:false,podeAssinarExecucao:true});
  ficha.infusoes=[{...infusao,assinadaEm:'2026-09-16T09:00:00',assinaturas:[]}];
  await page.locator('#nav-pacientes').click();
  await page.locator('main input').first().fill('Paciente');await page.locator('main input').first().press('Enter');
  await page.locator('[data-posto="ficha"]').first().click();
  await page.getByRole('tab',{name:'Documentos',exact:true}).click();
  await page.getByRole('button',{name:'Revisar ou cancelar',exact:true}).click();
  await page.getByRole('heading',{name:'Acompanhamento da infusão',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Registrar realização',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Salvar e assinar execução',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Assinar execução com SafeID',exact:true}).count(),0);
  assert.equal(await page.getByRole('heading',{name:'Como executar esta infusão',exact:true}).count(),0);
  await page.getByRole('button',{name:'Cancelar registro',exact:true}).waitFor();
  await validar();await page.screenshot({path:'artifacts/infusao-perfil-medico-corrigido.png',fullPage:true});
  for(const chave of Object.keys(infusao))delete infusao[chave];Object.assign(infusao,infusaoAntesDoPerfil);ficha.infusoes=[];

  rascunhoAntigo=true;ficha.infusoes=Array.from({length:25},(_,i)=>({...infusao,id:200+i,numero:'FICTICIO/'+(200+i),data:'2026-09-17',proprio:true,assinaturas:[],itens:[]}));
  await page.locator('#nav-infusoes').click();await page.getByRole('button',{name:'Revisar prescrição',exact:true}).click();await page.getByRole('tab',{name:'Documentos',exact:true}).waitFor();await page.locator('[data-documento-selecionado] [data-editar-ficha="rascunho"][data-id="7"]').waitFor();assert.equal(await page.locator('[data-documento-selecionado] [data-acao="assinar"][data-id="7"]').count(),1,'rascunho antigo abre com sua ação de assinatura');
  rascunhoAntigo=false;ficha.infusoes=[];
  await page.locator('#nav-infusoes').click();await page.getByRole('heading',{name:'Fila de infusões'}).waitFor();await page.getByRole('button',{name:'Avaliar e assinar',exact:true}).waitFor();assert.equal(await page.locator('#nav-infusoes').getAttribute('aria-current'),'page');assert.equal(await page.locator('.fila-resumo .fila-indicador').count(),0,'resumo redundante não compete com uma única pendência');assert.equal(await page.locator('#conteudo').getByRole('button',{name:'Próxima'}).count(),0,'fila com uma página não mostra paginação');assert.equal(await page.getByRole('heading',{name:'Aguardando sua assinatura'}).count(),1);await page.locator('#mensagem').evaluate(el=>el.hidden=true);assert.equal(await page.locator('.etapas-fila-infusao .concluida').count(),2);assert.equal(await page.locator('.etapas-fila-infusao [aria-current=step]').getAttribute('data-etapa-infusao'),'medico');await page.screenshot({path:'artifacts/fila-infusoes-medico.png',fullPage:true});await page.setViewportSize({width:1440,height:900});await page.screenshot({path:'artifacts/fila-infusoes-desktop.png',fullPage:true});await page.setViewportSize({width:820,height:1180});await validar();await page.setViewportSize({width:320,height:800});await page.screenshot({path:'artifacts/fila-infusoes-celular.png',fullPage:true});await page.setViewportSize({width:820,height:1180});
  await page.getByRole('button',{name:'Rascunhos · 0'}).click();await page.getByText('Nenhuma infusão em “Prescrições em rascunho”.').waitFor();assert.equal(await page.locator('.fila-filtro[aria-pressed="true"]').getAttribute('data-etapa'),'revisarRascunho');assert.equal(ultimaEtapaFila,'revisarRascunho');
  await page.getByRole('button',{name:'Assinatura médica · 1'}).click();await page.getByRole('button',{name:'Avaliar e assinar',exact:true}).waitFor();assert.equal(await page.locator('.fila-filtro[aria-pressed="true"]').getAttribute('data-etapa'),'assinarMedico');assert.equal(ultimaEtapaFila,'assinarMedico');
  await page.getByRole('button',{name:'Todas as etapas'}).click();await page.getByRole('button',{name:'Avaliar e assinar',exact:true}).waitFor();assert.equal(ultimaEtapaFila,null);
  await page.locator('#mensagem').evaluate(el=>{el.textContent='Nova pendência na fila de infusões: assinatura do médico responsável.';el.hidden=false;});
  await page.locator('#sair').click();await page.locator('#login').waitFor();assert.equal(await page.locator('#nav-infusoes').textContent(),'Fila de infusões','o contador da sessão anterior deve ser apagado ao sair');assert.equal(await page.locator('#mensagem').isVisible(),false,'aviso da sessão anterior deve sumir imediatamente');assert.equal(await page.locator('#mensagem').textContent(),'','texto do aviso anterior deve ser apagado');const consultasAntes=consultasFila,novaConsulta=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/posto/infusoes');ficha.paciente.nome='Paciente de demonstração';enfermagem=true;await entrar();await novaConsulta;assert.ok(consultasFila>consultasAntes,'o segundo usuário consulta sua própria fila sem aguardar o throttle anterior');assert.doesNotMatch(await page.locator('#mensagem').textContent()||'',/Nova pendência na fila de infusões/,'não comparar contadores de profissionais diferentes');
  await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();assert.equal(await page.locator('#nav-documentos').isVisible(),false);await validar();
  await page.locator('#nav-infusoes').click();await page.getByRole('button',{name:'Localizar paciente · orientação externa'}).click();
  await page.getByRole('heading',{name:'Infusão com orientação externa'}).waitFor();
  await page.getByLabel('Nome ou documento do paciente').fill('Paciente');await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.getByRole('button',{name:'Registrar infusão',exact:true}).click();
  await page.locator('#dialogo').getByText('Infusão com orientação médica externa').waitFor();
  assert.equal(await page.locator('#in-texto').isVisible(),true,'a busca da fila abre diretamente o registro da infusão externa');
  await page.locator('#dialogo').getByRole('button',{name:'Voltar'}).click();
  await page.locator('#nav-enfermagem').click();await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();assert.equal(await page.locator('#en-visao-hoje').getAttribute('aria-selected'),'true');assert.equal(await page.getByLabel('Situação',{exact:true}).count(),0);await validar();
  assert.equal(await page.locator('#en-anterior').count(),0,'agenda vazia não mostra paginação');
  assert.equal(await page.getByRole('button',{name:'Ver sessões anteriores'}).isVisible(),true);
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/sessoes-enfermagem-tablet.png',fullPage:true});
  await page.getByRole('button',{name:'Ver sessões anteriores'}).click();await page.getByRole('heading',{name:'Sessões anteriores',exact:true}).waitFor();assert.equal(await page.locator('#en-visao-historico').getAttribute('aria-selected'),'true');await page.getByLabel('Paciente',{exact:true}).fill('Paciente');await page.getByLabel('Situação',{exact:true}).selectOption('Pendentes');await page.getByRole('button',{name:'Filtrar sessões'}).click();
  await page.getByRole('button',{name:'Registrar chegada',exact:true}).click();await page.locator('#en-sessao option[value="101"]').waitFor({state:'attached'});
  assert.equal(await page.locator('#en-data').inputValue(),'2026-09-16');assert.equal(await page.locator('#en-sessao').inputValue(),'101');await validar();
  await page.getByRole('button',{name:/Voltar à agenda/}).click();
  await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();
  await page.getByRole('tab',{name:'Sessões anteriores',exact:true}).click();await page.getByRole('button',{name:'Registrar chegada',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#en-sessao')?.value==='101'&&!document.querySelector('#en-salvar')?.disabled);await page.locator('#en-texto').fill('Texto ainda não salvo');await page.getByRole('button',{name:/Voltar à agenda/}).click();
  await page.locator('#dialogo').getByRole('button',{name:'Voltar',exact:true}).click();assert.equal(await page.locator('#en-texto').inputValue(),'Texto ainda não salvo');
  await page.getByRole('button',{name:/Voltar à agenda/}).click();await page.getByRole('button',{name:'Sair sem salvar',exact:true}).click();
  await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();
  await page.locator('#nav-infusoes').click();await page.getByRole('heading',{name:/Fila de infusões/}).waitFor();assert.equal(await page.getByRole('button',{name:'Execução · 1'}).count(),1);await page.getByRole('button',{name:'Executar infusão',exact:true}).click();
  await page.getByRole('heading',{name:'Como executar esta infusão'}).waitFor();
  assert.equal(await page.locator('[data-direta]:checked').count(),0);
  for(const opcao of ['1','2']){
    await page.locator('[data-direta][value="'+opcao+'"]').click();
    await page.locator('#direta-justificativa').waitFor();
    await page.locator('#direta-justificativa').fill('   ');
    await page.getByRole('button',{name:'Salvar justificativa',exact:true}).click();
    await page.locator('#erro-dialogo').filter({hasText:'Informe a justificativa.'}).waitFor();
    assert.equal(checagens.length,0);assert.equal(tentativasChecagem.length,0);
    await page.locator('#dialogo').getByRole('button',{name:'Voltar',exact:true}).click();
  }

  assert.equal(await page.getByRole('button',{name:'Salvar e assinar execução',exact:true}).isDisabled(),true);
  await page.locator('[data-hora-item]').fill('10:15');await page.locator('#direta-conferida').check();await validar();
  await page.locator('[data-direta][value="0"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-direta]')?.disabled);
  assert.equal(tentativasChecagem.length,1);liberarChecagem();
  await page.getByText(/Não foi possível confirmar o envio/).waitFor();
  assert.equal(await page.locator('[data-hora-item]').inputValue(),'10:15');
  await page.locator('[data-direta][value="0"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-direta]')?.disabled);liberarChecagem();
  await page.locator('#mensagem.confirmado').filter({hasText:'Execução registrada com sua identificação.'}).waitFor();
  await page.getByRole('button',{name:'Retificar registro'}).waitFor();assert.equal(checagens[0].hora,'10:15:00');assert.equal(checagens[0].confirmouAlergia,true);
  await page.getByRole('button',{name:'Retificar registro'}).click();assert.equal(await page.getByLabel('Situação',{exact:true}).inputValue(),'0');assert.equal(await page.getByLabel('Hora da execução').inputValue(),'10:15');assert.equal(await page.getByLabel('Motivo da retificação').inputValue(),'');await page.locator('#dialogo').getByRole('button',{name:'Voltar'}).click();
  await page.getByRole('button',{name:'Salvar e assinar execução',exact:true}).click();await page.locator('#dialogo').getByRole('button',{name:'Salvar e assinar execução',exact:true}).click();
  await page.getByRole('button',{name:'Assinar execução com SafeID'}).waitFor();assert.equal(await page.getByRole('button',{name:'Assinar execução com SafeID'}).isDisabled(),true);
  assert.equal(await page.locator('#aviso-safeid-infusao').isVisible(),true,'assinatura indisponível tem explicação na infusão');
  assert.equal(await page.locator('.paciente-cabecalho').getByText('AguardaEnfermagem').count(),0,'não expor estado interno');
  infusao.assinaturas=[{papel:'Prescritor',nomeAssinante:'Médico fictício',registroConselho:'CRM fictício',assinadoEm:'2026-09-16T09:00:00',prescricaoArquivada:true},{papel:'Executante',nomeAssinante:'Enfermeira fictícia',registroConselho:'COREN fictício',assinadoEm:'2026-09-16T10:30:00',prescricaoArquivada:true,registroArquivado:false}];infusao.execucaoAssinadaEletronicamente=true;
  await page.locator('#nav-infusoes').click();await page.getByRole('button',{name:'Ver documento indisponível',exact:true}).click();
  await page.getByRole('heading',{name:'Infusão concluída',exact:true}).waitFor();
  await page.getByRole('button',{name:'Prescrição com as duas assinaturas',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Folha de checagens da enfermagem',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Assinar execução com SafeID'}).count(),0);await validar();
  await page.screenshot({path:'artifacts/infusao-concluida-documento-unico.png',fullPage:true});
  await page.getByRole('button',{name:'Ficha completa'}).click();await page.getByRole('heading',{name:ficha.paciente.nome,exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Atender agora',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Emitir documento',exact:true}).count(),0);
  await page.getByRole('tab',{name:'Enfermagem',exact:true}).click();await page.getByRole('button',{name:'Registrar evolução de enfermagem',exact:true}).click();
  await page.evaluate(()=>scrollTo(0,0));
  assert.ok(await page.locator('.enfermagem-editor .rodape-editor').evaluate(el=>el.getBoundingClientRect().top>=innerHeight),'Salvar enfermagem fica após o formulário, sem cobrir campos no tablet');
  assert.equal(await page.locator('[data-en-complemento]').count(),0);
  assert.equal(await page.locator('#en-fase-chegada').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#en-temperatura').count(),0);assert.equal(await page.locator('#en-dor').count(),0);
  assert.equal(await page.getByRole('tab',{name:'Modelos de enfermagem'}).count(),0);
  assert.deepEqual(await page.locator('#nav-areas .nav-item:visible').evaluateAll(es=>es.map(e=>e.id)),['nav-enfermagem','nav-infusoes']);
  await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');await page.waitForFunction(()=>!document.querySelector('#en-texto').readOnly);
  await page.locator('#en-texto').fill('Observação preservada durante a coleta');
  await page.locator('#en-colher-termos').click();
  const frame=page.frameLocator('iframe[title="Termos do paciente nesta evolução"]');
  await frame.getByRole('button',{name:'Ler e colher assinatura',exact:true}).waitFor();assert.equal(context.pages().length,1);
  await page.locator('#en-aba-evolucao').click();assert.equal(await page.locator('#en-texto').inputValue(),'Observação preservada durante a coleta');await page.locator('#en-colher-termos').click();
  await page.locator('#mensagem').evaluate(e=>e.hidden=true);await frame.locator('#entregar').waitFor();await page.waitForFunction(()=>{const f=document.querySelector('.termos-na-evolucao iframe');return f&&f.clientHeight>=f.contentDocument.documentElement.scrollHeight-2;});await page.screenshot({path:'artifacts/termos-dentro-evolucao.png',fullPage:true});
  await page.locator('#en-aba-evolucao').click();await page.locator('#en-texto').waitFor();
  assert.equal(await page.locator('#en-texto').inputValue(),'Observação preservada durante a coleta');
  await page.locator('#en-texto').fill('');await page.locator('#en-gerenciar-modelos').click();
  await page.getByRole('button',{name:'Sair sem salvar',exact:true}).click();await page.getByRole('heading',{name:'Modelos',exact:true}).waitFor();
  await page.getByLabel('Buscar por nome').fill('passa');
  assert.equal(await page.locator('.en-modelo-linha').count(),1);
  await page.getByRole('button',{name:'Editar',exact:true}).click();
  await page.locator('#modelo-form textarea[name=texto]').fill('Texto base revisado');
  await capturarEnfermagem('enfermagem-editar-modelo-tablet.png');
  await page.getByRole('button',{name:'Salvar modelo'}).click();
  await page.getByRole('button',{name:'Novo modelo'}).click();
  await page.locator('#modelo-form input[name=nome]').fill('Modelo adicional fictício');
  await page.locator('#modelo-form textarea[name=texto]').fill('Texto adicional');
  await page.getByRole('button',{name:'Salvar modelo'}).click();
  assert.equal(modelosEnfermagem.length,2);await validar();
  await page.locator('#mensagem').evaluate(el=>el.hidden=true);
  await capturarEnfermagem('enfermagem-modelos-tablet.png');
  await page.locator('#nav-enfermagem').click();await page.getByRole('tab',{name:'Sessões anteriores',exact:true}).click();await page.locator('[data-sessao-enfermagem]').click();await page.locator('#en-voltar').waitFor();await page.locator('#en-voltar').click();
  await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();
  await page.getByRole('tab',{name:'Sessões anteriores',exact:true}).click();await page.locator('[data-sessao-enfermagem]').click();
  await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');
  await page.waitForFunction(()=>!document.querySelector('#en-salvar')?.disabled);
  assert.equal(await page.locator('.reserva-aviso').count(),0);
  await page.getByLabel('Buscar modelo',{exact:true}).fill('passa');
  await page.getByRole('option',{name:'Passagem fictícia'}).click();
  await page.getByRole('button',{name:'Aplicar modelo'}).click();
  assert.equal(await page.locator('#en-texto').inputValue(),'Texto base revisado');
  await page.locator('#en-texto').fill('Observação fictícia para teste');
  bloquearEdicao=true; // Mesmo uma API antiga de reserva indisponível não é chamada.
  await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');
  assert.equal(await page.locator('#en-texto').inputValue(),'Observação fictícia para teste');
  assert.equal(await page.locator('#en-salvar').isDisabled(),false);
  await page.getByLabel('PA sistólica (mmHg)').fill('120');await page.getByLabel('PA diastólica (mmHg)').fill('80');
  await page.getByLabel('FC (bpm)').fill('72');await page.getByLabel('FR (irpm)').fill('18');
  await page.getByLabel('SpO₂ (%)').fill('98');
  await page.getByLabel('Hora do fato',{exact:true}).first().fill('10:20');
  await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');
  await page.getByRole('button',{name:'Salvar chegada'}).click();
  await page.getByText('Informe Sim ou Não se o paciente relata alergias.').waitFor();assert.equal(enviosEnfermagem.length,0);
  await page.getByLabel('Não',{exact:true}).check();
  await page.getByRole('button',{name:'Adicionar intercorrência'}).click();
  await page.getByLabel('Hora do fato',{exact:true}).nth(1).fill('10:40');
  await page.getByLabel('Descrição',{exact:true}).nth(0).fill('Intercorrência fictícia para teste');
  await page.getByRole('button',{name:'Adicionar observação'}).click();
  await page.getByLabel('Hora do fato',{exact:true}).nth(2).fill('10:55');
  await page.getByLabel('Descrição',{exact:true}).nth(1).fill('Observação complementar fictícia');
  await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');
  assert.equal(await page.locator('#en-sessao option[value="102"]').count(),0);assert.equal(await page.locator('#en-sessao option[value="avulso"]').count(),0);
  await validar();
  for(const width of [320,820,1180]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>scrollTo(0,0));
    const salvar=page.getByRole('button',{name:'Salvar chegada'});
    const antes=await salvar.boundingBox();
    assert.ok(antes.y>=900,'Salvar não cobre os campos durante o preenchimento em '+width);
    await salvar.scrollIntoViewIfNeeded();
    const depois=await salvar.boundingBox();
    assert.ok(depois.y>=0&&depois.y+depois.height<=900,'Salvar alcançável ao final do formulário em '+width);
  }
  await page.setViewportSize({width:320,height:900});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'artifacts/enfermagem-preenchida-celular.png',fullPage:true});
  await page.setViewportSize({width:820,height:1180});
  await page.locator('#mensagem').evaluate(el=>el.hidden=true);
  await capturarEnfermagem('enfermagem-observacoes-tablet.png');
  await page.getByRole('button',{name:'Salvar chegada'}).click();await page.getByText(/Não foi possível confirmar o envio/).waitFor();assert.equal(await page.getByLabel('Descrição',{exact:true}).nth(0).inputValue(),'Intercorrência fictícia para teste');
  await page.getByRole('button',{name:'Salvar chegada'}).click();await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();
  assert.equal(await page.locator('#en-visao-hoje').getAttribute('aria-selected'),'true');assert.equal(await page.locator('#lista-sessoes-enfermagem li').count(),0,'sessão antiga fica fora de Hoje');await page.getByRole('tab',{name:'Sessões anteriores'}).click();await page.getByText('Chegada registrada · após aplicação pendente · Concluído — permite registro tardio',{exact:true}).waitFor();await validar();
  assert.equal(ficha.enfermagem.filter(e=>e.agendamentoId===101).length,3);
  const chegadaOriginal=ficha.enfermagem.find(e=>e.agendamentoId===101&&e.faseAtendimento==='Chegada').texto;
  ficha.enfermagem.find(e=>e.agendamentoId===101&&e.faseAtendimento==='Chegada').texto='CHEGADA\n\n'+chegadaOriginal+'\n\nAlergia observada: Narrativa fictícia anterior\n\nAlergia: NEGA.';
  await page.getByRole('button',{name:'Registrar após aplicação',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#en-salvar')?.disabled);
  assert.equal(await page.locator('[name="en-alergia-resposta"]:checked').count(),0,'negativa não vira alergia relatada');
  await page.getByRole('button',{name:/Voltar à agenda/}).click();await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();
  ficha.enfermagem.find(e=>e.agendamentoId===101&&e.faseAtendimento==='Chegada').texto='CHEGADA\n\n'+chegadaOriginal+'\n\nAlergia observada: Dipirona';
  await page.getByRole('tab',{name:'Sessões anteriores',exact:true}).click();await page.getByRole('button',{name:'Registrar após aplicação',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#en-salvar')?.disabled);
  assert.equal(await page.getByLabel('Sim',{exact:true}).isChecked(),true);assert.equal(await page.locator('#en-alergia').inputValue(),'Dipirona');assert.equal(await page.locator('#en-alergia').isEnabled(),true);
  await page.getByLabel('Data da observação',{exact:true}).fill('2026-09-16');
  await page.locator('#en-sessao option[value="101"]').waitFor({state:'attached'});
  await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');
  assert.equal(await page.locator('#en-fase-fim').getAttribute('aria-pressed'),'true');
  await page.locator('#en-alergia').fill('Dipirona — relato revisado');
  await page.getByLabel('PA sistólica (mmHg)').fill('118');await page.getByLabel('PA diastólica (mmHg)').fill('78');await page.getByLabel('FC (bpm)').fill('70');await page.getByLabel('FR (irpm)').fill('17');await page.getByLabel('SpO₂ (%)').fill('99');
  await page.getByLabel('Hora do fato',{exact:true}).first().fill('11:30');
  await page.getByRole('button',{name:'Copiar evolução da chegada',exact:true}).click();
  assert.equal(await page.locator('#en-texto').inputValue(),chegadaOriginal);
  assert.equal(await page.locator('#en-alergia').inputValue(),'Dipirona — relato revisado','copiar texto preserva a revisão da alergia');
  assert.equal(await page.getByLabel('PA sistólica (mmHg)').inputValue(),'118');
  assert.equal(await page.getByLabel('Hora do fato',{exact:true}).first().inputValue(),'11:30');
  await page.locator('#en-texto').fill('Ajuste livre preservado');
  await page.getByRole('button',{name:'Copiar evolução da chegada',exact:true}).click();
  await page.locator('#dialogo').getByRole('button',{name:'Voltar',exact:true}).click();
  assert.equal(await page.locator('#en-texto').inputValue(),'Ajuste livre preservado');
  await page.locator('#en-texto').fill('Paciente fictício após aplicação, em teste.');
  await page.getByLabel('Não',{exact:true}).check();assert.equal(await page.locator('#en-alergia').inputValue(),'');await page.getByLabel('Sim',{exact:true}).check();await page.locator('#en-alergia').fill('Dipirona — relato revisado');await validar();
  await page.locator('#mensagem').evaluate(el=>el.hidden=true);
  await capturarEnfermagem('enfermagem-apos-aplicacao-tablet.png');
  await page.getByRole('button',{name:'Salvar após aplicação'}).click();
  await page.getByRole('heading',{name:'Sessões de hoje',exact:true}).waitFor();assert.equal(await page.locator('#lista-sessoes-enfermagem li').count(),0,'registro histórico não aparece na agenda de hoje');await page.getByRole('tab',{name:'Sessões anteriores'}).click();
  await page.getByText('Chegada e após aplicação registrados · Concluído — permite registro tardio',{exact:true}).waitFor();
  paginarEnfermagem=true;ficha.enfermagem.push({...ficha.enfermagem[0],id:999,agendamentoId:999,texto:'Registro de outra sessão'});
  await page.getByRole('button',{name:'Ver registros',exact:true}).click();await page.getByText('Paciente fictício após aplicação, em teste.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('tab',{name:'Enfermagem',exact:true}).count(),0);assert.equal(await page.locator('#folha-enfermagem .historico-item').count(),4);assert.equal(await page.getByText('Registro de outra sessão',{exact:true}).count(),0);paginarEnfermagem=false;ficha.enfermagem=ficha.enfermagem.filter(n=>n.id!==999);
  await page.getByRole('heading',{name:'Registro de enfermagem',exact:true}).waitFor();await validar();
  await page.evaluate(()=>{window.print=()=>{window.__imprimiu=true;};});await page.getByRole('button',{name:'Imprimir registro',exact:true}).click();assert.equal(await page.evaluate(()=>window.__imprimiu),true);
  await page.emulateMedia({media:'print'});assert.equal(await page.locator('#folha-enfermagem').isVisible(),true);assert.equal(await page.locator('.topbar').isVisible(),false);assert.equal(await page.locator('#en-folha-imprimir').isVisible(),false);
  await page.pdf({path:'artifacts/registro-enfermagem-impressao.pdf',preferCSSPageSize:true,printBackground:true});
  await page.locator('#protecao').evaluate(e=>e.hidden=false);assert.equal(await page.locator('body').isVisible(),false,'acesso bloqueado não imprime o registro');await page.locator('#protecao').evaluate(e=>e.hidden=true);
  await page.emulateMedia({media:'screen'});await page.locator('#mensagem').evaluate(e=>e.hidden=true);await page.screenshot({path:'artifacts/registro-enfermagem-folha.png',fullPage:true});
  await page.getByRole('button',{name:/Voltar à agenda/}).click();await page.getByRole('heading',{name:'Sessões anteriores',exact:true}).waitFor();
  assert.equal(ficha.enfermagem.filter(e=>e.agendamentoId===101&&e.faseAtendimento).length,2);
  // Exercita o vínculo de um registro legado avulso.
  ficha.enfermagem[0].agendamentoId=null;
  await page.locator('#nav-infusoes').click();await page.getByRole('button',{name:'Ver documento indisponível',exact:true}).click();await page.getByRole('button',{name:'Ficha completa',exact:true}).click();await page.getByRole('tab',{name:'Enfermagem',exact:true}).click();
  await page.getByRole('button',{name:'Vincular à sessão',exact:true}).click();await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('101');await page.getByLabel('Motivo do vínculo',{exact:true}).fill('Registro tardio de teste');await validar();await page.getByRole('button',{name:'Vincular à sessão original',exact:true}).click();await page.getByText('Vinculada à sessão #101',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Registrar infusão externa realizada',exact:true}).click();
  const dataExecucao=page.getByLabel('Data da execução',{exact:true});
  await dataExecucao.fill('2026-09-17');await contextoAntigoEmCurso;
  await dataExecucao.fill('2026-09-18');await page.locator('#en-sessao option[value="104"]').waitFor({state:'attached'});
  const respostaAntiga=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/posto/pacientes/1/enfermagem/contexto'&&new URL(r.url()).searchParams.get('data')==='2026-09-17');
  liberarContextoAntigo();await respostaAntiga;
  assert.equal(await page.locator('#en-sessao option[value="104"]').count(),1,'a sessão da data mais recente permanece');
  assert.equal(await page.locator('#en-sessao option[value="103"]').count(),0,'a resposta antiga não substitui a data atual');
  await dataExecucao.fill('2026-09-16');await page.locator('#en-sessao option[value="102"]').waitFor({state:'attached'});
  await page.getByLabel('Hora da execução',{exact:true}).fill('10:20');await page.getByLabel('Hora da prescrição / orientação',{exact:true}).fill('09:15');await page.getByLabel('Sessão do atendimento',{exact:true}).selectOption('102');assert.equal(await page.getByLabel('Médico responsável',{exact:true}).inputValue(),'2');await page.getByLabel('Orientação médica recebida fora do sistema',{exact:true}).fill('Orientação fictícia de teste');await page.getByLabel('Infusão realizada — descrição completa',{exact:true}).fill('Execução fictícia de teste');assert.equal(await page.getByLabel('Via de administração',{exact:true}).inputValue(),'');await page.getByLabel('Via de administração',{exact:true}).selectOption('1');await page.getByLabel('Conferi paciente, orientação médica, alergias e o procedimento realizado.',{exact:true}).check();await validar();await page.getByRole('button',{name:'Salvar registro e revisar assinatura',exact:true}).click();await page.getByRole('button',{name:'Assinar execução com SafeID'}).waitFor();await page.getByRole('heading',{name:'Próxima etapa da enfermagem'}).waitFor();assert.equal(await page.getByRole('button',{name:'Retificar registro'}).count(),0);await validar();
  await page.locator('#mensagem').evaluate(el=>el.hidden=true);await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/continuidade-enfermagem.png',fullPage:true});
  Object.assign(infusao,{situacao:'AguardaMedico',versao:'assinada',profissionalId:2,agendamentoId:102,hora:'09:15:00',
    podeValidarMedico:true,podeDevolver:true,podeAssinarExecucao:false,execucaoAssinadaEletronicamente:true,registroExecucaoArquivado:true});
  infusao.itens[0].checagem={data:'2026-09-16',hora:'10:20:00',executanteNome:'Enfermeira fictícia',executanteConselho:'COREN fictício'};
  await page.locator('#sair').click();enfermagem=false;await entrar();
  await page.locator('#nav-infusoes').click();await page.getByRole('button',{name:'Avaliar e assinar',exact:true}).click();
  await page.getByRole('button',{name:'Devolver à enfermagem'}).click();
  await page.getByLabel('Motivo da devolução').fill('Rever o horário da execução fictícia');
  await page.locator('#dialogo').getByRole('button',{name:'Devolver à enfermagem'}).click();
  await page.getByRole('heading',{name:'Fila de infusões'}).waitFor();
  assert.equal(infusao.motivoDevolucao,'Rever o horário da execução fictícia');
  await page.locator('#sair').click();enfermagem=true;await entrar();
  await page.locator('#nav-infusoes').click();await page.getByRole('heading',{name:'Devolvidas à enfermagem'}).waitFor();
  await page.getByRole('button',{name:'Revisar devolução',exact:true}).click();
  await page.getByText('Rever o horário da execução fictícia',{exact:false}).first().waitFor();
  await page.getByRole('button',{name:'Revisar devolução'}).last().click();
  assert.equal(await page.getByLabel('Hora da execução',{exact:true}).inputValue(),'10:20');
  assert.equal(await page.getByLabel('Médico responsável',{exact:true}).inputValue(),'2');
  assert.equal(await page.getByLabel('Via de administração',{exact:true}).inputValue(),'1');
  await page.getByLabel('Hora da execução',{exact:true}).fill('10:45');
  await page.getByLabel('Conferi paciente, orientação médica, alergias e o procedimento realizado.',{exact:true}).check();
  const invalidos=await page.locator('#dialogo [required]').evaluateAll(els=>els.filter(el=>!el.checkValidity()).map(el=>[el.id,el.value,el.validationMessage]));
  assert.deepEqual(invalidos,[],'formulário de revisão preenchido');
  const respostaRevisao=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/posto/pacientes/1/infusoes-externas');
  await page.getByRole('button',{name:'Salvar registro e revisar assinatura',exact:true}).click();await respostaRevisao;
  assert.equal(revisaoEnviada?.retificaPrescricaoId,7);
  assert.equal(revisaoEnviada?.hora,'10:45:00');
  await validar();
  await page.locator('#sair').click();permissoesAdicionais=true;await entrar();
  await page.getByRole('heading',{name:/^Sessões (de hoje|anteriores)$/}).waitFor();
  assert.deepEqual(await page.locator('.nav-item:visible').evaluateAll(els=>els.map(el=>el.id)),['nav-enfermagem','nav-infusoes'],'perfil de enfermagem mantém duas áreas mesmo com permissões adicionais');
  assert.equal(await page.locator('#nav-enfermagem').innerText(),'Agenda');
  assert.match(await page.locator('#nav-infusoes .nav-rotulo').innerText(),/^Execução de enfermagem(?: · [0-9]+)?$/);
  await page.setViewportSize({width:1440,height:900});await page.screenshot({path:'artifacts/menu-enfermagem-corrigido.png',fullPage:true});
  assert.deepEqual(erros,[]);console.log('Posto: ficha, receita avulsa, devolução e revisão, enfermagem, responsividade e acessibilidade aprovados.');
}catch(e){console.error({erros,tela:await page.locator('#dialogo').innerText(),erroDialogo:await page.locator('#erro-dialogo').textContent().catch(()=>null)});throw e;}finally{await browser.close();server.close();}
