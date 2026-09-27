// Somente dados fictícios e API simulada; não chama o provedor nem assina documentos.
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const registro=JSON.parse(await readFile('ferramentas/fixtures/atendimento-clinico.json','utf8'));
registro.documentos=[{id:77,numero:'TESTE/77',data:'2026-09-23',tipo:'Receita',proprio:true,agendamentoId:registro.agendamento.id,corpo:'Prescrição fictícia',assinadoEm:null}];
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),file=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
  if(!/^\/(profissional\/|marca\/)[a-zA-Z0-9/._-]+$/.test(file)){res.writeHead(404).end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(await readFile(path.join('portal',file)));}
  catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:820,height:1180}}),page=await context.newPage();
await page.clock.install();
const erros=[],envios=[];let endereco='',perderResposta=true,autorizacoes=0;
page.on('pageerror',e=>erros.push(e.message));
await page.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname,body=req.method()==='POST'?req.postDataJSON():null;
  let json={};
  if(p==='/api/sessao')json={csrf:'ficticio',modo:'equipe',contexto:'teste',demo:true,atendimento:true,coleta:false};
  else if(p==='/api/clinico/acesso')json={nome:'Profissional fictício',atender:true,prescrever:true};
  else if(p==='/api/clinico/atividade')json={};
  else if(p==='/api/clinico/safeid')json={habilitado:true};
  else if(p==='/api/posto/pendencias')json={sessoes:[],documentos:[],recepcao:[]};
  else if(p==='/api/posto/infusoes')json={pagina:0,mais:false,total:0,itens:[]};
  else if(p==='/api/clinico/dia')json={data:'2026-09-23',profissional:registro.profissional,horarios:[{id:registro.agendamento.id,nome:registro.paciente.nome,dataHora:registro.agendamento.dataHora,nascimento:registro.paciente.nascimento,modalidade:'AcupunturaSimples',finalizado:false}]};
  else if(p.endsWith('/safeid/endereco')){
    if(body){envios.push(body);endereco=body.endereco;if(perderResposta){perderResposta=false;await route.abort();return;}await route.fulfill({status:204});return;}
    json={precisaEndereco:!endereco};
  }
  else if(p.endsWith('/safeid')&&body){autorizacoes++;await route.fulfill({status:400,json:{erro:'Teste: pedido de autorização recebido, sem chamar o provedor.'}});return;}
  else if(p.endsWith('/pdf')){await route.fulfill({contentType:'application/pdf',body:await readFile('ferramentas/fixtures/infusao-ficticia.pdf')});return;}
  else if(p.includes('/atendimentos/'))json=registro;
  else throw new Error('Rota fictícia não prevista: '+p);
  await route.fulfill({json});
});
try{
  await page.goto(`http://127.0.0.1:${server.address().port}/profissional/`);
  await page.getByRole('button',{name:'Atender',exact:true}).click();
  await page.getByRole('tab',{name:'Prescrições e documentos'}).click();
  await page.locator('[data-acao="assinar"][data-id="77"]').click();
  const campo=page.getByLabel('Endereço residencial do paciente',{exact:true});
  await campo.waitFor();assert.equal(await page.locator('#autorizar-safeid').isDisabled(),true);
  for(const width of [320,440,820]){
    await page.setViewportSize({width,height:956});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.ok(await page.locator('#dialogo').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  const axe=await new AxeBuilder({page}).include('#dialogo').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  assert.deepEqual(axe.violations.map(v=>v.id),[]);
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/safeid-endereco.png',fullPage:true});
  await page.getByRole('button',{name:'Salvar endereço no cadastro'}).click();
  await page.getByText('Informe o endereço residencial completo do paciente.',{exact:true}).waitFor();assert.equal(envios.length,0);
  await campo.fill('Rua Fictícia, 10, Centro, Macaé/RJ');
  await page.locator('#confirmar-prescricao').check();
  await page.getByRole('button',{name:'Salvar endereço no cadastro'}).click();
  await page.getByText(/Não foi possível confirmar o envio/).waitFor();
  assert.equal(await campo.inputValue(),'Rua Fictícia, 10, Centro, Macaé/RJ');
  await page.getByRole('button',{name:'Salvar endereço no cadastro'}).click();
  await page.getByRole('button',{name:'Conferir PDF atualizado'}).waitFor();
  assert.deepEqual(envios[0],envios[1]);assert.equal(autorizacoes,0);
  assert.equal(await page.locator('#confirmar-prescricao').isChecked(),false);
  await page.getByRole('button',{name:'Autorizar no SafeID'}).click();
  await page.getByText('Confirme a revisão antes de continuar.',{exact:true}).waitFor();assert.equal(autorizacoes,0);
  await page.getByRole('button',{name:'Conferir PDF atualizado'}).click();
  await page.getByRole('button',{name:'Imprimir PDF'}).waitFor();
  await page.evaluate(()=>{window.print=()=>{window.impressao={paginas:document.querySelectorAll('#impressao-pdf canvas').length};};});
  await page.getByRole('button',{name:'Imprimir PDF'}).click();
  await page.locator('body.imprimindo-pdf').waitFor();
  assert.equal(await page.evaluate(()=>window.impressao?.paginas),1);
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('#impressao-pdf').isVisible(),true);
  assert.equal(await page.locator('#dialogo').isVisible(),false);
  assert.equal(await page.locator('.topbar').isVisible(),false);
  await page.emulateMedia({media:'screen'});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('#impressao-pdf').count(),0);
  await page.getByRole('button',{name:'Voltar à assinatura'}).click();
  await page.locator('#autorizar-safeid:not([disabled])').waitFor();
  assert.equal(await campo.count(),0);
  await page.locator('#confirmar-prescricao').check();await page.getByRole('button',{name:'Autorizar no SafeID'}).click();
  await page.getByText('Teste: pedido de autorização recebido, sem chamar o provedor.',{exact:true}).waitFor();
  assert.equal(autorizacoes,1);assert.deepEqual(erros,[]);
  // Exercita todas as páginas e cancelamento sem precisar de certificado ou dados reais.
  const multipagina=await page.evaluate(async()=>{
    const {imprimirPdf,limparImpressaoPdf}=await import('/profissional/impressao-pdf.js');
    const renderizadas=[];let vigente=true,impressoes=0;
    const doc={numPages:3,getPage:async n=>({getViewport:()=>({width:200,height:300}),render:()=>({promise:Promise.resolve().then(()=>renderizadas.push(n))})})};
    window.print=()=>{impressoes++;};
    await imprimirPdf(doc,{vigente:()=>vigente,validar:async()=>{},progresso:()=>{}});
    const paginas=document.querySelectorAll('#impressao-pdf canvas').length;limparImpressaoPdf();
    await imprimirPdf(doc,{vigente:()=>vigente,validar:async()=>{},progresso:()=>{vigente=false;}});
    return {renderizadas:renderizadas.slice(0,3),paginas,impressoes,restos:document.querySelectorAll('#impressao-pdf').length};
  });
  assert.deepEqual(multipagina,{renderizadas:[1,2,3],paginas:3,impressoes:1,restos:0});
  console.log('SafeID: endereço no fluxo, reenvio, revisão do PDF, nova confirmação, 320–820 px e acessibilidade passaram.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
