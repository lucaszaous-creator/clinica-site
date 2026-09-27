// Teste de interface com contrato simulado; o percurso real está em testar-portal.mjs.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const tipos={'/':'text/html','/portal.css':'text/css','/portal.js':'text/javascript','/marca/logo.png':'image/png','/marca/plex-sans-400.woff2':'font/woff2','/marca/plex-sans-600.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  if(!tipos[req.url]){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',tipos[req.url]);
  res.end(await readFile(path.join('portal',req.url==='/'?'index.html':req.url.slice(1))));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:820,height:1180},hasTouch:true});
let modo='entrada',enviada=false,arquivada=false,submissao,contexto='sessao-1',semRede=false,sessoes=0,entradas=0,bloquearEntrada=true,liberarEntrada;
const ataque='<img src=x onerror="window.__injecaoPortal=1">';
const paciente={id:1,nome:'Paciente de teste '+ataque,nascimento:'1980-01-15',modelos:[{id:1,nome:'TCLE '+ataque,diario:false,coberto:false}],documentos:[],termos:[{modeloId:1,nome:'TCLE '+ataque,diario:false,estado:'pendente'}]};
const documento={documentoId:1,nome:paciente.nome,nascimento:paciente.nascimento,numero:'TESTE/1',titulo:'TCLE '+ataque,corpo:'Texto fictício '+ataque,itens:[{ordem:1,descricao:'Você tem alguma alergia conhecida? '+ataque,codigo:'ALERGIAS_TABLET',detalhe:'Responda Sim ou Não.'}]};
const erros=[],rastros=[];page.on('pageerror',e=>erros.push(e.message));page.on('console',m=>{if(m.text().includes(ataque))rastros.push(m.text());});
await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url());let json={};
  if(url.pathname==='/api/sessao'){sessoes++;if(semRede){await route.abort();return;}json={csrf:'teste',modo,demo:true,contexto};}
  else if(url.pathname==='/api/entrar'){entradas++;if(bloquearEntrada)await new Promise(resolve=>liberarEntrada=resolve);modo='equipe';}
  else if(url.pathname==='/api/dia')json={data:'2026-09-15',pacientes:[{...paciente,pacienteId:1,horario:'2026-09-15T09:00:00'}]};
  else if(url.pathname==='/api/pacientes/1')json=paciente;
  else if(url.pathname==='/api/pacientes')json=[paciente];
  else if(url.pathname==='/api/preparar')modo='paciente';
  else if(url.pathname==='/api/coletas')json=[{id:'00000000-0000-0000-0000-000000000001',estado:arquivada?'arquivado':enviada?'recebido':'preparado',conteudoHash:'hash-teste',expiraEm:Date.now()+240000,documento:enviada?null:documento,titulo:documento.titulo,numero:documento.numero,recebidoEm:enviada?Date.now():null}];
  else if(url.pathname.endsWith('/assinar')){submissao=route.request().postDataJSON();enviada=true;}
  await route.fulfill({json});
});
async function largura(){for(const width of [320,820,1280]){await page.setViewportSize({width,height:1000});await page.evaluate(()=>document.documentElement.style.fontSize='200%');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Conteúdo cabe em '+width+'px com fonte 200%');await page.evaluate(()=>document.documentElement.style.fontSize='');}await page.setViewportSize({width:820,height:1180});}
// O navegador headless não alterna visibilidade ao abrir outra aba: disparar os
// eventos reais da página, mantendo a verificação de sessão pelo contrato HTTP.
async function alternar(){
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.ok(await page.locator('body').evaluate(b=>b.classList.contains('privado')));
  const antes=sessoes;
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForFunction(()=>!document.body.classList.contains('privado'));
  assert.ok(sessoes>antes,'Retorno verifica a sessão no servidor');
}
try {
  await page.goto(`http://127.0.0.1:${server.address().port}`);await page.locator('#login').waitFor();await largura();
  await page.getByLabel('Usuário',{exact:true}).fill('demo');await page.getByLabel('Senha',{exact:true}).fill('ficticia');await page.getByRole('button',{name:'Entrar com segurança'}).click();
  for(let i=0;i<30&&!liberarEntrada;i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(typeof liberarEntrada,'function','Primeiro envio iniciado');
  assert.equal(await page.locator('#login').getAttribute('aria-busy'),'true','Formulário bloqueado durante envio');
  await page.locator('#login').evaluate(form=>form.requestSubmit());
  assert.equal(entradas,1,'Outro submit do mesmo formulário não duplica o envio');
  liberarEntrada();bloquearEntrada=false;
  await page.locator('[data-paciente]').waitFor();await largura();
  assert.equal(await page.locator('img[src="x"]').count(),0,'Nome e termo devem ser texto, sem elemento injetado');
  await page.getByLabel('Buscar paciente').fill('Paciente');await page.getByRole('button',{name:'Buscar',exact:true}).click();await page.getByRole('heading',{name:'Resultado da busca'}).waitFor();
  await alternar();assert.equal(await page.getByLabel('Buscar paciente').inputValue(),'Paciente');assert.equal(await page.locator('#recorte').innerText(),'Resultado da busca');
  await page.locator('[data-paciente]').click();await page.locator('#preparar').waitFor();await largura();
  await page.getByLabel('Data de nascimento confirmada pelo paciente').fill('1980-01-15');await page.getByLabel('Documento conferido presencialmente').fill('Conferido');await page.locator('[name=modelos]').check();
  await alternar();assert.equal(await page.getByLabel('Documento conferido presencialmente').inputValue(),'Conferido');assert.equal(await page.locator('[name=modelos]').isChecked(),true);
  await page.getByRole('button',{name:'Entregar tablet ao paciente'}).click();
  await page.locator('#canvas').waitFor();await largura();
  assert.equal(await page.evaluate(()=>window.__injecaoPortal),undefined,'Texto do documento não executa script');
  assert.equal(await page.locator('img[src="x"]').count(),0,'Conteúdo clínico não vira HTML');
  assert.equal(await page.locator('#canvas').getAttribute('aria-disabled'),'true');
  await page.getByLabel('Não',{exact:true}).check();assert.equal(await page.locator('#canvas').getAttribute('aria-disabled'),'false');
  const canvas=page.locator('#canvas');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();
  await page.mouse.move(box.x+30,box.y+30);await page.mouse.down();await page.mouse.move(box.x+180,box.y+80,{steps:15});await page.mouse.up();
  const imagem=await canvas.evaluate(c=>c.toDataURL());await page.setViewportSize({width:1180,height:820});assert.equal(await canvas.evaluate(c=>c.toDataURL()),imagem);
  await page.locator('[name=confirmo]').check();assert.equal(await page.locator('#enviar').isDisabled(),false);
  const y=await page.evaluate(()=>scrollY);await alternar();
  assert.equal(await canvas.evaluate(c=>c.toDataURL()),imagem,'Troca de aba preserva rubrica');assert.equal(await page.locator('[name=confirmo]').isChecked(),true);assert.equal(await page.evaluate(()=>scrollY),y,'Preserva rolagem');
  semRede=true;
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
  await page.getByRole('button',{name:'Tentar novamente'}).waitFor();semRede=false;await page.getByRole('button',{name:'Tentar novamente'}).click();await page.waitForFunction(()=>!document.body.classList.contains('privado'));
  assert.equal(await canvas.evaluate(c=>c.toDataURL()),imagem,'Queda de conexão na volta preserva rubrica');
  await page.getByLabel('Sim',{exact:true}).check();assert.equal(await page.locator('#enviar').isDisabled(),true,'Mudar resposta apaga rubrica e aceite');
  await canvas.scrollIntoViewIfNeeded();const box2=await canvas.boundingBox();await page.mouse.move(box2.x+30,box2.y+30);await page.mouse.down();await page.mouse.move(box2.x+180,box2.y+80,{steps:15});await page.mouse.up();
  await page.locator('[name=confirmo]').check();await page.locator('#enviar').click();await page.getByRole('heading',{name:'Assinaturas recebidas'}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Assinado e arquivado',exact:true}).count(),0,'Recebimento não confirma arquivamento');
  arquivada=true;await alternar();await page.getByRole('heading',{name:'Assinado e arquivado',exact:true}).waitFor();await largura();
  assert.equal(submissao.respostas['1'],'Sim');assert.equal(submissao.confirmo,true);assert.ok(submissao.tracoPng.length>100);
  await page.getByRole('button',{name:'Retornar à equipe'}).click();await page.locator('#login').waitFor();
  paciente.termos=[{modeloId:1,nome:'TCLE',diario:false,estado:'arquivado',documentoId:1,assinadoEm:'2026-09-15T14:20:00',arquivado:true}];
  paciente.modelos[0].coberto=true;
  await page.getByLabel('Usuário',{exact:true}).fill('demo');await page.getByLabel('Senha',{exact:true}).fill('ficticia');await page.getByRole('button',{name:'Entrar com segurança'}).click();
  await page.locator('.paciente .selo.sucesso').waitFor();await page.locator('[data-paciente]').click();await page.getByRole('heading',{name:'Termos assinados',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Abrir via assinada'}).count(),1);await largura();
  contexto='outra-sessao';modo='entrada';await alternar();await page.locator('#login').waitFor();assert.equal(await page.locator('[name=nascimento]').count(),0,'Troca de acesso remove a ficha anterior');
  assert.deepEqual(erros,[]);assert.deepEqual(rastros,[]);assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  console.log('APROVADO: confirmação por termo, recebimento/arquivo, troca de aba preserva busca/campos/rubrica/rolagem, rede interrompida, troca de acesso, rotação e fonte 200%. Contrato simulado.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
