import {AbsoluteFill, Composition, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import catalogo from '../../../portal/profissional/treinamento/catalogo.json';
import manifesto from '../public/capturas/manifesto.json';

type Passo={titulo:string;detalhe:string;tela:string;acao:string};
type Aula={id:string;titulo:string;grupo:string;papel:string;resumo:string;passos:Passo[]};
const aulas=catalogo as Aula[];
const intro=60,passoFrames=225,duracao=intro+3*passoFrames+45;
const fade=(f:number,a:number,b:number)=>interpolate(f,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
const sair=(f:number,a:number,b:number)=>interpolate(f,[a,b],[1,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});

const capturas=manifesto.aulas as Record<string,string[]>;
const pendentes=new Set(manifesto.pendente as string[]);
const semSafeid=new Set(['assinatura-safeid','devolucao-infusao']);
const Tela=({aula,passo,numero}:{aula:Aula;passo:Passo;numero:number})=>{
  const captura=capturas[aula.id]?.[numero-1];
  if(!captura)throw new Error(`Falta captura real de ${aula.id}, passo ${numero}`);
  return <div className={`tela tela-capturada${aula.id==='pacientes-ficha'?' captura-focada':''}`}><Img src={staticFile(`capturas/${captura}`)} alt={`Tela real do portal: ${passo.tela}`} /></div>;
};

const PassoVisual=({aula,passo,numero,frame}:{aula:Aula;passo:Passo;numero:number;frame:number})=>{
  const opacidade=fade(frame,0,12)*sair(frame,passoFrames-16,passoFrames-1);
  const deslocamento=interpolate(frame,[0,16],[26,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
  const entradaAcao=fade(frame,38,55);
  const toque=1+Math.sin(Math.max(0,frame-55)/8)*.018;
  return <div className="cena-passo" style={{opacity:opacidade,transform:`translateY(${deslocamento}px)`}}>
    <div className="explicacao"><span className="passo-selo">PASSO {String(numero).padStart(2,'0')} / 03</span><h1>{passo.titulo}</h1><p>{passo.detalhe}</p>{semSafeid.has(aula.id)&&<p className="pendencia-video">A assinatura SafeID não foi executada nesta demonstração.</p>}<div className="explicacao-meta"><span className="bolinha"/> {aula.papel}</div></div><Tela aula={aula} passo={passo} numero={numero}/>
    <div className="acao-demonstrada" style={{opacity:entradaAcao,transform:`translateY(${(1-entradaAcao)*18}px) scale(${toque})`}}><span className="acao-cursor" aria-hidden="true">↗</span><span><small>AÇÃO NESTA ETAPA</small><strong>{passo.acao}</strong></span></div>
  </div>;
};

export const VideoTreinamento=({aula,indice}:{aula:Aula;indice:number})=>{
  const frame=useCurrentFrame(),cena=frame<intro?-1:Math.min(3,Math.floor((frame-intro)/passoFrames));
  return <AbsoluteFill className="video">
    <div className="video-topo"><span className="video-marca"><span>✳</span> CLÍNICA SEMDOR</span><span className="video-serie">TREINAMENTO DO CONSULTÓRIO <b>{String(indice+1).padStart(2,'0')} / {aulas.length}</b></span></div>
    {cena===-1&&<div className="cena-abertura" style={{opacity:fade(frame,0,14)*sair(frame,intro-12,intro-1)}}><span className="abertura-pilula">{aula.grupo}</span><h1>{aula.titulo}</h1><p>{aula.resumo}</p><span className="abertura-papel">{aula.papel}</span></div>}
    {[0,1,2].map(i=>{const inicio=intro+i*passoFrames;return frame>=inicio&&frame<inicio+passoFrames?<PassoVisual key={i} aula={aula} passo={aula.passos[i]} numero={i+1} frame={frame-inicio}/>:null;})}
    {cena===3&&<div className="cena-final" style={{opacity:fade(frame,intro+3*passoFrames,intro+3*passoFrames+12)}}><span className="final-check">{pendentes.has(aula.id)?'○':'✓'}</span><h1>{pendentes.has(aula.id)?'Etapa externa pendente':'Pronto para praticar'}</h1><p>{pendentes.has(aula.id)?'O vídeo mostra a tela real até a autorização do SafeID. A assinatura não foi executada.':'Abra a função no consultório e use este vídeo sempre que precisar.'}</p><span>Clínica SemDor · Treinamento</span></div>}
    <div className="video-rodape"><span>Capturas reais do portal · API local e dados fictícios · Sem efeito clínico</span><div className="progresso"><span style={{width:`${Math.max(0,Math.min(100,frame/(duracao-1)*100))}%`}}/></div></div>
  </AbsoluteFill>;
};

export const Composicoes=()=> <>{aulas.map((aula,indice)=><Composition key={aula.id} id={aula.id} component={VideoTreinamento} defaultProps={{aula,indice}} durationInFrames={duracao} fps={30} width={1280} height={720}/>)}</>;
