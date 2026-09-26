import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const raiz=path.resolve('portal');
const aulas=JSON.parse(await readFile(path.join(raiz,'profissional/treinamento/catalogo.json'),'utf8'));
assert.equal(aulas.length,23);
for(const aula of aulas){
  assert.equal(aula.passos.length,3,`Três passos em ${aula.id}`);
  assert.ok((await stat(path.join(raiz,'profissional/treinamento/videos',`${aula.id}.mp4`))).size>100_000,`Vídeo renderizado: ${aula.id}`);
  assert.ok((await stat(path.join(raiz,'profissional/treinamento/videos',`${aula.id}.png`))).size>10_000,`Capa renderizada: ${aula.id}`);
}
const tipos={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.mp4':'video/mp4','.png':'image/png','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const nome=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
  if(!/^\/(profissional\/|marca\/)[a-zA-Z0-9/._-]+$/.test(nome)){res.writeHead(404).end();return;}
  try{const arquivo=path.resolve(raiz,'.'+nome);if(!arquivo.startsWith(raiz+path.sep))throw new Error('Caminho fora do portal');const bytes=await readFile(arquivo);res.writeHead(200,{'Content-Type':tipos[path.extname(arquivo)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1280,height:900},hasTouch:true});
const page=await context.newPage();
const erros=[];page.on('pageerror',e=>erros.push(e.message));
try{
  await page.goto(`http://127.0.0.1:${server.address().port}/profissional/treinamento/`);
  await page.getByRole('heading',{name:'Acesso e menu no celular'}).waitFor();
  assert.equal(await page.locator('.aula-item').count(),23);
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
  assert.ok(await page.locator('video').evaluate(v=>v.duration>=25&&v.duration<=27));
  await page.getByLabel('Encontre uma aula').fill('infusões');
  assert.ok((await page.locator('.aula-item').count())>=2);
  assert.equal(await page.locator('.aula-item[aria-current="true"]').count(),1,'aula selecionada permanece nos resultados da busca');
  await page.getByLabel('Encontre uma aula').fill('');
  await page.getByRole('button',{name:'Enfermagem',exact:true}).click();
  assert.equal(await page.locator('.aula-item').count(),3);
  assert.equal(await page.locator('.aula-item[aria-current="true"]').count(),1,'o filtro seleciona uma aula da categoria visível');
  assert.equal(await page.locator('#aula-titulo').textContent(),(await page.locator('.aula-item[aria-current="true"] strong').textContent()));
  await page.getByLabel('Encontre uma aula').fill('termo impossível de encontrar');
  assert.equal(await page.locator('.aula-item').count(),0);
  assert.equal(await page.locator('#aula-titulo').textContent(),'Nenhuma aula encontrada');
  assert.equal(await page.locator('video').getAttribute('src'),null,'sem resultados, o vídeo anterior não continua selecionado');
  assert.equal(await page.locator('.video-moldura').isVisible(),false);
  await page.getByLabel('Encontre uma aula').fill('');
  assert.equal(await page.locator('.aula-item[aria-current="true"]').count(),1);
  await page.getByRole('button',{name:'Todas',exact:true}).click();
  await page.locator('.aula-item').filter({hasText:'Prescrições e documentos'}).click();
  assert.ok((await page.locator('video').getAttribute('src')).endsWith('/documentos-prescricao.mp4'));
  assert.ok((await page.locator('video').getAttribute('poster')).endsWith('/documentos-prescricao.png'));
  assert.ok(page.url().endsWith('?aula=documentos-prescricao'));
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
  await page.locator('video').evaluate(v=>v.play());
  await page.waitForFunction(()=>document.querySelector('video').currentTime>0.3);
  await page.locator('video').evaluate(v=>v.pause());
  for(const width of [320,390,820,1280]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Treinamento cabe em ${width}px com fonte 200%`);
    if(width<=760){
      const posicoes=await page.evaluate(()=>({busca:document.querySelector('#busca-aula').getBoundingClientRect().top,video:document.querySelector('.video-moldura').getBoundingClientRect().top}));
      assert.ok(posicoes.busca<posicoes.video&&posicoes.busca<900,`Busca das aulas aparece antes do vídeo em ${width}px`);
    }
    await page.evaluate(()=>document.documentElement.style.fontSize='');
  }
  await page.setViewportSize({width:320,height:900});
  await mkdir('artifacts',{recursive:true});
  await page.screenshot({path:'artifacts/treinamento-celular.png',fullPage:true});
  await page.setViewportSize({width:1280,height:900});
  await page.screenshot({path:'artifacts/treinamento-desktop.png',fullPage:true});
  const acessibilidade=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  assert.deepEqual(acessibilidade.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
  await page.route('**/videos/acesso-navegacao.mp4',rota=>rota.fulfill({status:404,body:''}));
  await page.goto(`http://127.0.0.1:${server.address().port}/profissional/treinamento/?aula=acesso-navegacao`);
  await page.getByText('Este vídeo não pôde ser carregado.',{exact:false}).waitFor();
  await page.locator('.aula-item').filter({hasText:'Meu dia e atendimento'}).click();
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
  assert.equal(await page.locator('.video-erro').count(),0,'erro de mídia da aula anterior não permanece na próxima');
  assert.equal(await page.locator('.video-nota').count(),1);
  assert.deepEqual(erros,[]);
  console.log('Treinamento: 23 vídeos, reprodução, busca, filtros, mobile, fonte 200% e WCAG passaram.');
}finally{await context.close();await browser.close();server.close();}
