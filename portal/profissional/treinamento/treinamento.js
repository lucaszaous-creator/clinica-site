const lista=document.querySelector('#lista-aulas');
const busca=document.querySelector('#busca-aula');
const filtros=document.querySelector('#filtros');
const video=document.querySelector('#video-aula');
const painel=document.querySelector('.aula-painel');
const notaVideo=document.querySelector('.video-nota');
const textoNota=notaVideo.textContent;
let aulas=[],grupo='Todas',selecionada=null;

function elemento(tag,classe,texto){
  const e=document.createElement(tag);
  if(classe)e.className=classe;
  if(texto!==undefined)e.textContent=texto;
  return e;
}
function selecionar(aula){
  selecionada=aula;
  painel.removeAttribute('data-vazio');
  notaVideo.className='video-nota';
  notaVideo.textContent=aula.demonstracao==='parcial'
    ?'Demonstração parcial da interface real: a assinatura e o arquivamento no SafeID externo não foram executados com dados fictícios.'
    :textoNota;
  document.querySelector('#aula-duracao').textContent='Carregando duração…';
  video.pause();
  video.src=`/profissional/treinamento/videos/${aula.id}.mp4`;
  video.poster=`/profissional/treinamento/videos/${aula.id}.png`;
  video.setAttribute('aria-label',`Vídeo: ${aula.titulo}`);
  document.querySelector('#aula-grupo').textContent=aula.grupo;
  document.querySelector('#aula-numero').textContent=`Aula ${aulas.indexOf(aula)+1} de ${aulas.length}`;
  document.querySelector('#aula-titulo').textContent=aula.titulo;
  document.querySelector('#aula-resumo').textContent=aula.resumo;
  document.querySelector('#aula-papel').textContent=aula.papel;
  const passos=document.querySelector('#aula-passos');
  passos.replaceChildren(...aula.passos.map(p=>{
    const li=elemento('li'),titulo=elemento('strong','',p.titulo),detalhe=elemento('p','',p.detalhe);
    li.append(titulo,detalhe);return li;
  }));
  history.replaceState(null,'',`?aula=${encodeURIComponent(aula.id)}`);
  renderLista();
}
function filtrarAulas(){
  const termo=busca.value.trim().toLocaleLowerCase('pt-BR');
  return aulas.filter(a=>(grupo==='Todas'||a.grupo===grupo)&&(!termo||[a.titulo,a.resumo,a.papel,...a.passos.map(p=>p.titulo)].join(' ').toLocaleLowerCase('pt-BR').includes(termo)));
}
function atualizarResultados(){
  const visiveis=filtrarAulas();
  if(!visiveis.includes(selecionada)){
    if(visiveis.length){selecionar(visiveis[0]);return;}
    selecionada=null;
    video.pause();video.removeAttribute('src');video.removeAttribute('poster');video.load();
    painel.setAttribute('data-vazio','');
    document.querySelector('#aula-grupo').textContent='Busca de aulas';
    document.querySelector('#aula-numero').textContent='';
    document.querySelector('#aula-titulo').textContent='Nenhuma aula encontrada';
    document.querySelector('#aula-resumo').textContent='Tente outro termo ou escolha um filtro diferente.';
    document.querySelector('#aula-passos').replaceChildren();
    history.replaceState(null,'',location.pathname);
  }
  renderLista(visiveis);
}
function renderFiltros(){
  const grupos=['Todas',...new Set(aulas.map(a=>a.grupo))];
  filtros.replaceChildren(...grupos.map(g=>{
    const b=elemento('button','filtro',g);
    b.type='button';b.setAttribute('aria-pressed',String(grupo===g));
    b.onclick=()=>{grupo=g;renderFiltros();atualizarResultados();};
    return b;
  }));
}
function renderLista(visiveis=filtrarAulas()){
  if(!visiveis.length){lista.replaceChildren(elemento('p','lista-vazia','Nenhuma aula encontrada. Tente outro termo.'));return;}
  lista.replaceChildren(...visiveis.map(a=>{
    const b=elemento('button','aula-item');
    b.type='button';b.setAttribute('aria-current',a.id===selecionada?.id?'true':'false');
    b.append(elemento('span','aula-indice',String(aulas.indexOf(a)+1).padStart(2,'0')));
    const texto=elemento('span','aula-item-texto');
    texto.append(elemento('strong','',a.titulo),elemento('small','',a.papel));
    b.append(texto,elemento('span','aula-play','▶'));
    b.onclick=()=>{selecionar(a);if(matchMedia('(max-width: 760px)').matches)document.querySelector('.aula-painel').scrollIntoView({behavior:'smooth',block:'start'});};
    return b;
  }));
}
busca.addEventListener('input',atualizarResultados);
video.addEventListener('error',()=>{if(!selecionada)return;notaVideo.className='video-erro';notaVideo.textContent='Este vídeo não pôde ser carregado. Atualize a página ou contate o suporte da clínica.';});
video.addEventListener('loadedmetadata',()=>{if(!selecionada||!Number.isFinite(video.duration))return;const segundos=Math.round(video.duration);document.querySelector('#aula-duracao').textContent=`${Math.floor(segundos/60)}:${String(segundos%60).padStart(2,'0')} min`;});
try{
  const resposta=await fetch('/profissional/treinamento/catalogo.json',{cache:'no-store'});
  if(!resposta.ok)throw new Error('Catálogo indisponível');
  aulas=await resposta.json();
  if(!Array.isArray(aulas)||!aulas.length)throw new Error('Catálogo vazio');
  document.querySelector('#quantidade-aulas').textContent=String(aulas.length);
  renderFiltros();
  selecionar(aulas.find(a=>a.id===new URLSearchParams(location.search).get('aula'))||aulas[0]);
}catch{
  lista.replaceChildren(elemento('p','lista-vazia','Não foi possível carregar as aulas. Atualize a página ou contate o suporte da clínica.'));
}
