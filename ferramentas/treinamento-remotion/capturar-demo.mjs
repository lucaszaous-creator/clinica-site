import {createServer} from 'node:http';
import {readFile, mkdir, writeFile, stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const projeto=path.dirname(fileURLToPath(import.meta.url));
const raiz=path.resolve(projeto,'../..');
const portal=path.join(raiz,'portal');
const destino=path.join(projeto,'public','capturas','pacientes-ficha');
const telas=path.join(projeto,'public','capturas','telas');
const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const hoje='2026-09-26';
const paciente={id:101,nome:'Marina Exemplo',documento:'000.000.000-00',dataNascimento:'1984-05-14',telefone:'(00) 00000-0000',email:'marina@example.invalid',endereco:'Rua Exemplo, 10',sexo:'Feminino',convenioNome:'Convênio Demonstração',observacoes:'Cadastro fictício para treinamento.'};
const ficha={paciente,pagina:0,mais:false,podeAtender:true,podePrescrever:true,podeExecutar:false,podeEditarFicha:true,podeAnexar:true,podeRegistrarEnfermagem:false,sessoes:[{id:201,dataHora:'2026-09-26T09:00:00',modalidade:'Consulta',situacao:'Agendado',profissional:'Dr. Modelo',proprio:true,evolucaoSalva:false}],evolucoes:[{id:301,data:'2026-09-12',profissional:'Dr. Modelo',queixaPrincipal:'Revisão clínica de demonstração',textoEvolucao:'Registro fictício para mostrar o histórico do prontuário.',evaAntes:4,evaDepois:2,temMapa:false}],documentos:[],infusoes:[],medidas:[],anexos:[],problemas:[{id:401,tipo:'Alergia',descricao:'Exemplo fictício de alerta',situacao:'Ativo'}],enfermagem:[],exames:[],avaliacoes:[],campos:[],anamnese:null,versaoAnamnese:'v1',tiposMedida:[{codigo:'PA',nome:'Pressão arterial',unidade:'mmHg',minimo:20,maximo:300,rotuloSegundoValor:'Diastólica'}]};
const atendimento=JSON.parse(await readFile(path.join(raiz,'ferramentas','fixtures','atendimento-clinico.json'),'utf8'));
atendimento.agendamento.id=201;atendimento.agendamento.pacienteId=101;atendimento.agendamento.dataHora='2026-09-26T09:00:00';atendimento.paciente.nome=paciente.nome;atendimento.paciente.nascimento=paciente.dataNascimento;atendimento.profissional='Dr. Modelo';
const documento={id:501,numero:'DEMO/501',tipo:'Receita',titulo:'Receituário de demonstração',corpo:'Texto fictício. Sem valor clínico.',data:hoje,proprio:true,assinadoEm:null,itens:[]};
const infusao={id:701,numero:'DEMO/701',data:hoje,hora:'09:00:00',pacienteId:101,paciente:paciente.nome,nascimento:paciente.dataNascimento,situacao:'Assinada',acaoPendente:'executar',versao:'demo-v1',pendentes:1,execucaoCompleta:false,origemEnfermagem:false,exigeAssinaturaEletronicaDaExecucao:true,execucaoAssinadaEletronicamente:false,registroExecucaoArquivado:false,alergias:['Exemplo fictício de alerta'],assinaturas:[],itens:[{id:702,descricao:'Item de infusão fictício, sem valor assistencial',dose:'Exemplo',via:'Endovenosa',diluente:'SF 0,9%',volume:'100 mL',tempoInfusao:'1h',situacao:'Pendente'}]};
let modo='entrada',papel='medico',safeid=false,materiaisConferidos=false,coletaEstado=null,novaInfusao=null;

const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const nome=pathname.endsWith('/')?pathname+'index.html':pathname;
  if(!/^(\/index\.html|\/portal\.(?:js|css)|\/(?:profissional\/|marca\/)[a-zA-Z0-9/._-]+)$/.test(nome)){res.writeHead(404).end();return;}
  try{const arquivo=path.resolve(portal,'.'+nome);if(!arquivo.startsWith(portal+path.sep))throw Error('path');res.writeHead(200,{'Content-Type':tipos[path.extname(arquivo)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(arquivo));}
  catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1180,height:780},deviceScaleFactor:1,locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce'});
const origemLocal=`http://127.0.0.1:${server.address().port}/`;
await context.route('**/*',route=>route.request().url().startsWith(origemLocal)?route.fallback():route.abort());
const page=await context.newPage();
const erros=[];page.on('pageerror',erro=>erros.push(erro.message));
page.on('request',request=>{if(!request.url().startsWith(`http://127.0.0.1:${server.address().port}/`))erros.push('Requisição externa bloqueada: '+request.url());});
await page.route('**/api/**',async route=>{
  const r=route.request(),url=new URL(r.url()),p=url.pathname;
  let resposta;
  if(p==='/api/sessao')resposta={csrf:'demo-local',modo,contexto:'treinamento-local',demo:true,atendimento:modo==='equipe',coleta:true};
  else if(p==='/api/entrar'){modo='equipe';resposta={};}
  else if(p==='/api/sair'){modo='entrada';resposta={};}
  else if(p==='/api/clinico/atividade')resposta={};
  else if(p==='/api/clinico/acesso')resposta={nome:papel==='medico'?'Dr. Modelo':'Enf. Exemplo',atender:papel==='medico',prescrever:papel==='medico',enfermagem:papel==='enfermagem',sessoesEnfermagem:papel==='enfermagem',modalidades:[{codigo:4,nome:'Consulta'}]};
  else if(p==='/api/clinico/safeid')resposta={habilitado:safeid};
  else if(p==='/api/clinico/dia')resposta={profissional:'Dr. Modelo',horarios:[{id:201,pacienteId:101,nome:paciente.nome,nascimento:paciente.dataNascimento,dataHora:'2026-09-26T09:00:00',modalidade:'Consulta',finalizado:atendimento.agendamento.finalizado===true}]};
  else if(p==='/api/clinico/atendimentos/201')resposta=atendimento;
  else if(p==='/api/clinico/atendimentos/201/salvar'){
    atendimento.evolucao={...atendimento.evolucao,...r.postDataJSON().evolucao,id:801,versao:'v2'};
    atendimento.agendamento.finalizado=true;
    atendimento.materiaisHabilitados=true;
    resposta={evolucaoId:801,versao:'v2',finalizado:true,guias:0,avisos:[]};
  }
  else if(p==='/api/clinico/atendimentos/201/materiais'){if(r.method()==='POST'){materiaisConferidos=true;resposta={mensagem:'Baixa registrada no estoque de demonstração.'};}else resposta={conferido:materiaisConferidos,registrado:materiaisConferidos,semConsumo:false,pendencia:null,itens:[{itemId:901,nome:'Material de demonstração',codigoInterno:'DEMO-901',unidade:'un',saldo:20,exigirLote:true}]};}
  else if(p==='/api/dia')resposta={data:hoje,pacientes:[{pacienteId:101,nome:paciente.nome,nascimento:paciente.dataNascimento,horario:'2026-09-26T09:00:00',termos:[{nome:'Termo de demonstração',estado:coletaEstado==='arquivado'?'arquivado':'pendente'}]}]};
  else if(p==='/api/pacientes/101')resposta={id:101,nome:paciente.nome,nascimento:paciente.dataNascimento,termos:[{nome:'Termo de demonstração',estado:coletaEstado==='arquivado'?'arquivado':'pendente',assinadoEm:coletaEstado==='arquivado'?'2026-09-26T11:00:00':null}],modelos:[{id:1001,nome:'Termo de demonstração',coberto:coletaEstado==='arquivado',diario:true}],documentos:[]};
  else if(p==='/api/pacientes')resposta=[{id:101,nome:paciente.nome,nascimento:paciente.dataNascimento,termos:[{nome:'Termo de demonstração',estado:'pendente'}]}];
  else if(p==='/api/preparar'){modo='paciente';coletaEstado='preparado';resposta={};}
  else if(p==='/api/coletas')resposta=coletaEstado?[{id:1002,estado:coletaEstado,expiraEm:Date.now()+300000,conteudoHash:'demo-hash',titulo:'Termo de demonstração',numero:'DEMO/1002',documento:{nome:paciente.nome,nascimento:paciente.dataNascimento,titulo:'Termo de demonstração',numero:'DEMO/1002',corpo:'Documento fictício para treinamento. Não produz consentimento real.',itens:[{ordem:1,codigo:'LEITURA',descricao:'Li o termo de demonstração e tirei minhas dúvidas.'}]}}]:[];
  else if(p==='/api/coletas/1002/assinar'){coletaEstado='arquivado';resposta={};}
  else if(p==='/api/posto/agenda')resposta={data:hoje,profissional:'Enf. Exemplo',horarios:[{id:201,pacienteId:101,nome:paciente.nome,nascimento:paciente.dataNascimento,dataHora:'2026-09-26T09:00:00',modalidade:'Consulta',finalizado:false}]};
  else if(p==='/api/posto/enfermagem/sessoes/buscar')resposta={itens:[{id:201,pacienteId:101,paciente:paciente.nome,dataHora:'2026-09-26T09:00:00',medico:'Dr. Modelo',modalidadeTexto:'Consulta',situacao:'Chegada pendente',atendimento:'Em andamento',registrada:false,chegadaRegistrada:false,concluida:false}],mais:false};
  else if(p==='/api/posto/pacientes/101/enfermagem/contexto')resposta={sessoes:[{id:201,dataHora:'2026-09-26T09:00:00',profissionalId:2,profissional:'Dr. Modelo',permiteEvolucaoEnfermagem:true}],medicos:[{id:2,nome:'Dr. Modelo'}]};
  else if(p==='/api/posto/pacientes/101/enfermagem/edicao')resposta={liberada:true,expiraEm:Date.now()+120000};
  else if(p==='/api/posto/pacientes/101/enfermagem/observacoes')resposta={ids:[802]};
  else if(p==='/api/posto/pacientes/101/infusoes-externas'){novaInfusao={...infusao,id:703,numero:'DEMO/703',versao:'demo-v2',situacao:'AguardaEnfermagem',acaoPendente:'assinarEnfermagem',retificaPrescricaoId:701,motivoDevolucao:null,podeRetificar:false,podeDevolver:false,podeValidarMedico:false,podeAssinarExecucao:true,assinaturas:[]};resposta={id:703};}
  else if(p==='/api/posto/modelos-evolucao')resposta=[{id:901,nome:'Evolução de demonstração',textoEvolucao:'Texto clínico fictício para treinamento.',versao:'v1'}];
  else if(p==='/api/posto/modelos-enfermagem')resposta=[{id:902,nome:'Passagem de demonstração',texto:'Evolução fictícia para treinamento.',versao:'v1'}];
  else if(p==='/api/posto/modelos-documento')resposta=[{id:903,nome:'Receituário de demonstração',tipo:'Receita',corpo:'Texto fictício. Sem valor clínico.',itens:[]}];
  else if(p==='/api/posto/pendencias')resposta={desde:'2026-06-26',ate:hoje,pagina:0,mais:false,maisDocumentos:false,sessoes:[],documentos:[{...documento,pacienteId:101,paciente:paciente.nome}],recepcao:[],podeExecutar:papel==='enfermagem'};
  else if(p==='/api/posto/infusoes')resposta={pagina:0,mais:false,total:1,resumo:{devolvidasEnfermagem:papel==='enfermagem'&&infusao.acaoPendente==='revisarDevolucao'?1:0,execucaoEnfermagem:papel==='enfermagem'&&infusao.acaoPendente==='executar'?1:0,assinaturaEnfermagem:papel==='enfermagem'&&infusao.acaoPendente==='assinarEnfermagem'?1:0,assinaturaMedica:papel==='medico'&&infusao.acaoPendente==='assinarMedico'?1:0,registroPendente:0,rascunhosMedicos:0},itens:[infusao]};
  else if(p==='/api/posto/infusoes/701')resposta=infusao;
  else if(p==='/api/posto/infusoes/703')resposta=novaInfusao;
  else if(p==='/api/posto/infusoes/701/devolver'){Object.assign(infusao,{situacao:'Devolvida',acaoPendente:'revisarDevolucao',motivoDevolucao:r.postDataJSON().motivo,podeRetificar:true,podeDevolver:false,podeValidarMedico:false});resposta={id:701};}
  else if(p==='/api/posto/infusoes/701/checar'){infusao.itens[0].situacao='Realizado';infusao.itens[0].checagem={data:hoje,hora:'10:15:00',executanteNome:'Enf. Exemplo',executanteConselho:'COREN DEMO'};infusao.execucaoCompleta=true;resposta={id:701};}
  else if(p==='/api/posto/infusoes/701/encerrar'){infusao.situacao='AguardaEnfermagem';infusao.acaoPendente='assinarEnfermagem';resposta={id:701};}
  else if(p==='/api/posto/infusoes/701/horarios'){resposta={id:701};}
  else if(p==='/api/posto/pacientes/buscar')resposta=[{id:paciente.id,nome:paciente.nome,nascimento:paciente.dataNascimento}];
  else if(p==='/api/posto/pacientes/101')resposta={...ficha,podeAtender:papel==='medico',podePrescrever:papel==='medico',podeExecutar:papel==='enfermagem',podeRegistrarEnfermagem:papel==='enfermagem'};
  else if(p==='/api/posto/pacientes/101/rascunhos/documento/501')resposta={...documento,tipo:'documento',tipoDocumento:'Receita',versao:'v1'};
  else if(p==='/api/posto/pacientes/101/mapas/301')resposta={observacoes:'Mapa corporal fictício.',pontos:[],formas:atendimento.silhueta.formas};
  else{erros.push('API não simulada: '+p);await route.fulfill({status:404,json:{erro:'API indisponível no treinamento'}});return;}
  await route.fulfill({json:resposta});
});
async function capturar(indice,rotulo){
  await page.locator('#conteudo').waitFor({state:'visible'});
  await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
  await page.screenshot({path:path.join(destino,`${indice}.png`),animations:'disabled'});
  console.log(`Captura ${indice}: ${rotulo}`);
}
async function capturarTela(chave){
  await page.waitForTimeout(250);
  await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo(0,0);});
  await page.screenshot({path:path.join(telas,`${chave}.png`),animations:'disabled'});
  console.log(`Tela real: ${chave}`);
}
try{
  await mkdir(destino,{recursive:true});await mkdir(telas,{recursive:true});
  await page.goto(`http://127.0.0.1:${server.address().port}/profissional/`);
  await page.getByLabel('Usuário',{exact:true}).fill('demo');
  await page.getByLabel('Senha',{exact:true}).fill('demo');
  await page.getByRole('button',{name:'Entrar no consultório'}).click();
  await page.getByRole('heading',{name:'Meu dia',exact:true}).waitFor();
  await page.locator('#nav-pacientes').click();
  await page.getByRole('heading',{name:'Pacientes',exact:true}).waitFor();
  await capturar(0,'busca de paciente');
  await page.locator('#busca-nome').fill('Marina');
  await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.getByRole('button',{name:'Abrir ficha'}).waitFor();
  await capturar(1,'resultado da busca');
  await page.getByRole('button',{name:'Abrir ficha'}).click();
  await page.getByRole('tab',{name:'Histórico clínico'}).click();
  await page.getByRole('heading',{name:'Histórico clínico'}).waitFor();
  await capturar(2,'histórico na ficha');
  await capturarTela('ficha-historico');
  ficha.evolucoes[0].temMapa=true;
  await page.locator('#nav-pacientes').click();
  await page.locator('#busca-nome').fill('Marina');
  await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.getByRole('button',{name:'Abrir ficha'}).click();
  await page.getByRole('tab',{name:'Histórico clínico'}).click();
  await page.getByRole('button',{name:'Ver mapa corporal'}).click();
  await page.getByRole('dialog').waitFor();
  await capturarTela('mapa-historico');
  await page.getByRole('button',{name:'Fechar mapa'}).click();
  await page.locator('#sair').click();
  await page.locator('#login').waitFor();
  await capturarTela('acesso-login');
  await page.getByLabel('Usuário',{exact:true}).fill('demo');
  await page.getByLabel('Senha',{exact:true}).fill('demo');
  await page.getByRole('button',{name:'Entrar no consultório'}).click();
  await page.getByRole('heading',{name:'Meu dia',exact:true}).waitFor();
  await capturarTela('meu-dia');
  await page.setViewportSize({width:390,height:780});
  await page.locator('#menu-areas').click();
  await capturarTela('menu-celular');
  await page.locator('#menu-areas').click();
  await page.setViewportSize({width:1180,height:780});
  await page.getByRole('button',{name:'Atender'}).click();
  await page.getByRole('heading',{name:paciente.nome,exact:true}).waitFor();
  await capturarTela('atendimento-evolucao');
  await page.getByRole('tab',{name:'Mapa corporal'}).click();
  await capturarTela('atendimento-mapa');
  await page.getByRole('tab',{name:'Prescrições e documentos'}).click();
  await capturarTela('atendimento-documentos');
  await page.locator('#nav-modelos').click();
  await page.getByRole('heading',{name:'Modelos'}).waitFor();
  await capturarTela('modelos-lista');
  await page.getByRole('button',{name:'Editar'}).first().click();
  await capturarTela('modelos-editor');
  await page.locator('#nav-pendencias').click();
  await page.getByRole('heading',{name:'Minhas pendências'}).waitFor();
  await capturarTela('pendencias');
  await page.locator('#nav-documentos').click();
  await page.getByRole('heading',{name:'Documentos para assinar'}).waitFor();
  await capturarTela('documentos-pendentes');
  await page.getByRole('button',{name:'Abrir este documento'}).click();
  await page.getByRole('tab',{name:'Documentos',exact:true}).waitFor();
  await capturarTela('ficha-documentos');
  await page.getByRole('button',{name:'Corrigir rascunho'}).click();
  await page.getByRole('dialog').waitFor();
  await capturarTela('rascunho-editor');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Cancelar rascunho'}).click();
  await capturarTela('rascunho-cancelar');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('tab',{name:'Dados e alertas'}).click();
  await capturarTela('ficha-alertas');
  await page.getByRole('button',{name:'Colher / revisar anamnese'}).click();
  await capturarTela('anamnese-formulario');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Registrar problema ou alergia'}).click();
  await capturarTela('problema-formulario');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Registrar medida'}).click();
  await capturarTela('medida-formulario');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('tab',{name:'Exames e avaliações'}).click();
  await capturarTela('ficha-exames');
  await page.getByRole('button',{name:'Registrar resultado de exame'}).click();
  await capturarTela('exame-formulario');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  ficha.anexos=[{id:601,data:hoje,titulo:'Laudo de demonstração',nomeArquivo:'laudo-demo.pdf',tipoConteudo:'application/pdf',disponivel:true}];
  await page.locator('#nav-pacientes').click();
  await page.locator('#busca-nome').fill('Marina');
  await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.getByRole('button',{name:'Abrir ficha'}).click();
  await page.getByRole('tab',{name:'Anexos'}).click();
  await capturarTela('ficha-anexos');
  await page.getByRole('button',{name:'Enviar anexo'}).click();
  await capturarTela('anexo-formulario');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Atender agora'}).click();
  await capturarTela('atender-avulso');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Emitir documento',exact:true}).click();
  await capturarTela('documento-editor');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  Object.assign(infusao,{situacao:'AguardaMedico',acaoPendente:'assinarMedico',origemEnfermagem:true,orientacaoExterna:'Orientação externa fictícia para treinamento.',execucaoCompleta:true,execucaoAssinadaEletronicamente:true,registroExecucaoArquivado:true,podeValidarMedico:true,podeDevolver:true,podeAssinarExecucao:false,pendentes:0,profissionalId:2,agendamentoId:201,assinaturas:[{papel:'Executante',nomeAssinante:'Enf. Exemplo',registroConselho:'COREN DEMO',assinadoEm:'2026-09-26T10:30:00',prescricaoArquivada:true,registroArquivado:true}]});
  infusao.itens[0].situacao='Realizado';infusao.itens[0].checagem={data:hoje,hora:'10:15:00',executanteNome:'Enf. Exemplo',executanteConselho:'COREN DEMO'};
  await page.locator('#nav-infusoes').click();
  await page.getByRole('heading',{name:'Fila de infusões'}).waitFor();
  await capturarTela('infusao-fila-medico');
  await page.getByRole('button',{name:'Avaliar e assinar',exact:true}).click();
  await capturarTela('infusao-detalhe-medico');
  await page.getByRole('button',{name:'Devolver à enfermagem'}).click();
  await page.locator('#motivo-devolucao-infusao').fill('Revise o horário de execução registrado e confirme a orientação recebida.');
  await capturarTela('devolucao-medico-motivo');
  await page.locator('#confirmar-devolucao-infusao').click();
  await page.getByRole('heading',{name:'Fila de infusões'}).waitFor();
  await page.locator('#sair').click();
  await page.locator('#login').waitFor();
  papel='enfermagem';
  await page.getByLabel('Usuário',{exact:true}).fill('enfermagem-demo');
  await page.getByLabel('Senha',{exact:true}).fill('demo');
  await page.getByRole('button',{name:'Entrar no consultório'}).click();
  await page.getByRole('heading',{name:'Sessões de hoje'}).waitFor();
  await capturarTela('agenda-enfermagem');
  await page.locator('#nav-infusoes').click();
  await page.getByRole('heading',{name:'Devolvidas à enfermagem'}).waitFor();
  await capturarTela('devolucao-fila-enfermagem');
  await page.getByRole('button',{name:'Revisar devolução'}).click();
  await capturarTela('devolucao-detalhe-enfermagem');
  await page.getByRole('button',{name:'Revisar devolução'}).click();
  await page.getByRole('heading',{name:'Revisar infusão devolvida'}).waitFor();
  await page.locator('#in-conferiu').check();
  await capturarTela('devolucao-formulario');
  await page.getByRole('button',{name:'Salvar registro e revisar assinatura'}).click();
  await page.getByText('DEMO/703').first().waitFor();
  await capturarTela('devolucao-nova-versao');
  Object.assign(infusao,{situacao:'Assinada',acaoPendente:'executar',origemEnfermagem:false,orientacaoExterna:null,execucaoCompleta:false,execucaoAssinadaEletronicamente:false,registroExecucaoArquivado:false,podeValidarMedico:false,podeDevolver:false,podeRetificar:false,podeAssinarExecucao:true,pendentes:1,assinaturas:[],motivoDevolucao:null,retificaPrescricaoId:null});
  infusao.itens[0].situacao='Pendente';delete infusao.itens[0].checagem;
  await page.locator('#nav-enfermagem').click();
  await page.getByRole('heading',{name:'Sessões de hoje'}).waitFor();
  await page.getByRole('button',{name:'Registrar chegada'}).click();
  await page.getByRole('heading',{name:paciente.nome,exact:true}).waitFor();
  await capturarTela('enfermagem-formulario');
  await page.locator('#en-texto').fill('Evolução de enfermagem fictícia para treinamento.');
  await page.locator('#en-pa').fill('120/80');
  await page.locator('#en-adicionar-intercorrencia').click();
  await page.locator('#en-intercorrencias textarea').fill('Intercorrência fictícia, sem valor clínico.');
  await capturarTela('enfermagem-complementos');
  await page.locator('#nav-infusoes').click();
  await page.getByRole('button',{name:'Sair sem salvar'}).click();
  await page.getByRole('heading',{name:'Fila de infusões'}).waitFor();
  await capturarTela('infusao-fila-enfermagem');
  await page.getByRole('button',{name:'Executar infusão'}).click();
  await capturarTela('infusao-detalhe-enfermagem');
  await page.getByRole('button',{name:'Registrar realização'}).click();
  await capturarTela('infusao-checagem');
  await page.locator('#checagem-situacao').selectOption('0');
  await page.locator('#checagem-hora').fill('10:15');
  await page.locator('#checagem-conferida').check();
  await capturarTela('infusao-checagem-preenchida');
  await page.locator('#gravar-checagem').click();
  await page.getByText('Execução registrada com sua identificação.').waitFor();
  await capturarTela('infusao-item-registrado');
  await page.getByRole('button',{name:'Encerrar execução'}).click();
  await page.locator('#confirmar').click();
  await page.getByText('Aguardando assinatura da enfermagem').first().waitFor();
  await capturarTela('infusao-encerrada');
  await page.locator('#nav-infusoes').click();
  await page.getByRole('button',{name:'Localizar paciente · orientação externa'}).click();
  await capturarTela('infusao-buscar-externa');
  await page.locator('#busca-nome').fill('Marina');
  await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.getByRole('button',{name:'Registrar infusão',exact:true}).click();
  await capturarTela('infusao-externa-formulario');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  Object.assign(infusao,{situacao:'AguardaEnfermagem',acaoPendente:'assinarEnfermagem',origemEnfermagem:true,orientacaoExterna:'Orientação externa fictícia para treinamento.',execucaoCompleta:true,podeCorrigirHorarios:true,podeCancelar:true,pendentes:0});
  infusao.itens[0].situacao='Realizado';infusao.itens[0].checagem={data:hoje,hora:'10:15:00',executanteNome:'Enf. Exemplo',executanteConselho:'COREN DEMO'};
  await page.locator('#nav-infusoes').click();
  await page.getByRole('button',{name:'Assinar execução',exact:true}).click();
  await capturarTela('infusao-externa-detalhe');
  await page.getByRole('button',{name:'Corrigir horários'}).click();
  await capturarTela('infusao-corrigir-horarios');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Cancelar registro'}).click();
  await capturarTela('infusao-cancelar');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  ficha.enfermagem=[{id:802,data:hoje,hora:'10:15:00',agendamentoId:null,autorNome:'Enf. Exemplo',autorConselho:'COREN DEMO',texto:'Evolução fictícia registrada na chegada.',podeVincular:true,diagnosticos:[],cuidados:[]}];
  await page.locator('#nav-pacientes').click();
  await page.locator('#busca-nome').fill('Marina');
  await page.getByRole('button',{name:'Buscar paciente'}).click();
  await page.getByRole('button',{name:'Abrir ficha'}).click();
  await page.getByRole('tab',{name:'Enfermagem'}).click();
  await capturarTela('ficha-enfermagem');
  await page.getByRole('button',{name:'Retificar evolução'}).click();
  await capturarTela('enfermagem-retificar');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.getByRole('button',{name:'Vincular à sessão'}).click();
  await capturarTela('enfermagem-vincular');
  await page.getByRole('button',{name:'Voltar',exact:true}).last().click();
  await page.locator('#sair').click();
  papel='medico';
  await page.getByLabel('Usuário',{exact:true}).fill('medico-demo');
  await page.getByLabel('Senha',{exact:true}).fill('demo');
  await page.getByRole('button',{name:'Entrar no consultório'}).click();
  await page.getByRole('button',{name:'Atender'}).click();
  await page.locator('[data-campo="textoEvolucao"]').fill('Evolução médica fictícia para treinamento. Sem valor assistencial.');
  await page.locator('[data-campo="evaAntes"]').fill('4');
  await page.locator('[data-campo="evaDepois"]').fill('2');
  await capturarTela('evolucao-preenchida');
  await page.getByRole('button',{name:'Salvar sessão'}).click();
  await page.getByRole('button',{name:'Registrar materiais'}).waitFor();
  await capturarTela('atendimento-concluido');
  await page.getByRole('button',{name:'Registrar materiais'}).click();
  await capturarTela('materiais-formulario');
  await page.locator('[data-quantidade]').fill('2');
  await page.locator('[data-lote]').fill('LOTE-DEMO');
  await capturarTela('materiais-preenchidos');
  await page.locator('#confirmar-materiais').click();
  await page.getByText('Baixa registrada.',{exact:true}).waitFor();
  await capturarTela('materiais-registrados');
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByRole('heading',{name:'Termos de hoje'}).waitFor();
  await capturarTela('termos-painel');
  await page.getByRole('button',{name:/Marina Exemplo/}).click();
  await page.getByRole('heading',{name:paciente.nome}).waitFor();
  await capturarTela('termos-paciente');
  await page.locator('#preparar input[name="nascimento"]').fill(paciente.dataNascimento);
  await page.locator('#preparar input[name="identidade"]').fill('Documento fictício conferido');
  await page.locator('#preparar input[name="modelos"]').check();
  await page.locator('#entregar').click();
  await page.getByRole('heading',{name:'Termo de demonstração'}).waitFor();
  await capturarTela('termos-leitura');
  await page.locator('input[name="resposta-1"][value="Sim"]').check();
  const area=page.locator('#canvas');await area.scrollIntoViewIfNeeded();
  const caixa=await area.boundingBox();
  await page.mouse.move(caixa.x+40,caixa.y+50);await page.mouse.down();
  await page.mouse.move(caixa.x+140,caixa.y+80,{steps:5});
  await page.mouse.move(caixa.x+230,caixa.y+45,{steps:5});
  await page.mouse.up();
  await page.locator('input[name="confirmo"]').check();
  await page.locator('#enviar').click();
  await page.getByRole('heading',{name:'Assinado e arquivado'}).waitFor();
  await capturarTela('termos-assinado');
  if(erros.length)throw Error(erros.join('\n'));
  const tela=chave=>`telas/${chave}.png`;
  const roteiros={
    'acesso-navegacao':['acesso-login','menu-celular','meu-dia'],
    'agenda-atendimento':['meu-dia','atendimento-evolucao','atendimento-concluido'],
    'pacientes-ficha':['pacientes-ficha/0.png','pacientes-ficha/1.png','pacientes-ficha/2.png'],
    'evolucao-medica':['atendimento-evolucao','evolucao-preenchida','atendimento-concluido'],
    'historico-mapa':['ficha-historico','mapa-historico','atendimento-mapa'],
    'documentos-prescricao':['atendimento-documentos','documento-editor','ficha-documentos'],
    'modelos':['modelos-lista','modelos-editor','evolucao-preenchida'],
    'assinatura-safeid':['documentos-pendentes','ficha-documentos','ficha-documentos'],
    'infusao-medico':['infusao-fila-medico','infusao-detalhe-medico','infusao-detalhe-medico'],
    'infusao-enfermagem':['infusao-detalhe-enfermagem','infusao-checagem-preenchida','infusao-encerrada'],
    'agenda-enfermagem':['agenda-enfermagem','enfermagem-formulario','enfermagem-complementos'],
    'evolucao-enfermagem':['enfermagem-formulario','enfermagem-complementos','ficha-enfermagem'],
    'pendencias':['pendencias','documentos-pendentes','ficha-documentos'],
    'anexos-avulso':['ficha-anexos','anexo-formulario','atender-avulso'],
    'termos-paciente':['termos-painel','termos-paciente','termos-assinado'],
    'anamnese-alertas':['ficha-alertas','anamnese-formulario','problema-formulario'],
    'medidas-exames':['medida-formulario','ficha-alertas','exame-formulario'],
    'rascunhos-documentos':['ficha-documentos','rascunho-editor','rascunho-cancelar'],
    'corrigir-infusao':['infusao-externa-detalhe','infusao-corrigir-horarios','infusao-cancelar'],
    'materiais-atendimento':['atendimento-concluido','materiais-preenchidos','materiais-registrados'],
    'infusao-orientacao-externa':['infusao-buscar-externa','infusao-externa-formulario','infusao-externa-detalhe'],
    'retificar-enfermagem':['ficha-enfermagem','enfermagem-retificar','enfermagem-vincular'],
    'devolucao-infusao':['devolucao-medico-motivo','devolucao-fila-enfermagem','devolucao-nova-versao']
  };
  const aulas=JSON.parse(await readFile(path.join(raiz,'portal','profissional','treinamento','catalogo.json'),'utf8'));
  if(aulas.length!==23||aulas.some(a=>!roteiros[a.id]||roteiros[a.id].length!==a.passos.length))throw Error('Roteiros incompletos em relação ao catálogo.');
  const mapeadas=Object.fromEntries(Object.entries(roteiros).map(([id,imagens])=>[id,imagens.map(imagem=>imagem.endsWith('.png')?imagem:tela(imagem))]));
  for(const imagem of new Set(Object.values(mapeadas).flat()))await stat(path.join(projeto,'public','capturas',imagem));
  await writeFile(path.join(projeto,'public','capturas','manifesto.json'),JSON.stringify({origem:'Capturas do portal real servido localmente com API e dados fictícios; nenhuma requisição de produção',capturadoEm:hoje,pendente:['assinatura-safeid'],aulas:mapeadas},null,2)+'\n');
}finally{await context.close();await browser.close();server.close();}
