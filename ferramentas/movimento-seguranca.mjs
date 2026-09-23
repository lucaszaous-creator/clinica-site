// Ferramenta de desenvolvimento; nunca copiada para o site público.
import { chromium } from 'playwright';
import { isolarAnalytics, TAG_URL } from './analytics-teste.mjs';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE=process.env.BASE ?? 'http://127.0.0.1:8099';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
const resultado={movimento:{},seguranca:{},falhas:[]};
function conferir(condicao,mensagem){if(!condicao) resultado.falhas.push(mensagem);}
await mkdir('artifacts',{recursive:true});

try {
 const normal=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'no-preference'});
 await isolarAnalytics(normal);
 const pagina=await normal.newPage();
 await pagina.goto(BASE+'/',{waitUntil:'domcontentloaded'});
 resultado.movimento.entrada=await pagina.locator('.abertura h1').evaluate(elemento=>{
  const estilo=getComputedStyle(elemento);
  return {animacao:estilo.animationName,opacidade:estilo.opacity,visibilidade:estilo.visibility};
 });
 conferir(resultado.movimento.entrada.animacao!=='none','Entrada sem movimento na preferência normal');
 conferir(resultado.movimento.entrada.opacidade==='1' && resultado.movimento.entrada.visibilidade==='visible','A entrada oculta o conteúdo');
 conferir(await pagina.getByRole('heading',{level:1}).isVisible(),'H1 invisível');
 const botao=pagina.locator('.agendar-topo');
 await botao.hover();
 await pagina.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('.agendar-topo')).transform).m42<0);
 resultado.movimento.botaoRespondeAoMouse=true;
 await pagina.screenshot({path:'artifacts/movimento-desktop.png'});
 const pergunta=pagina.locator('.perguntas details').first();
 await pergunta.locator('summary').click();
 conferir(await pergunta.getAttribute('open')!==null,'FAQ não abre');
 conferir(await pergunta.locator('.resposta').isVisible(),'Resposta da FAQ invisível');
 resultado.movimento.faqAbre=true;
 // O navegador pode pausar as animações; o texto precisa continuar disponível.
 await pagina.goto(BASE+'/dr-gustavo-lacerda/');
 await pagina.locator('.abertura .retrato').evaluate(elemento=>{
  for(const animacao of elemento.getAnimations()) {animacao.pause();animacao.currentTime=0;}
 });
 conferir(await pagina.locator('.retrato img').isVisible(),'Retrato oculto no primeiro quadro');
 await pagina.screenshot({path:'artifacts/movimento-medico.png'});

 const reduzido=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
 await isolarAnalytics(reduzido);
 const semMovimento=await reduzido.newPage();
 await semMovimento.goto(BASE+'/');
 await semMovimento.locator('.perguntas summary').first().click();
 resultado.movimento.reduzido=await semMovimento.evaluate(()=>({
  rolagem:getComputedStyle(document.documentElement).scrollBehavior,
  elementosAnimados:[...document.querySelectorAll('body *')].filter(e=>{
   const s=getComputedStyle(e);
   return s.animationName!=='none' || s.transitionDuration.split(',').some(d=>parseFloat(d)>0);
  }).length,
  transicaoMarcador:getComputedStyle(document.querySelector('.perguntas summary'),'::after').transitionDuration,
 }));
 conferir(resultado.movimento.reduzido.rolagem==='auto' && resultado.movimento.reduzido.elementosAnimados===0 && parseFloat(resultado.movimento.reduzido.transicaoMarcador)===0,'Preferência de movimento reduzido não respeitada');
 await semMovimento.emulateMedia({media:'print',reducedMotion:'no-preference'});
 conferir(await semMovimento.locator('.abertura h1').evaluate(e=>getComputedStyle(e).animationName==='none'),'Animação na impressão');
 await reduzido.close();
 await normal.close();

 // Tentativas controladas, sem enviar payloads ou requisições a terceiros.
 // A automação usa DevTools para montar os elementos; quem bloqueia sua
 // execução como conteúdo da página é a CSP recebida pelo navegador.
 const isolado=await browser.newContext();
 await isolarAnalytics(isolado);
 const teste=await isolado.newPage();
 let scriptFoiSolicitado=false;
 await teste.route(BASE+'/__teste-script__.js',route=>{
  scriptFoiSolicitado=true;
  return route.fulfill({contentType:'application/javascript',body:'window.__execucoesTeste += 1;'});
 });
 const resposta=await teste.goto(BASE+'/');
 resultado.seguranca.csp=resposta.headers()['content-security-policy'];
 const diretivas=new Map(resultado.seguranca.csp.split(';').map(d=>{const [nome,...valores]=d.trim().split(/\s+/);return [nome,valores.join(' ')];}));
 conferir(diretivas.get('script-src-attr')==="'none'",'Handlers inline permitidos');
 const scripts=await teste.locator('script:not([type="application/ld+json"])').evaluateAll(nos=>nos.map(n=>({src:n.src,texto:n.textContent})));
 conferir(scripts.length===2 && scripts[0].src===TAG_URL,'Tags Analytics divergentes ou duplicadas');
 const hash=createHash('sha256').update(scripts[1].texto).digest('base64');
 for(const nome of ['script-src','script-src-elem']) conferir(diretivas.get(nome)===`'sha256-${hash}' https://www.googletagmanager.com/gtag/js https://www.googleadservices.com https://www.google.com`,`${nome} divergente`);
 await teste.waitForFunction(()=>window.__tagAnalyticsCarregada===true);
 const fila=await teste.evaluate(()=>window.dataLayer.map(item=>Array.from(item)));
 conferir(fila.length===4 && fila[0][0]==='set' && fila[0][1]==='allow_ad_personalization_signals' && fila[0][2]===false && fila[1][0]==='js' && fila[2][0]==='config' && fila[2][1]==='G-J1MTJLNVRS' && fila[3][0]==='config' && fila[3][1]==='AW-18453315168' && fila[3][2].send_page_view===false,'Inicialização Analytics/Ads bloqueada ou ID divergente');
 const coleta=await teste.evaluate(async()=> (await fetch('https://www.google-analytics.com/g/collect?tid=G-J1MTJLNVRS')).status);
 conferir(coleta===204,'CSP bloqueou a coleta Analytics simulada');
 const coletaAds=await teste.evaluate(async()=> (await fetch('https://www.googleadservices.com/pagead/conversion/18453315168/')).status);
 conferir(coletaAds===204,'CSP bloqueou a coleta Ads simulada');
 resultado.seguranca.analytics={id:fila[2][1],carregador:true,coletaSimulada:coleta};
 const contatos=await teste.evaluate(()=>{
  const whatsapp=document.createElement('a');whatsapp.href='https://wa.me/5522999999999';document.body.append(whatsapp);
  const cliqueWhatsapp=new MouseEvent('click',{bubbles:true,cancelable:true,button:0});
  whatsapp.dispatchEvent(cliqueWhatsapp);
  const telefone=document.createElement('a');telefone.href='tel:+5522999999999';document.body.append(telefone);
  const cliqueTelefone=new MouseEvent('click',{bubbles:true,cancelable:true,button:0});
  telefone.dispatchEvent(cliqueTelefone);
  const eventos=window.dataLayer.slice(4).map(item=>Array.from(item));
  whatsapp.remove();telefone.remove();
  return {eventos,whatsappCancelado:cliqueWhatsapp.defaultPrevented,telefoneCancelado:cliqueTelefone.defaultPrevented};
 });
 conferir(contatos.eventos.length===2 && contatos.eventos[0][0]==='event' && contatos.eventos[0][1]==='conversion' && contatos.eventos[0][2].send_to==='AW-18453315168/I92jCKvcwIIdEOD8nN9E' && contatos.eventos[1][2].send_to==='AW-18453315168/DjQDCMjkwIIdEOD8nN9E' && contatos.whatsappCancelado && !contatos.telefoneCancelado,'Eventos de contato ou navegação divergentes');
 resultado.seguranca.jsonld=await teste.locator('script[type="application/ld+json"]').evaluateAll(nos=>nos.map(n=>JSON.parse(n.textContent)['@type']));
 conferir(resultado.seguranca.jsonld.length>0,'Dados estruturados de SEO ausentes');
 await teste.evaluate(()=>{
  window.__execucoesTeste=0;window.__bloqueiosTeste=[];
  document.addEventListener('securitypolicyviolation',e=>window.__bloqueiosTeste.push(e.effectiveDirective));
  const inline=document.createElement('script');inline.textContent='window.__execucoesTeste += 1';document.body.append(inline);
  const remoto=document.createElement('script');remoto.src='/__teste-script__.js';document.body.append(remoto);
  const evento=document.createElement('button');evento.textContent='Teste';evento.setAttribute('onclick','window.__execucoesTeste += 1');document.body.append(evento);evento.click();
  const link=document.createElement('a');link.href='javascript:window.__execucoesTeste += 1';link.textContent='Teste';document.body.append(link);link.click();
 });
 await teste.waitForFunction(()=>window.__bloqueiosTeste.length>=4,{},{timeout:5000});
 resultado.seguranca.execucoes=await teste.evaluate(()=>window.__execucoesTeste);
 resultado.seguranca.bloqueios=await teste.evaluate(()=>window.__bloqueiosTeste);
 resultado.seguranca.scriptFoiSolicitado=scriptFoiSolicitado;
 conferir(resultado.seguranca.execucoes===0,'Uma tentativa de script foi executada');
 conferir(!scriptFoiSolicitado,'Script carregado apesar da CSP');
 await isolado.close();
} catch(erro) {
 resultado.falhas.push(erro.message);
} finally {
 await browser.close();
 await writeFile('artifacts/auditoria-movimento-seguranca.json',JSON.stringify(resultado,null,2));
 console.log(JSON.stringify(resultado,null,2));
}
process.exit(resultado.falhas.length?1:0);
