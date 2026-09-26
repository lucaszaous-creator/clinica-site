import {execFileSync} from 'node:child_process';
import {readFile, readdir, stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const projeto=path.dirname(fileURLToPath(import.meta.url));
const raiz=path.resolve(projeto,'../..');
const catalogo=JSON.parse(await readFile(path.join(raiz,'portal/profissional/treinamento/catalogo.json'),'utf8'));
const manifesto=JSON.parse(await readFile(path.join(projeto,'public/capturas/manifesto.json'),'utf8'));
const videos=path.join(raiz,'portal/profissional/treinamento/videos');
async function localizarFFprobe(){
  if(process.env.FFPROBE_PATH)return process.env.FFPROBE_PATH;
  const pacotes=path.join(projeto,'node_modules/@remotion');
  for(const nome of (await readdir(pacotes)).filter(n=>n.startsWith('compositor-'))){
    const binario=path.join(pacotes,nome,process.platform==='win32'?'ffprobe.exe':'ffprobe');
    try{await stat(binario);return binario;}catch{/* tenta outro pacote instalado */}
  }
  return 'ffprobe';
}
const ffprobe=await localizarFFprobe();
try{execFileSync(ffprobe,['-version'],{stdio:'ignore'});}catch{throw Error('ffprobe não encontrado no Remotion nem no PATH; defina FFPROBE_PATH.');}
const erros=[];

async function png(arquivo,largura,altura){
  const dados=await readFile(arquivo);
  if(dados.length<10000||dados.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||dados.readUInt32BE(16)!==largura||dados.readUInt32BE(20)!==altura)
    erros.push(`PNG inválido ou dimensão inesperada: ${arquivo}`);
}

for(const aula of catalogo){
  const capturas=manifesto.aulas[aula.id];
  if(!Array.isArray(capturas)||capturas.length!==aula.passos.length){erros.push(`Capturas incompletas: ${aula.id}`);continue;}
  for(const captura of capturas)await png(path.join(projeto,'public/capturas',captura),captura.endsWith('menu-celular.png')?390:1180,780).catch(e=>erros.push(`${aula.id}: ${e.message}`));
  const capa=path.join(videos,`${aula.id}.png`);
  await png(capa,1280,720).catch(e=>erros.push(`${aula.id}: ${e.message}`));
  const arquivo=path.join(videos,`${aula.id}.mp4`);
  try{
    if((await stat(arquivo)).size<100000)throw Error('MP4 menor que 100 kB');
    const info=JSON.parse(execFileSync(ffprobe,['-v','error','-show_entries','format=duration:stream=codec_name,width,height','-of','json',arquivo],{encoding:'utf8'}));
    const video=info.streams.find(s=>s.codec_name==='h264');
    if(!video||video.width!==1280||video.height!==720||Math.abs(Number(info.format.duration)-26)>.15)
      throw Error(`codec/dimensão/duração inesperados: ${JSON.stringify(info)}`);
  }catch(e){erros.push(`${aula.id}: ${e.message}`);}
}
if(catalogo.length!==23||Object.keys(manifesto.aulas).length!==23)erros.push('A quantidade de aulas não é 23.');
if(erros.length){console.error(erros.join('\n'));process.exitCode=1;}
else{
  if(process.argv.includes('--mosaico')){
    const {chromium}=await import('playwright');
    const cards=await Promise.all(catalogo.map(async(aula,i)=>`<article><img src="data:image/png;base64,${(await readFile(path.join(videos,`${aula.id}.png`))).toString('base64')}"><p>${String(i+1).padStart(2,'0')} · ${aula.titulo}</p></article>`));
    const browser=await chromium.launch({headless:true});
    try{
      const pagina=await browser.newPage({viewport:{width:1300,height:1280},deviceScaleFactor:1});
      await pagina.setContent(`<meta charset="utf-8"><style>body{font:15px Arial;margin:14px;background:#edf1f8}main{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}article{background:white;padding:8px;border-radius:10px;box-shadow:0 2px 8px #bbc6d5}img{width:100%;display:block}p{margin:7px 2px 2px;font-weight:bold;color:#19345b}</style><main>${cards.join('')}</main>`);
      await pagina.screenshot({path:path.join(projeto,'public/capturas/miniaturas-contato.png'),fullPage:true});
    }finally{await browser.close();}
  }
  console.log(`Validados ${catalogo.length} MP4s, ${catalogo.length} miniaturas e ${catalogo.length*3} capturas reais.`);
}
