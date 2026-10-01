// API e certificados simulados; nenhuma conexão com o SafeID real.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost'),f=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
  if(!/^\/(profissional\/|marca\/)[a-zA-Z0-9/._-]+$/.test(f)){res.writeHead(404).end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(f)]||'application/octet-stream');res.end(await readFile(path.join('portal',f)));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1000,height:1000}});
page.setDefaultTimeout(15000);
const erros=[],posts=[];let situacao='concluido',automatico=true;
let pendencia={documento:'PRE FICTICIO/7',situacao:null,podeRetomar:false};
const medica={papel:'Prescritor',nomeAssinante:'Médica fictícia',prescricaoArquivada:true,assinadoEm:'2026-09-30T10:00:00'};
const enfermeira={papel:'Executante',nomeAssinante:'Enfermeira fictícia',prescricaoArquivada:true,assinadoEm:'2026-09-30T10:37:00'};
const infusao=()=>({id:7,numero:'FICTICIO/7',data:'2026-09-30',pacienteId:1,paciente:'Paciente fictício',situacao:'Encerrada',versao:'v1',execucaoCompleta:true,exigeAssinaturaEletronicaDaExecucao:true,podeExecutar:true,podeAssinarExecucao:situacao!=='concluido',documentoInfusaoArquivado:situacao==='concluido',documentoUnificado:situacao==='concluido',execucaoAssinadaEletronicamente:situacao==='concluido',alergias:[],assinaturas:situacao==='concluido'?[medica,enfermeira]:[medica],itens:[{id:10,descricao:'Item fictício',via:'Endovenosa',situacao:'Realizado',checagens:[]}]});
page.on('pageerror',e=>erros.push(e.message));
await page.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname,body=req.method()==='POST'?req.postDataJSON():null;let json={};
  if(body)posts.push({p,body});
  if(p==='/api/sessao')json={csrf:'ficticio',modo:'equipe',contexto:'teste',demo:true,atendimento:true,coleta:false};
  else if(p==='/api/clinico/acesso')json={nome:'Enfermeira fictícia',atender:false,prescrever:false,enfermagem:true};
  else if(p==='/api/clinico/atividade')json={};
  else if(p==='/api/clinico/safeid')json={habilitado:true,conclusaoAutomatica:automatico};
  else if(p==='/api/clinico/safeid/teste')json={id:'teste',agendamento:0,documento:7,tipo:'execucao',situacao,conclusaoAutomatica:automatico};
  else if(p.endsWith('/safeid/pendencia'))json=pendencia;
  else if(p==='/api/posto/infusoes/7')json=infusao();
  else if(p==='/api/posto/pendencias')json={sessoes:[],documentos:[],recepcao:[]};
  else if(p==='/api/posto/infusoes')json={itens:[],total:0,mais:false};
  else if(p.endsWith('/safeid')&&body){await route.fulfill({status:400,json:{erro:'Autorização fictícia capturada; provedor não acionado.'}});return;}
  else throw Error('Rota inesperada: '+p);
  await route.fulfill({json});
});
const abrir=()=>page.goto(`http://127.0.0.1:${server.address().port}/profissional/?assinatura=teste`);
try{
  await abrir();await page.getByRole('heading',{name:'Infusão concluída',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Assinar e arquivar',exact:true}).count(),0);
  assert.equal(posts.filter(x=>x.p.endsWith('/concluir')).length,0);
  assert.equal(new URL(page.url()).search,'');
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/safeid-automatico-concluido.png',fullPage:true});
  for(const estado of ['falha','expirado','verificar','assinando']){
    situacao=estado;await abrir();
    await page.getByText(estado==='assinando'?'Assinatura em processamento no servidor. Aguarde e consulte o resultado; não é necessário assinar novamente.':estado==='verificar'?'O resultado da assinatura precisa ser conferido. Consulte o PDF e avise o suporte antes de uma nova tentativa.':'A assinatura não foi concluída. A execução salva foi preservada; confira o documento antes de tentar novamente.',{exact:true}).first().waitFor();
    assert.equal(await page.getByRole('button',{name:'Assinar e arquivar',exact:true}).count(),0);
    assert.equal(await page.getByRole('heading',{name:'Infusão concluída',exact:true}).count(),0);
  }
  situacao='concluido';await page.getByRole('button',{name:'Consultar andamento',exact:true}).click();
  await page.getByRole('heading',{name:'Infusão concluída',exact:true}).waitFor();
  situacao='falha';await abrir();
  await page.locator('[data-acao="assinar"][data-tipo="execucao"]').click();
  await page.getByText('Ao autorizar no SafeID, você confirma a assinatura e o salvamento automático desta infusão. Não será necessário outro clique ao retornar.',{exact:true}).waitFor();
  await page.locator('#autorizar-safeid').click();
  await page.getByText('Confirme a revisão antes de continuar.',{exact:true}).waitFor();
  assert.equal(posts.filter(x=>x.p.endsWith('/safeid')).length,0);
  await page.locator('#confirmar-prescricao').check();await page.locator('#autorizar-safeid').click();
  await page.getByText('Autorização fictícia capturada; provedor não acionado.',{exact:true}).waitFor();
  assert.deepEqual(posts.find(x=>x.p.endsWith('/safeid')).body,{confirmouAlergia:true,concluirAutomaticamente:true});
  await page.getByRole('button',{name:'Voltar',exact:true}).click();
  pendencia={documento:'PRE FICTICIO/7',situacao:'aguardando',podeRetomar:true,expiraEm:Date.now()+300000,operacao:'teste'};
  await page.locator('[data-acao="assinar"][data-tipo="execucao"]').click();
  await page.getByRole('button',{name:'Retomar no SafeID',exact:true}).waitFor();
  await page.getByText('PRE FICTICIO/7',{exact:true}).waitFor();
  await page.getByText('Outras infusões podem ser assinadas normalmente.',{exact:true}).waitFor();
  await page.screenshot({path:'artifacts/safeid-pendencia-identificada.png',fullPage:true});
  pendencia.podeRetomar=false;await page.getByRole('button',{name:'Atualizar situação',exact:true}).click();
  await page.getByText(/A tentativa foi iniciada em outro acesso/).waitFor();
  assert.equal(await page.locator('#autorizar-safeid').isEnabled(),false);
  pendencia.situacao=null;await page.getByRole('button',{name:'Atualizar situação',exact:true}).click();
  await page.locator('#autorizar-safeid:enabled').waitFor();
  assert.equal(await page.locator('#autorizar-safeid').isEnabled(),true);
  automatico=false;situacao='autorizado';await abrir();
  await page.getByRole('button',{name:'Assinar e arquivar',exact:true}).waitFor();
  assert.equal(posts.filter(x=>x.p.endsWith('/concluir')).length,0,'recarregar não repete assinatura');
  assert.deepEqual(erros,[]);console.log('SafeID automático: consentimento inicial, retorno sem botão extra, resultados, consulta e compatibilidade aprovados.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
