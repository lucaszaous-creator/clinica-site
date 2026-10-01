import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/profissional/clinico.css"><title>Prévia de infusão</title><body><main style="max-width:1040px;margin:32px auto;padding:24px"><p class="suave">CLÍNICA SEMDOR · DEMONSTRAÇÃO COM DADOS FICTÍCIOS</p><h1>Infusão · execução de enfermagem</h1><section class="painel"><h2>Paciente de demonstração</h2><p>Prescrição assinada · confira paciente e alergias antes de registrar.</p></section><section class="diluicao-total"><h2>Diluição para toda a infusão</h2><p><strong>Diluente:</strong> SF 0,9% &nbsp; <strong>Volume total:</strong> 250 mL</p><p>Observações: informação de exemplo para demonstrar a tela.</p></section><div id="conteudo"></div><p id="mensagem" role="status"></p><dialog id="dialogo"></dialog></main><script type="module">
import {criarExecucaoDireta} from '/profissional/execucao-direta.js';
window.envios=[];window.erros=[];window.p={id:7,versao:'v1',itens:[{id:1,descricao:'Dipirona'},{id:2,descricao:'Dorflex'},{id:3,descricao:'Medicamento de exemplo'}]};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const executar=async f=>{try{await f();}catch(e){window.erros.push(e.message);document.querySelector('#mensagem').textContent=e.message;}};
const ui=criarExecucaoDireta({api:async(u,b)=>{window.envios.push(b);},recibo:(k,b)=>b,limparRecibo:()=>{},executar,esc,recarregar:async()=>{},toast:s=>document.querySelector('#mensagem').textContent=s,dialogo:(t,b,a)=>{const d=document.querySelector('#dialogo');d.innerHTML='<h2>'+t+'</h2>'+b+'<footer>'+a+'</footer>';d.querySelector('[data-fechar]').onclick=()=>d.close();d.showModal();}});
document.querySelector('#conteudo').innerHTML=ui.cabecalho(p)+p.itens.map(i=>'<section class="painel"><h3>'+i.descricao+'</h3>'+ui.item(i)+'</section>').join('');ui.vincular(p);
</script></body></html>`;
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}const f=req.url.split('?')[0];if(!/^\/profissional\/[a-zA-Z0-9/._-]+$/.test(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':'text/css');res.end(await readFile(path.join('portal',f)));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1120,height:1100}});await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('[data-hora-item="1"]').waitFor();
 assert.equal(await page.locator('[data-direta]:checked').count(),0);
 for(const opcao of ['1','2']){
  await page.locator('[data-direta="2"][value="'+opcao+'"]').click();
  assert.equal(await page.locator('#direta-justificativa').isVisible(),true,'ambas as negativas abrem justificativa mesmo antes de preencher horário');
  assert.equal(await page.locator('#direta-justificativa').getAttribute('required'),'');
  assert.equal(await page.evaluate(()=>envios.length),0);
  await page.locator('[data-fechar]').click();
 }

 await page.locator('[data-direta="1"][value="0"]').click();await page.waitForFunction(()=>window.erros.length===1);assert.equal(await page.evaluate(()=>envios.length),0);
 await page.locator('[data-hora-item="1"]').fill('10:15');assert.equal(await page.locator('[data-hora-item="2"]').inputValue(),'10:15');assert.equal(await page.locator('[data-hora-item="3"]').inputValue(),'10:15');
 assert.equal(await page.locator('[data-hora-item="2"]').getAttribute('readonly'),null);await page.locator('[data-hora-item="1"]').fill('10:16');assert.equal(await page.locator('[data-hora-item="2"]').inputValue(),'10:16');assert.equal(await page.locator('[data-hora-item="3"]').inputValue(),'10:16');
 await page.locator('#direta-conferida').check();await page.locator('#mensagem').evaluate(e=>e.textContent='');await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/proposta-execucao.png',fullPage:true});
 await page.locator('[data-direta="2"][value="2"]').click();await page.locator('#direta-justificativa').fill('Não foi possível obter acesso para este item.');await page.screenshot({path:'artifacts/proposta-justificativa.png',fullPage:true});
 assert.equal(await page.evaluate(()=>envios.length),0);await page.locator('[data-fechar]').click();assert.equal(await page.evaluate(()=>envios.length),0);
 await page.locator('[data-direta="2"][value="2"]').click();await page.locator('#direta-salvar').click();await page.waitForFunction(()=>window.erros.length===2);assert.equal(await page.evaluate(()=>envios.length),0);
 await page.locator('#direta-justificativa').fill('Acesso indisponível');await page.locator('#direta-salvar').click();await page.waitForFunction(()=>envios.length===1);assert.deepEqual(await page.evaluate(()=>({s:envios[0].situacao,h:envios[0].hora,j:envios[0].justificativa})),{s:2,h:'10:16:00',j:'Acesso indisponível'});
 await page.locator('[data-hora-item="1"]').fill('10:23');
 await page.locator('[data-direta="1"][value="0"]').click();await page.waitForFunction(()=>envios.length===2);
 assert.equal(await page.evaluate(()=>envios[1].hora),'10:23:00');assert.equal(await page.evaluate(()=>envios[1].situacao),0);
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'artifacts/proposta-execucao-celular.png',fullPage:true});
 console.log('Execução direta: horários, confirmação, justificativa, cancelamento, envio e responsividade aprovados.');
}finally{await browser.close();server.close();}
