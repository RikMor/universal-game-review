/* Interface da página de análise: rotas por hash
   #dl                       pesquisa Deadlock
   #dl/<id>                  perfil do jogador
   #dl/compare/<id>/<id>     comparação
   #dl/match/<id>            partida
   #dl/live                  partidas em direto
   #dl/live/<id>             partida em direto
   #cs2                      (em breve) */
(function(){
'use strict';
const GA=window.GA,DL=GA.deadlock,S=GA.stats;
const $=document.getElementById('app');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const img=u=>typeof u==='string'&&/^https:\/\//.test(u)?u:'';
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const f1=x=>x==null||!isFinite(x)?'–':x.toFixed(1);
const f2=x=>x==null||!isFinite(x)?'–':x.toFixed(2);
const pct=x=>x==null?'–':Math.round(x*100)+'%';
const dur=s=>s?Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0'):'–';
const day=t=>t?new Date(t).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit',year:'2-digit'}):'–';
const souls=n=>n?(n>=1000?(n/1000).toFixed(1)+'k':String(Math.round(n))):'–';

/* ---------- gráficos ---------- */
let charts=[];
const disposeCharts=()=>{charts.forEach(c=>{try{c.dispose()}catch(e){}});charts=[]};
function chart(el,opt){if(!el||!window.echarts)return;const c=echarts.init(el);c.setOption(Object.assign({backgroundColor:'transparent',textStyle:{color:css('--tx')}},opt));charts.push(c);return c}
addEventListener('resize',()=>charts.forEach(c=>c.resize()));
const axis=()=>({axisLine:{lineStyle:{color:css('--line')}},axisLabel:{color:css('--mut')},splitLine:{lineStyle:{color:css('--line')}}});

/* ---------- recentes (só neste navegador) ---------- */
const RK='ga_dl_recent';
function recents(){try{return JSON.parse(localStorage.getItem(RK)||'[]')}catch(e){return[]}}
function addRecent(p){try{const r=recents().filter(x=>x.id!==p.id);r.unshift({id:p.id,name:p.name,avatar:p.avatar});localStorage.setItem(RK,JSON.stringify(r.slice(0,8)))}catch(e){}}

/* ---------- ecrãs ---------- */
const MODES=DL.MODES,mlabel=k=>MODES[k]||'Outro';
const lsGet=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const ago=t=>{if(!t)return'';const m=Math.max(0,Math.round((Date.now()-t)/60000));return m<2?'agora mesmo':m<60?'há '+m+' min':m<1440?'há '+Math.round(m/60)+' h':'há '+Math.round(m/1440)+' dias'};
const modeBadge=k=>k&&k!=='?'?`<span class="mb mb-${k}">${esc(mlabel(k))}</span>`:'';
const MODE_KEY='ga_mode';
const getMode=()=>{try{return localStorage.getItem(MODE_KEY)==='coach'?'coach':'player'}catch(e){return'player'}};
const setMode=m=>{try{localStorage.setItem(MODE_KEY,m)}catch(e){}};
const myId=()=>{try{return Number(localStorage.getItem('ga_me'))||null}catch(e){return null}};
/* Dois menus: o jogador usa o site para si (o meu perfil, a minha partida, builds); o coach estuda os outros. */
const MENU={
  player:[['me','O meu perfil',()=>myId()?'#dl/'+myId():'#dl'],['dl','Pesquisar jogador',()=>'#dl'],['live','Partida ao vivo',()=>'#dl/live'],['manual','Equipa manual',()=>'#dl/manual'],['meta','Meta e builds',()=>'#dl/meta'],['items','Itens',()=>'#dl/items']],
  coach:[['dl','Analisar jogador',()=>'#dl'],['cmp','Comparar jogadores',()=>'#dl/comparar'],['live','Partidas ao vivo',()=>'#dl/live'],['manual','Equipa manual',()=>'#dl/manual'],['meta','Meta do jogo',()=>'#dl/meta'],['proj','Projetos e treinos',()=>'index.html#deadlock/coach']]
};
function setNav(on){
  const m=getMode();
  if(on==='dl'&&m==='player'&&myId()&&location.hash==='#dl/'+myId())on='me';
  document.body.dataset.mode=m;
  const bk=document.querySelector('header .back');if(bk){bk.href='index.html#deadlock/'+(m==='coach'?'coach':'jogador');bk.textContent='← Menu Deadlock'}
  document.querySelectorAll('#mode button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));
  const sn=document.getElementById('subnav');
  if(sn)sn.innerHTML=MENU[m].map(([k,l,h])=>`<a href="${h()}" class="${on===k?'on':''}">${l}</a>`).join('');
}
try{const q=new URLSearchParams(location.search).get('modo');if(q==='coach'||q==='player')setMode(q==='coach'?'coach':'player')}catch(e){}
document.querySelectorAll('#mode button').forEach(b=>{b.onclick=()=>{
  setMode(b.dataset.m);
  const h=(b.dataset.m==='player'&&myId())?'#dl/'+myId():'#dl';
  if(location.hash===h)route();else location.hash=h;
}});

function errBox(e){
  if(e&&e.status===403)return`<div class="err"><b>Perfil privado</b>Este jogador tem os dados de jogo privados, por isso a API não os devolve.</div>`;
  if(e&&e.status===404)return`<div class="err"><b>Jogador não encontrado</b>Confirma o Steam ID. A API só conhece jogadores cujas partidas já recolheu.</div>`;
  if(e&&e.status===429)return`<div class="err"><b>Demasiados pedidos</b>A API limitou os pedidos. Espera um minuto e tenta outra vez.</div>`;
  if(e&&e.network)return`<div class="err"><b>Sem ligação à API</b>O navegador não conseguiu falar com a Deadlock API. Se estás online, o bloqueio pode ser CORS: corre o site com <code>python3 serve.py</code> (ver LEIA-ME-ANALISE.md) e tenta de novo.</div>`;
  return`<div class="err"><b>Erro inesperado</b>${esc(e&&e.message||e)}</div>`;
}

function home(msg){
  setNav('dl');
  const rc=recents();
  const mode=getMode(),me=myId();
  const T=mode==='coach'
    ?['Analisar jogador','Estuda um jogador: histórico, heróis, tendências e como joga contra cada equipa.']
    :['Pesquisar jogador','Procura-te a ti ou a um amigo e vê o perfil, o histórico e os gráficos.'];
  const Q=mode==='coach'
    ?[['⚖️','Comparar jogadores','Dois jogadores lado a lado.','#dl/comparar'],['📡','Partidas ao vivo','Observa uma partida e deteta duos.','#dl/live'],['📈','Meta do jogo','Heróis e itens que mais vencem.','#dl/meta']]
    :[['📡','Partida ao vivo','Vê a tua partida e recebe a build certa.','#dl/live'],['📈','Meta e builds','Heróis e itens que mais vencem.','#dl/meta']];
  $.innerHTML=`<h1>${T[0]}</h1><p class="mut">${T[1]}</p>
  ${mode==='player'?(me?`<a class="qcard" style="margin-top:18px" href="#dl/${me}"><div class="ic">👤</div><div><b>Abrir o meu perfil</b><span>O teu Steam ID já está guardado neste navegador.</span></div></a>`:`<form class="mefm" id="mf"><b>🎮 Guarda o teu Steam ID para teres o teu perfil à distância de um clique.</b><input type="text" id="mid" placeholder="SteamID64 ou link steamcommunity.com/profiles/…" aria-label="O meu Steam ID"><button>Guardar</button></form>`):''}
  <form class="search" id="sf"><input type="text" id="q" placeholder="Steam ID, link do perfil Steam ou nome" autocomplete="off" autofocus aria-label="Pesquisar jogador"><button>Pesquisar</button></form>
  <p class="hint">Aceita SteamID64, ID da conta, [U:1:n], steamcommunity.com/profiles/… ou um nome. Links com /id/nome (nome personalizado) não funcionam.</p>
  ${msg||''}
  <div id="res"></div>
  <div class="qgrid">${Q.map(([i,t,d,h])=>`<a class="qcard" href="${h}"><div class="ic">${i}</div><div><b>${t}</b><span>${d}</span></div></a>`).join('')}</div>
  ${rc.length?`<div id="rec"><div class="row" style="justify-content:space-between;margin:28px 0 12px"><h2 style="margin:0">Pesquisados recentemente</h2><button type="button" class="ghost" id="rclr" style="padding:5px 12px;font-size:13px">Limpar tudo</button></div><div class="chips">${rc.map(r=>`<div class="chip" tabindex="0" data-id="${esc(r.id)}">${img(r.avatar)?`<img class="av" src="${esc(img(r.avatar))}" alt="">`:`<span class="av"></span>`}${esc(r.name)}<button type="button" class="rx" data-rm="${esc(r.id)}" aria-label="Remover ${esc(r.name)} dos recentes" title="Remover">×</button></div>`).join('')}</div></div>`:''}`;
  const mf=document.getElementById('mf');
  if(mf)mf.onsubmit=ev=>{
    ev.preventDefault();
    const r=DL.parseId(document.getElementById('mid').value);
    if(!r.id){document.getElementById('mid').value='';document.getElementById('mid').placeholder='ID inválido: usa o SteamID64 ou o link /profiles/…';return}
    try{localStorage.setItem('ga_me',String(r.id))}catch(e){}
    location.hash='#dl/'+r.id;
  };
  document.getElementById('sf').onsubmit=async ev=>{
    ev.preventDefault();
    const p=DL.parseId(document.getElementById('q').value),res=document.getElementById('res');
    if(p.id){location.hash='#dl/'+p.id;return}
    if(p.vanity){res.innerHTML=`<div class="err"><b>Link com nome personalizado</b>Não consigo converter /id/… em ID sem uma chave da Steam. Abre o perfil, copia o número do link (steamcommunity.com/profiles/…) ou pesquisa pelo nome.</div>`;return}
    if(!p.name)return;
    res.innerHTML='<div class="load">A procurar…</div>';
    try{
      const r=await DL.searchName(p.name);
      res.innerHTML=r.length?`<h2>Resultados</h2><div class="chips">${r.slice(0,20).map(x=>`<div class="chip" tabindex="0" data-id="${esc(x.id)}">${img(x.avatar)?`<img class="av" src="${esc(img(x.avatar))}" alt="">`:`<span class="av"></span>`}${esc(x.name)}</div>`).join('')}</div>`:`<div class="err"><b>Sem resultados</b>Nenhum jogador com esse nome. Tenta o Steam ID.</div>`;
    }catch(e){res.innerHTML=errBox(e)}
  };
  /* delegação: também funciona nos chips dos resultados, que só aparecem depois da pesquisa */
  const rmRecent=id=>{
    try{localStorage.setItem(RK,JSON.stringify(recents().filter(x=>String(x.id)!==String(id))))}catch(e){}
    const c=$.querySelector('#rec .chip[data-id="'+(window.CSS&&CSS.escape?CSS.escape(String(id)):String(id))+'"]');if(c)c.remove();
    const box=document.getElementById('rec');if(box&&!box.querySelector('.chip'))box.remove();
  };
  const goChip=el=>{
    const x=el.closest&&el.closest('.rx');
    if(x){rmRecent(x.dataset.rm);return true}
    if(el.closest&&el.closest('#rclr')){try{localStorage.removeItem(RK)}catch(e){}const b=document.getElementById('rec');if(b)b.remove();return true}
    const c=el.closest&&el.closest('.chip[data-id]');if(!c)return false;const h='#dl/'+c.dataset.id;if(location.hash===h)route();else location.hash=h;return true};
  $.onclick=e=>{goChip(e.target)};
  $.onkeydown=e=>{if(e.key==='Enter')goChip(e.target);else if((e.key==='Delete'||e.key==='Backspace')&&e.target.matches&&e.target.matches('#rec .chip')){e.preventDefault();rmRecent(e.target.dataset.id)}};
}

const cache={};
async function load(id){
  if(cache[id])return cache[id];
  const [prof,hist,rank,heroes]=await Promise.all([DL.profile(id).catch(()=>null),DL.history(id),DL.rank(id).catch(()=>null),DL.heroes()]);
  return cache[id]={id,prof:prof||{id,name:'Jogador '+id,avatar:''},hist,rank,heroes};
}
const heroName=(H,id)=>(H[id]&&H[id].name)||('Herói #'+id);
const heroCell=(H,id)=>`<span class="hero">${H[id]&&img(H[id].icon)?`<img src="${esc(img(H[id].icon))}" alt="" loading="lazy">`:''}${esc(heroName(H,id))}</span>`;

/* cores por escalão (Obscurus … Eternus) para o emblema do rank */
const TCOL=['#6b7280','#b8860b','#8d99ae','#2fb170','#17a2b8','#5c7cfa','#a855f7','#e64980','#f59f00','#f03e3e','#f76707','#fcc419'];
const emblem=(rk,imgs)=>{
  const col=TCOL[rk.tier]||'#7c3aed';
  const src=imgs?DL.rankImg(imgs[rk.tier],rk.div):'';
  const svg=`<svg viewBox="0 0 64 64" class="rke" aria-hidden="true"><path d="M32 4 58 20v24L32 60 6 44V20z" fill="${col}" fill-opacity=".18" stroke="${col}" stroke-width="3" stroke-linejoin="round"/><text x="32" y="40" text-anchor="middle" font-size="22" font-weight="800" fill="${col}">${rk.div||esc(rk.name[0])}</text></svg>`;
  return `<span class="rkimg">${svg}${src?`<img src="${esc(src)}" alt="" onerror="this.remove()">`:''}</span>`;
};
const MC=new Map(); /* detalhes de partidas já abertas */
const RTC=new Map(); /* nota e posição do jogador por partida (para o histórico) */
/* nota (S–D) e posição (#1–#12) dentro da partida */
const gradeB=(g,pos,n)=>g?`<span class="gr g${g}" title="Nota ${g} · posição ${pos}${n?' de '+n:''} na partida">${g}</span><span class="gp${pos===1?' top':''}">#${pos}</span>`:'';
const mmss=s=>Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
let ITP=null;
const itemMap=()=>ITP||(ITP=DL.itemInfo().catch(()=>{ITP=null;return{}}));
const itemChip=(IT,x)=>{
  const i=IT[x.id]||{},nm=i.name||('Item #'+x.id);
  const tip=nm+(i.cost?' · '+i.cost+' souls':'')+(x.t?' · comprado aos '+mmss(x.t):'')+(x.sold?' · vendido/melhorado aos '+mmss(x.sold):'');
  return `<span class="ic${x.sold?' sold':''}" data-slot="${esc(i.slot||'')}" title="${esc(tip)}">${img(i.img)?`<img src="${esc(img(i.img))}" alt="${esc(nm)}" loading="lazy">`:`<span class="icn">${esc(nm)}</span>`}<small>${x.t?mmss(x.t):'&nbsp;'}</small></span>`;
};

let itN=20,itHero='',itTok=0;
async function itemsView(box,id,d,ms){
    if(!box)return;
    const my=++itTok;
    const cnt=new Map();ms.forEach(m=>cnt.set(String(m.hero),(cnt.get(String(m.hero))||0)+1));
    const sample=ms.filter(m=>!itHero||String(m.hero)===String(itHero)).slice(0,itN);
    box.innerHTML=`<div class="panel"><h2>Itens</h2>
      <div class="tools"><label>Últimas <select id="itn">${[10,20,30,50].map(v=>`<option value="${v}" ${v===itN?'selected':''}>${v} partidas</option>`).join('')}</select></label>
        <label>Herói <select id="ith"><option value="">Todos</option>${[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(([h,c])=>`<option value="${esc(h)}" ${String(h)===String(itHero)?'selected':''}>${esc(heroName(d.heroes,h))} (${c})</option>`).join('')}</select></label></div>
      <p class="hint">Itens da build final (os que não vendeu nem melhorou) nas partidas escolhidas. Escolhe o modo de jogo, quantas partidas e o herói.</p>
      <div id="itb">${sample.length?`<div class="load">A carregar 0/${sample.length} partidas…</div>`:'<div class="note">Sem partidas com estes filtros.</div>'}</div></div>`;
    document.getElementById('itn').onchange=e=>{itN=Number(e.target.value);itemsView(box,id,d,ms)};
    document.getElementById('ith').onchange=e=>{itHero=e.target.value;itemsView(box,id,d,ms)};
    if(!sample.length)return;
    const IT=await itemMap();
    const res=new Array(sample.length);let i=0,done=0;
    const worker=async()=>{
      while(i<sample.length&&my===itTok){
        const k=i++;
        try{const r=await DL.myBuild(sample[k].id,id);if(r&&!r.none)res[k]=r}catch(e){}
        done++;const el=document.querySelector('#itb .load');if(el)el.textContent='A carregar '+done+'/'+sample.length+' partidas…';
      }
    };
    await Promise.all([worker(),worker(),worker()]);
    if(my!==itTok)return;
    const rows=sample.map((m,k)=>res[k]?{m,r:res[k]}:null).filter(Boolean);
    const out=document.getElementById('itb');if(!out)return;
    if(!rows.length){out.innerHTML='<div class="note">A API não devolveu os itens destas partidas.</div>';return}
    const agg=new Map();
    rows.forEach(({m,r})=>{
      const seen=new Set();
      r.inv.forEach(([iid,t,sold])=>{
        if(sold||seen.has(iid))return;seen.add(iid);
        const a=agg.get(iid)||{n:0,w:0,k:0,ts:0,tn:0};
        a.n++;if(m.won!=null){a.k++;if(m.won)a.w++}if(t){a.ts+=t;a.tn++}
        agg.set(iid,a);
      });
    });
    const top=[...agg.entries()].sort((x,y)=>y[1].n-x[1].n||x[0]-y[0]).slice(0,30);
    const icon=id2=>{const sr=(IT[id2]||{}).img&&img(IT[id2].img);return sr?`<img class="iti" src="${esc(sr)}" alt="" loading="lazy">`:'<span class="iti"></span>'};
    out.innerHTML=`<h3>Itens mais usados <span class="u">em ${rows.length} partidas</span></h3>
      <div class="tbw"><table class="t"><tr><th>Item</th><th>Tipo</th><th>Em builds</th><th>Vitórias</th><th>Compra média</th></tr>
      ${top.map(([iid,a])=>`<tr><td class="itc">${icon(iid)}${esc((IT[iid]||{}).name||('Item #'+iid))}</td><td class="u">${esc((IT[iid]||{}).slot||'–')}</td><td>${a.n} <span class="u">(${Math.round(100*a.n/rows.length)}%)</span></td><td>${a.k?pct(a.w/a.k):'–'}</td><td>${a.tn?mmss(a.ts/a.tn):'–'}</td></tr>`).join('')}</table></div>
      <h3>Builds das últimas partidas</h3>
      ${rows.map(({m,r})=>`<div class="irow"><div class="ip">${heroCell(d.heroes,m.hero)}<span class="ipn"><b class="${m.won==null?'u':m.won?'w':'l'}">${m.won==null?'?':m.won?'Vitória':'Derrota'}</b> <span class="u">${m.k}/${m.d}/${m.a}</span></span></div>
        <div class="ib">${r.inv.filter(x=>!x[2]).map(x=>itemChip(IT,{id:x[0],t:x[1],sold:0})).join('')||'<span class="u">Sem itens.</span>'}</div>
        <div class="u ic0">${day(m.t)}</div></div>`).join('')}`;
  }

/* página Itens (separador do menu): os itens que o jogador mais usa, a partir dos dados de cada partida */
async function itemsPage(id){
  setNav('items');
  const my=tok;
  if(!id){$.innerHTML='<h1>Itens</h1><div class="note">Ainda não escolheste o teu perfil. Abre o teu perfil em <a href="#dl">Pesquisar jogador</a> e carrega em <b>Este sou eu</b>; depois esta página mostra os teus itens. Também podes abrir <code>#dl/items/ID_DA_CONTA</code> para ver outro jogador.</div>';return}
  $.innerHTML='<div class="load">A carregar o jogador…</div>';
  let d;
  try{d=await load(id)}catch(e){home(errBox(e));return}
  if(my!==tok)return;
  const present=[...new Set(d.hist.map(m=>m.mk))].filter(k=>k!=='?');
  let mode='';
  $.innerHTML=`<h1>Itens <span class="u">de ${esc(d.prof.name)}</span></h1>
    <p class="mut">Os itens que este jogador mais compra e como lhe correm, medidos nas partidas dele.</p>
    ${present.length>1?`<div class="tools"><label>Modo <select id="itm"><option value="">Todos</option>${present.map(k=>`<option value="${esc(k)}">${esc(mlabel(k))}</option>`).join('')}</select></label></div>`:''}
    <div id="pit"></div>`;
  const go=()=>itemsView(document.getElementById('pit'),id,d,d.hist.filter(m=>!mode||m.mk===mode));
  const sel=document.getElementById('itm');
  if(sel)sel.onchange=()=>{mode=sel.value;go()};
  go();
}

async function profile(id){
  setNav('dl');
  document.body.classList.add('prof');
  const my=tok;
  $.innerHTML='<div class="load">A carregar o jogador…</div>';
  let d;
  try{d=await load(id)}catch(e){home(errBox(e));return}
  addRecent({id,name:d.prof.name,avatar:d.prof.avatar});
  if(!d.hist.length){home(`<div class="err"><b>Sem partidas</b>A API não tem partidas deste jogador (${esc(d.prof.name)}). Pode ainda não ter sido recolhido.</div>`);return}
  let N=0,busy=false,ST={s:'check'},HN=10,heroAll=false;
  const open=new Set();
  const present=[...new Set(d.hist.map(m=>m.mk))].filter(k=>k!=='?');
  let sel=new Set(lsGet('ga_pmodes',[]).filter(k=>present.includes(k)));
  if(!sel.size)sel=new Set(present);
  const cnt=k=>d.hist.filter(m=>m.mk===k).length;
  let pool=[],ms=[],sm={},hs=[];

  const paintStatus=()=>{
    const el=document.getElementById('pst');if(!el)return;
    const last=d.hist[0],lastEnd=last?last.t+(last.dur||0)*1000:0;
    const txt=ST.s==='check'?'<i class="dot"></i> A verificar…'
      :ST.s==='play'?`<i class="dot on"></i> <b>A jogar</b> · <a href="#dl/live/${esc(ST.mid)}">partida ${esc(ST.mid)}</a> ${modeBadge(ST.mk)}`
      :ST.s==='off'?`<i class="dot"></i> <b>Fora de partida</b>${lastEnd?` · última partida registada ${ago(lastEnd)} <span class="u" style="cursor:help" title="Última partida que a API tem deste jogador (${esc(day(last.t))}). A API pode demorar horas ou dias a registar partidas recentes; carrega em ↻ para tentar atualizar.">ⓘ</span>`:''}`
      :'<i class="dot warn"></i> Não foi possível verificar';
    el.innerHTML=`<span class="pst">${txt}</span><button type="button" class="rfs${ST.s==='check'?' spin':''}" id="rfs" title="Atualizar estado" aria-label="Atualizar estado">↻</button>`;
    document.getElementById('rfs').onclick=refresh;
  };
  const checkStatus=async()=>{
    if(busy)return;busy=true;
    ST={s:'check'};paintStatus();
    try{const r=await DL.active([id]);ST=r.length?(liveCache[r[0].id]=r[0],{s:'play',mid:r[0].id,mk:r[0].mk}):{s:'off'}}catch(e){ST={s:'err'}}
    busy=false;paintStatus();
  };

  /* ↻ atualiza o estado e volta a pedir as partidas mais recentes à API */
  const refresh=async()=>{
    if(busy)return;
    ST={s:'check'};paintStatus();
    try{const h=await DL.history(id,true);if(h.length)d.hist=h}catch(e){}
    draw();checkStatus();
  };

  /* ---- rank atual ---- */
  const paintRank=()=>{
    if(my!==tok)return;
    const b=document.getElementById('rkbox'),pl=document.getElementById('rkpill');
    const rk=d.rank;
    if(pl)pl.innerHTML=rk?`<span class="rank" title="${rk.approx?'Estimativa: média de rank da equipa na última partida ranked':'Rank atual'}">${rk.approx?'~ ':''}${esc(rk.label)}</span>`:'';
    if(!b)return;
    const rs=S.summarize(d.hist.filter(m=>m.mk==='ranked')),nm=S.summarize(d.hist.filter(m=>m.mk==='unranked'));
    const line=(lab,s)=>s.n?`<div class="rkl"><span>${lab}</span><span>${s.n} partidas · ${s.wins}V ${s.known-s.wins}D · <b>${pct(s.wr)}</b></span><div class="bar2"><i style="width:${Math.round((s.wr||0)*100)}%"></i></div></div>`:'';
    b.innerHTML=`<div class="panel rkc" style="--rc:${rk?TCOL[rk.tier]||'#7c3aed':'#7c3aed'}"><h2>Rank atual</h2>
      ${rk?`<div class="rkh">${emblem(rk,d.rimgs)}<div><b class="rkn">${esc(rk.label)}</b><span class="u">${rk.approx?'Estimado pela última partida ranked':'Ranked'}</span></div></div>`
        :`<div class="u" style="margin-bottom:10px">${d.rankTried?'A API não devolveu o rank deste jogador.':'A procurar o rank…'}</div>`}
      ${line('Ranked',rs)}${line('Normal',nm)}</div>`;
  };

  /* ---- últimas 20 partidas ---- */
  const recentHTML=()=>{
    const r=pool.slice(0,20);if(!r.length)return'';
    const s=S.summarize(r),l=s.known-s.wins,p=s.wr==null?0:Math.round(s.wr*100);
    const all=S.byHero(r),top=all.slice(0,5),rest=all.slice(5);
    const rows=top.map(h=>`<div class="rr">${heroCell(d.heroes,h.hero)}<span class="rw">${pct(h.wr)} <small class="u">(${h.wins}V / ${h.known-h.wins}D)</small></span><span class="rk">${f2(h.kda)} KDA</span></div>`);
    if(rest.length){const ids=new Set(rest.map(h=>h.hero)),o=S.summarize(r.filter(m=>ids.has(m.hero)));rows.push(`<div class="rr"><span class="u">Outros (${rest.length} ${rest.length>1?'heróis':'herói'})</span><span class="rw">${pct(o.wr)} <small class="u">(${o.wins}V / ${o.known-o.wins}D)</small></span><span class="rk">${f2(o.kda)} KDA</span></div>`)}
    return `<div class="panel"><h2>Últimas ${r.length} partidas <span class="u hv">${s.wins}V ${l}D</span></h2>
      <div class="rcg"><div class="donut" style="--p:${p}"><b>${s.wr==null?'–':p+'%'}</b></div>
      <div class="rcs"><span class="u">${f1(s.k)} / ${f1(s.d)} / ${f1(s.a)}</span><b>${f2(s.kda)}<small> KDA</small></b><span class="u">por partida</span></div></div>
      <div class="rhl">${rows.join('')}</div></div>`;
  };

  /* ---- heróis mais jogados ---- */
  const paintHeroes=()=>{
    const el=document.getElementById('hbox');if(!el)return;
    const rows=heroAll?hs:hs.slice(0,6);
    el.innerHTML=`<h2>Heróis mais jogados</h2><div class="tbw"><table class="t hts"><tr><th>Herói</th><th>Partidas</th><th>Vitórias</th><th>KDA</th></tr>
      ${rows.map(h=>`<tr><td>${heroCell(d.heroes,h.hero)}</td><td>${h.n}</td><td>${pct(h.wr)}</td><td>${f2(h.kda)}</td></tr>`).join('')}</table></div>
      ${hs.length>6?`<button type="button" class="ghost mbtn" id="hall">${heroAll?'Mostrar só os 6 mais jogados':'Ver todos os heróis ('+hs.length+')'}</button>`:''}`;
    const b=document.getElementById('hall');if(b)b.onclick=()=>{heroAll=!heroAll;paintHeroes()};
  };

  /* ---- detalhe de uma partida (como no op.gg: as duas equipas) ---- */
  const detailHTML=async m=>{
    let M=MC.get(m.id);
    if(!M){
      M=await DL.match(m.id);
      M.names=await DL.profiles(M.players.map(p=>p.id).filter(Boolean));
      MC.set(m.id,M);
    }
    if(!M.players.length)return`<div class="u" style="padding:14px">A API não devolveu os jogadores desta partida.</div>`;
    const IT=await itemMap();
    const teams=[0,1].map(t=>M.players.filter(p=>p.team===t));
    M.players.filter(p=>p.team!==0&&p.team!==1).forEach(p=>teams[0].push(p));
    const me=M.players.find(p=>String(p.id)===String(id));
    const hasDmg=M.players.some(p=>p.dmg!=null);
    const nm=p=>(M.names[p.id]&&M.names[p.id].name)||(p.id?'Jogador '+p.id:'Anónimo');
    const tot=t=>teams[t].reduce((a,p)=>({k:a.k+p.k,d:a.d+p.d,a:a.a+p.a,nw:a.nw+p.nw}),{k:0,d:0,a:0,nw:0});
    const tr=p=>`<tr class="${p===me?'me':''}"><td>${heroCell(d.heroes,p.hero)}</td><td>${p.id?`<a href="#dl/${esc(p.id)}">${esc(nm(p))}</a>`:'Anónimo'}</td><td class="gc">${gradeB(p.grade,p.pos,M.players.length)}</td><td>${p.k} / ${p.d} / ${p.a}</td><td>${f2(S.kda(p.k,p.d,p.a))}</td><td>${souls(p.nw)}</td><td>${p.lh} / ${p.dn}</td>${hasDmg?`<td>${p.dmg==null?'–':souls(p.dmg)}</td><td>${p.heal==null?'–':souls(p.heal)}</td>`:''}</tr>`;
    const tbl=t=>`<div class="mtm ${M.win==null?'':M.win===t?'tmw':'tml'}"><div class="mth"><b>${M.win==null?'Equipa '+(t+1):M.win===t?'Vitória':'Derrota'}</b><span class="u">Equipa ${t+1}${me&&teams[t].includes(me)?' · equipa de '+esc(d.prof.name):''}</span></div>
      <div class="tbw"><table class="t"><tr><th>Herói</th><th>Jogador</th><th>Nota</th><th>K / D / A</th><th>KDA</th><th>Souls</th><th>LH / DN</th>${hasDmg?'<th>Dano</th><th>Cura</th>':''}</tr>${teams[t].map(tr).join('')}</table></div></div>`;
    const bar=(lab,a,b)=>{const s=(a+b)||1;return`<div class="tbar"><span>${souls(a)}</span><div class="bb"><i style="width:${Math.round(a/s*100)}%"></i></div><span>${souls(b)}</span><em>${lab}</em></div>`};
    const build=p=>{
      let inv=p.inv&&p.inv.length?p.inv:(p.items||[]).map(i=>({id:i,t:0,sold:0}));
      const fin=inv.filter(x=>!x.sold).length;
      return `<div class="irow${p===me?' me':''}"><div class="ip">${heroCell(d.heroes,p.hero)}<span class="ipn">${p.id?`<a href="#dl/${esc(p.id)}">${esc(nm(p))}</a>`:'Anónimo'}</span>${gradeB(p.grade,p.pos,M.players.length)}</div>
        <div class="ib">${inv.length?inv.map(x=>itemChip(IT,x)).join(''):'<span class="u">Sem itens na resposta da API.</span>'}</div><div class="u ic0">${fin} itens</div></div>`;
    };
    const itTeam=t=>`<div class="mtm ${M.win==null?'':M.win===t?'tmw':'tml'}"><div class="mth"><b>${M.win==null?'Equipa '+(t+1):M.win===t?'Vitória':'Derrota'}</b><span class="u">Equipa ${t+1}</span></div>${teams[t].map(build).join('')}</div>`;
    return `<div class="mtabs" role="tablist"><button type="button" class="mtab on" data-t="ov">Visão geral</button><button type="button" class="mtab" data-t="it">Itens</button></div>
      <div class="mpane" data-p="ov">${tbl(0)}${bar('Total kills',tot(0).k,tot(1).k)}${bar('Total souls',tot(0).nw,tot(1).nw)}${tbl(1)}</div>
      <div class="mpane" data-p="it" hidden><div class="itools"><span class="u">Ordem de compra · passa o rato por cima para ver o nome, o custo e o minuto</span><button type="button" class="ghost mbtn mtog">Mostrar itens vendidos/melhorados</button></div>${itTeam(0)}${itTeam(1)}</div>
      <div class="mfoot"><span class="u">${dur(M.dur)} · ${day(M.t)}</span><a href="#dl/match/${esc(m.id)}">Abrir a página completa da partida →</a></div>`;
  };

  /* ---- histórico (10 de cada vez) ---- */
  const rowHTML=m=>{
    const cl=m.won==null?'u':m.won?'w':'l',res=m.won==null?'?':m.won?'Vitória':'Derrota',isOpen=open.has(String(m.id));
    return `<div class="mrow m${cl}${isOpen?' open':''}" data-id="${esc(m.id)}"><button type="button" class="mh" aria-expanded="${isOpen}">
      <span class="mhero">${heroCell(d.heroes,m.hero)}</span>
      <span class="mres"><b class="${cl}">${res}</b><small class="u">${esc(mlabel(m.mk))} · ${day(m.t)} · ${ago(m.t)}</small></span>
      <span class="mk3"><b>${m.k} / ${m.d} / ${m.a}</b><small class="u">${f2(S.kda(m.k,m.d,m.a))} KDA</small></span>
      <span class="mgr" title="Nota e posição na partida">${RTC.has(String(m.id))?(RTC.get(String(m.id))?gradeB(RTC.get(String(m.id)).grade,RTC.get(String(m.id)).pos,RTC.get(String(m.id)).n):'<span class="u">–</span>'):'<span class="u">…</span>'}</span>
      <span class="mso"><b>${souls(m.nw)}</b><small class="u">souls</small></span>
      <span class="mdu"><b>${dur(m.dur)}</b><small class="u">duração</small></span>
      <span class="mcv" aria-hidden="true">⌄</span></button><div class="mdt"${isOpen?'':' hidden'}></div></div>`;
  };
  const openRow=async row=>{
    const m=ms.find(x=>String(x.id)===row.dataset.id),box=row.querySelector('.mdt');
    if(!m||box.dataset.ok)return;
    box.innerHTML='<div class="load" style="padding:18px">A carregar a partida…</div>';
    try{box.innerHTML=await detailHTML(m);box.dataset.ok='1';const M=MC.get(m.id),me=M&&M.players.find(p=>String(p.id)===String(id));if(me&&me.grade){const r={grade:me.grade,pos:me.pos,score:me.score,n:M.players.length};RTC.set(String(m.id),r);paintRating(m.id,r)}}catch(e){box.innerHTML=errBox(e)}
  };
  const paintHist=()=>{
    const el=document.getElementById('hist');if(!el)return;
    const shown=ms.slice(0,HN),left=ms.length-shown.length;
    el.innerHTML=`${shown.map(rowHTML).join('')}
      <div class="hmore">${left>0?`<button type="button" class="ghost mbtn" id="hmore">Ver mais <small>(+${Math.min(10,left)} · faltam ${left})</small></button>`:''}${HN>10?`<button type="button" class="ghost mbtn" id="hless">Mostrar só 10</button>`:''}</div>`;
    el.querySelectorAll('.mrow.open').forEach(openRow);
    const mo=document.getElementById('hmore'),ml=document.getElementById('hless');
    if(mo)mo.onclick=()=>{HN+=10;paintHist()};
    if(ml)ml.onclick=()=>{HN=10;paintHist()};
    fillRatings().catch(()=>{});
  };
  /* nota e posição de cada partida visível: vai buscar os dados da partida (3 de cada vez) e guarda no navegador */
  const paintRating=(mid,r)=>{
    const el=document.querySelector(`.mrow[data-id="${CSS.escape(String(mid))}"] .mgr`);
    if(el)el.innerHTML=r?gradeB(r.grade,r.pos,r.n):'<span class="u">–</span>';
  };
  let rtTok=0;
  const fillRatings=async()=>{
    const my=++rtTok,vis=ms.slice(0,HN),todo=vis.filter(m=>!RTC.has(String(m.id)));
    let i=0;
    const worker=async()=>{
      while(i<todo.length&&my===rtTok){
        const m=todo[i++];let r=null;
        try{r=await DL.myRating(m.id,id)}catch(e){continue}
        RTC.set(String(m.id),r);paintRating(m.id,r);
      }
    };
    await Promise.all([worker(),worker(),worker()]);
  };

  /* ---------- separadores do perfil: Visão geral · Com quem joga ---------- */
  let ptab='ov';
  const renderTab=()=>{
    document.querySelectorAll('.ptabs .mtab').forEach(b=>b.classList.toggle('on',b.dataset.pt===ptab));
    document.querySelectorAll('.ppane').forEach(p=>{p.hidden=p.dataset.pp!==ptab});
    if(ptab==='pl'&&GA.profileExtras)GA.profileExtras(id,document.getElementById('ppl'));
  };

  const draw=()=>{
    disposeCharts();
    pool=d.hist.filter(m=>m.mk==='?'||sel.has(m.mk));
    ms=N?pool.slice(0,N):pool;sm=S.summarize(ms);hs=S.byHero(ms);
    HN=Math.min(Math.max(HN,10),Math.max(10,ms.length));
    const spm=sm.dur?sm.nw/(sm.dur/60):null;
    let sk=0,skw=null;for(const m of ms){if(m.won==null)break;if(skw==null)skw=m.won;if(m.won!==skw)break;sk++}
    $.innerHTML=`
    <div class="phead">${img(d.prof.avatar)?`<img class="av lg" src="${esc(img(d.prof.avatar))}" alt="">`:'<span class="av lg"></span>'}
      <div class="pid"><h1>${esc(d.prof.name)}<span id="rkpill"></span></h1>
      <div class="meta">ID da conta ${esc(id)} · SteamID64 ${esc(DL.toSteam64(id))}${d.prof.url&&img(d.prof.url)?` · <a href="${esc(img(d.prof.url))}" target="_blank" rel="noopener">perfil Steam</a>`:''}</div>
      <div class="pstrow" id="pst"></div></div>
      <div class="pctl">
    ${present.length>1?`<div class="mpills" role="group" aria-label="Modos de jogo"><span class="u">Modos de jogo</span>${present.map(k=>`<button type="button" class="mp${sel.has(k)?' on':''}" data-k="${k}">${esc(mlabel(k))} <small>${cnt(k)}</small></button>`).join('')}</div>`:''}
    <div class="tools">
      <label>Partidas analisadas <select id="nsel">${[0,20,50,100].map(v=>`<option value="${v}" ${v===N?'selected':''}>${v||'Todas ('+pool.length+')'}</option>`).join('')}</select></label>
      <button class="ghost" id="meb" type="button" title="Guarda este perfil como o teu, para a partida em direto te reconhecer">Este sou eu</button><span class="u" id="lvm"></span>
      <form id="cf" class="row"><input type="text" id="cq" placeholder="Comparar com (Steam ID)" aria-label="Comparar com outro jogador"><button class="ghost">Comparar</button></form>
    </div></div></div>
    <div class="pgrid">
      <aside class="pside">
        <div id="rkbox"></div>
        ${recentHTML()}
        <div class="panel" id="hbox"></div>
      </aside>
      <section class="pmain">
        <div class="mtabs ptabs" role="tablist"><button type="button" class="mtab" data-pt="ov">Visão geral</button><button type="button" class="mtab" data-pt="pl">Com quem joga</button></div>
        <div class="ppane" data-pp="ov">
        <div class="stats s3">
          <div class="stat"><b>${sm.n}</b><span>partidas</span></div>
          <div class="stat"><b>${pct(sm.wr)}</b><span>vitórias (${sm.wins}/${sm.known})</span></div>
          <div class="stat"><b>${f2(sm.kda)}</b><span>KDA</span></div>
          <div class="stat"><b>${f1(sm.k)} / ${f1(sm.d)} / ${f1(sm.a)}</b><span>K / D / A por partida</span></div>
          <div class="stat"><b>${souls(sm.nw)}</b><span>souls por partida</span></div>
          <div class="stat"><b>${spm?Math.round(spm):'–'}</b><span>souls por minuto</span></div>
          <div class="stat"><b>${dur(sm.dur)}</b><span>duração média</span></div>
          <div class="stat" title="100 = desempenho igual em todas as partidas. Fórmula provisória."><b>${sm.consistency==null?'–':sm.consistency}</b><span>consistência</span></div>
          <div class="stat"><b class="${skw==null?'':skw?'w':'l'}">${sk?sk+(skw?' V':' D'):'–'}</b><span>sequência atual</span></div>
        </div>
        <div class="panel"><h2>Histórico <span class="u hv">${ms.length} partidas · clica numa para ver as duas equipas</span></h2><div id="hist"></div></div>
        <details class="raw"><summary>Dados brutos da API (para depurar)</summary><pre>${esc(JSON.stringify({perfil:GA.raw.profile,mmr:GA.raw.mmr,mmr_historico:GA.raw['mmr-history'],historico_primeiras_3:(GA.raw.history||[]).slice(0,3)},null,2))}</pre></details>
        </div>
        <div class="ppane" data-pp="pl" hidden><div id="ppl"></div></div>
      </section>
    </div>`;
    document.querySelectorAll('.ptabs .mtab').forEach(b=>b.onclick=()=>{ptab=b.dataset.pt;renderTab()});
    renderTab();
    document.getElementById('meb').onclick=()=>{try{localStorage.setItem('ga_me',String(id));document.getElementById('lvm').textContent='Guardado: nas partidas em direto vou reconhecer-te.'}catch(e){document.getElementById('lvm').textContent='Não consegui guardar neste navegador.'}};
    document.querySelectorAll('.mpills .mp').forEach(b=>b.onclick=()=>{
      const k=b.dataset.k,n=new Set(sel);
      if(n.has(k)){if(n.size===1)return;n.delete(k)}else n.add(k);
      sel=n;lsSet('ga_pmodes',[...sel]);draw();
    });
    document.getElementById('nsel').onchange=e=>{N=Number(e.target.value);HN=10;draw()};
    document.getElementById('cf').onsubmit=e=>{e.preventDefault();const p=DL.parseId(document.getElementById('cq').value);if(p.id)location.hash='#dl/compare/'+id+'/'+p.id};
    document.getElementById('hist').onclick=e=>{
      const tb=e.target.closest('.mtab');
      if(tb){const dt=tb.closest('.mdt');dt.querySelectorAll('.mtab').forEach(b=>b.classList.toggle('on',b===tb));dt.querySelectorAll('.mpane').forEach(p=>{p.hidden=p.dataset.p!==tb.dataset.t});return}
      const tg=e.target.closest('.mtog');
      if(tg){const pn=tg.closest('.mpane'),on=pn.classList.toggle('show-sold');tg.textContent=on?'Esconder itens vendidos/melhorados':'Mostrar itens vendidos/melhorados';return}
      const h=e.target.closest('.mh');if(!h||e.target.closest('a'))return;
      const row=h.parentNode,k=row.dataset.id,box=row.querySelector('.mdt');
      if(open.has(k)){open.delete(k);row.classList.remove('open');box.hidden=true;h.setAttribute('aria-expanded','false')}
      else{open.add(k);row.classList.add('open');box.hidden=false;h.setAttribute('aria-expanded','true');openRow(row)}
    };
    paintStatus();paintRank();paintHeroes();paintHist();
  };
  draw();
  checkStatus();
  /* rank: emblemas oficiais e, se a API não tiver o rank, estimativa pela última ranked */
  DL.rankImages().then(m=>{d.rimgs=m;paintRank()}).catch(()=>{});
  if(!d.rank&&!d.rankTried){
    d.rankTried=true;
    DL.rankEstimate(id,d.hist).then(r=>{if(r)d.rank=r;paintRank()}).catch(()=>paintRank());
  }
}

async function compare(a,b){
  setNav('dl');
  $.innerHTML='<div class="load">A carregar os dois jogadores…</div>';
  let A,B;
  try{[A,B]=await Promise.all([load(a),load(b)])}catch(e){home(errBox(e));return}
  disposeCharts();
  const N=50,sa=S.summarize(A.hist.slice(0,N)),sb=S.summarize(B.hist.slice(0,N));
  const rows=[['Partidas',x=>x.n,v=>v],['Vitórias',x=>x.wr==null?null:x.wr*100,v=>v==null?'–':Math.round(v)+'%'],['KDA',x=>x.kda,f2],['Kills / partida',x=>x.k,f1],['Mortes / partida',x=>x.d,f1,true],['Assistências / partida',x=>x.a,f1],['Souls / partida',x=>x.nw,souls],['Consistência',x=>x.consistency,v=>v==null?'–':v]];
  const card=P=>`<div class="p">${img(P.prof.avatar)?`<img class="av lg" src="${esc(img(P.prof.avatar))}" alt="">`:'<span class="av lg"></span>'}<div><b>${esc(P.prof.name)}</b><div class="mut">${P.rank?esc(P.rank.label)+' · ':''}${P.hist.length} partidas na API</div></div></div>`;
  $.innerHTML=`<span class="crumb" onclick="history.back()">← Voltar</span>
  <div class="cmp">${card(A)}${card(B)}</div>
  <p class="hint">Comparação das últimas ${N} partidas de cada um (ou menos, se houver menos).</p>
  <div class="cols"><div class="panel"><h2>Perfil de desempenho</h2><div class="ch" id="c1"></div></div>
  <div class="panel"><h2>Números</h2><div class="tbw"><table class="t"><tr><th></th><th>${esc(A.prof.name)}</th><th>${esc(B.prof.name)}</th></tr>
  ${rows.map(([n,g,f,low])=>{const x=g(sa),y=g(sb);const better=x==null||y==null||x===y?0:((x>y)!==!!low?1:2);return`<tr><td>${n}</td><td class="${better===1?'w':''}">${f(x)}</td><td class="${better===2?'w':''}">${f(y)}</td></tr>`}).join('')}</table></div></div></div>`;
  /* Radar relativo: cada eixo vai de 0 ao máximo do par (+20%). Percentis reais exigem dados globais (fase seguinte). */
  const ax=[['Vitórias',x=>(x.wr||0)*100],['KDA',x=>x.kda],['Kills',x=>x.k],['Assistências',x=>x.a],['Souls',x=>x.nw],['Consistência',x=>x.consistency||0]];
  chart(document.getElementById('c1'),{
    tooltip:{},legend:{data:[A.prof.name,B.prof.name],textStyle:{color:css('--mut')},bottom:0},
    radar:{indicator:ax.map(([n,g])=>({name:n,max:Math.max(g(sa),g(sb),1)*1.2})),axisName:{color:css('--mut')},splitLine:{lineStyle:{color:css('--line')}},splitArea:{show:false},axisLine:{lineStyle:{color:css('--line')}}},
    series:[{type:'radar',data:[{name:A.prof.name,value:ax.map(([,g])=>+g(sa).toFixed(2)),itemStyle:{color:'#7c3aed'},areaStyle:{opacity:.25}},{name:B.prof.name,value:ax.map(([,g])=>+g(sb).toFixed(2)),itemStyle:{color:css('--ac')},areaStyle:{opacity:.25}}]}]});
}

async function matchPage(id){
  setNav('dl');const my=tok;
  $.innerHTML='<div class="load">A carregar a partida…</div>';
  let M,H,I,P;
  try{
    M=await DL.match(id);
    [H,I,P]=await Promise.all([DL.heroes(),DL.items(),DL.profiles(M.players.map(p=>p.id).filter(Boolean))]);
  }catch(e){home(errBox(e));return}
  disposeCharts();
  const raw=`<details class="raw"><summary>Dados brutos da API (para depurar)</summary><pre>${esc(JSON.stringify(GA.raw.match,null,2).slice(0,6000))}</pre></details>`;
  if(!M.players.length){$.innerHTML=`<span class="crumb" onclick="history.back()">← Voltar</span><div class="err"><b>Partida sem jogadores</b>A API não devolveu os jogadores da partida ${esc(id)}. Pode ainda não estar disponível, ou o formato mudou (vê os dados brutos).</div>${raw}`;return}
  const name=p=>(P[p.id]&&P[p.id].name)||('Jogador '+p.id);
  const teams=[0,1].map(t=>M.players.filter(p=>p.team===t));
  const other=M.players.filter(p=>p.team!==0&&p.team!==1);
  if(other.length)teams[0]=teams[0].concat(other);
  const tname=t=>'Equipa '+(t+1);
  const tot=t=>teams[t].reduce((a,p)=>({k:a.k+p.k,d:a.d+p.d,a:a.a+p.a,nw:a.nw+p.nw}),{k:0,d:0,a:0,nw:0});
  const hasDmg=M.players.some(p=>p.dmg!=null);
  const table=t=>`<div class="panel ${M.win===t?'winner':''}"><h2>${tname(t)}${M.win===t?' <span class="w">· Vitória</span>':M.win!=null?' <span class="u">· Derrota</span>':''}</h2><div class="tbw"><table class="t">
    <tr><th>Herói</th><th>Jogador</th><th>Nota</th><th>K / D / A</th><th>KDA</th><th>Souls</th><th>LH / DN</th>${hasDmg?'<th>Dano</th><th>Cura</th>':''}</tr>
    ${teams[t].map(p=>`<tr><td>${heroCell(H,p.hero)}</td><td>${p.id?`<a href="#dl/${esc(p.id)}">${esc(name(p))}</a><span class="pnf" data-pid="${esc(p.id)}"></span>`:'Anónimo'}</td><td class="gc">${gradeB(p.grade,p.pos,M.players.length)}</td><td>${p.k} / ${p.d} / ${p.a}</td><td>${f2(S.kda(p.k,p.d,p.a))}</td><td>${souls(p.nw)}</td><td>${p.lh} / ${p.dn}</td>${hasDmg?`<td>${p.dmg==null?'–':souls(p.dmg)}</td><td>${p.heal==null?'–':souls(p.heal)}</td>`:''}</tr>`).join('')}
    <tr class="tot"><td colspan="3">Total</td><td>${tot(t).k} / ${tot(t).d} / ${tot(t).a}</td><td>${f2(S.kda(tot(t).k,tot(t).d,tot(t).a))}</td><td>${souls(tot(t).nw)}</td><td colspan="${hasDmg?3:1}"></td></tr></table></div></div>`;
  const lead=DL.leadSeries(M.players),hasSeries=M.players.some(p=>p.series.length>1);
  $.innerHTML=`<span class="crumb" onclick="history.back()">← Voltar</span>
  <div class="phead"><div><h1>Partida ${esc(id)}</h1><div class="meta">${M.win!=null?esc(tname(M.win))+' venceu · ':''}${dur(M.dur)} · ${day(M.t)}</div></div></div>
  <p class="hint" id="frl"></p>
  ${table(0)}${table(1)}
  ${hasSeries?`<div class="panel"><h2>Vantagem de souls (${tname(0)} − ${tname(1)})</h2><div class="ch" id="c1"></div></div>
  <div class="cols"><div class="panel"><h2>Souls por jogador</h2><div class="ch" id="c2"></div></div>
  ${hasDmg?`<div class="panel"><h2>Dano por jogador</h2><div class="ch" id="c3"></div></div>`:'<div></div>'}</div>`:'<div class="note">A API não trouxe a evolução da partida (souls ao longo do tempo) para esta partida.</div>'}
  <div class="panel"><h2>Builds finais</h2>${M.players.map(p=>`<details class="bld"><summary>${heroCell(H,p.hero)} <span class="u">${esc(name(p))}</span></summary><div class="its">${p.items.length?p.items.map(i=>`<span class="it">${esc(I[i]||('Item #'+i))}</span>`).join(''):'<span class="u">Sem itens na resposta da API.</span>'}</div></details>`).join('')}</div>
  ${raw}`;
  if(GA.friends)GA.friends(M.players,{}).then(fr=>{
    if(my!==tok)return;
    document.querySelectorAll('.pnf[data-pid]').forEach(el=>{el.innerHTML=GA.friendIcon(fr,el.dataset.pid,x=>P[x]&&P[x].name)});
    const l=document.getElementById('frl');if(l)l.innerHTML=GA.friendLegend(fr);
  }).catch(()=>{});
  if(hasSeries){
    const mm=t=>Math.round(t/60);
    chart(document.getElementById('c1'),{
      grid:{left:50,right:14,top:14,bottom:28},tooltip:{trigger:'axis',valueFormatter:v=>souls(v)},
      xAxis:Object.assign({type:'category',data:lead.map(x=>mm(x.t)+' min'),boundaryGap:false},axis()),
      yAxis:Object.assign({type:'value'},axis()),
      visualMap:{show:false,pieces:[{lt:0,color:css('--ac')},{gte:0,color:'#7c3aed'}]},
      series:[{type:'line',data:lead.map(x=>x.lead),showSymbol:false,areaStyle:{opacity:.18},markLine:{silent:true,symbol:'none',data:[{yAxis:0}],lineStyle:{color:css('--mut')}}}]});
    chart(document.getElementById('c2'),{
      grid:{left:50,right:14,top:14,bottom:28},tooltip:{trigger:'axis',valueFormatter:v=>souls(v)},
      xAxis:Object.assign({type:'category',data:M.players.reduce((b,p)=>p.series.length>b.length?p.series:b,[]).map(s=>mm(s.t)+' min'),boundaryGap:false},axis()),
      yAxis:Object.assign({type:'value'},axis()),
      series:M.players.map(p=>({name:heroName(H,p.hero)+' · '+name(p),type:'line',showSymbol:false,data:p.series.map(s=>s.nw),lineStyle:{width:2,type:p.team===1?'dashed':'solid'}}))});
    if(hasDmg){
      const ps=M.players.slice().sort((a,b)=>(a.dmg||0)-(b.dmg||0));
      chart(document.getElementById('c3'),{
        grid:{left:120,right:30,top:10,bottom:24},tooltip:{trigger:'axis',axisPointer:{type:'shadow'},valueFormatter:v=>souls(v)},
        xAxis:Object.assign({type:'value'},axis()),
        yAxis:Object.assign({type:'category',data:ps.map(p=>heroName(H,p.hero))},axis(),{splitLine:{show:false}}),
        series:[{type:'bar',data:ps.map(p=>({value:p.dmg||0,itemStyle:{color:p.team===1?css('--ac'):'#7c3aed'}}))}]});
    }
  }
}

/* ---------- em direto ---------- */
let timer=null,dtimer=null,sctl=null,tok=0;
const stopTimer=()=>{if(timer){clearInterval(timer);timer=null}if(dtimer){clearInterval(dtimer);dtimer=null}if(sctl){sctl.abort();sctl=null}};
const liveCache={},nameCache={};
const clock=()=>new Date().toLocaleTimeString('pt-PT');
const elapsed=m=>m.dur||(m.t?Math.max(0,(Date.now()-m.t)/1000):0);
const lbl=v=>DL.badge(v)||'–';
const hicon=(H,p)=>H[p.hero]&&img(H[p.hero].icon)?`<img src="${esc(img(H[p.hero].icon))}" alt="" title="${esc(H[p.hero].name)}" loading="lazy">`:`<span class="hh" title="Herói #${esc(p.hero)}">?</span>`;
const DELAY='Os dados das partidas públicas chegam com cerca de 1–2 minutos de atraso (limite da Valve).';

function liveCard(m,H){
  const tot=(m.nw0||0)+(m.nw1||0),p0=tot?Math.round(m.nw0/tot*100):50;
  const team=t=>m.players.filter(p=>(p.team===1?1:0)===t).map(p=>hicon(H,p)).join('');
  return`<a class="lcard" href="#dl/live/${esc(m.id)}">
    <div class="lh"><b>Partida ${esc(m.id)}</b>${modeBadge(m.mk)}<span class="u">${dur(elapsed(m))}${m.spectators!=null?' · '+esc(m.spectators)+' a ver':''}</span></div>
    <div class="bar2"><i style="width:${p0}%"></i></div>
    <div class="lsum"><span>${souls(m.nw0)}</span><span class="u">${m.badge0!=null||m.badge1!=null?esc(lbl(m.badge0)+' vs '+lbl(m.badge1)):''}</span><span>${souls(m.nw1)}</span></div>
    <div class="heroes"><span class="tm">${team(0)}</span><span class="tm">${team(1)}</span></div></a>`;
}

async function liveList(){
  setNav('live');
  const my=tok;let ids=[];
  $.innerHTML=`<h1>Partidas em direto</h1><p class="mut">${DELAY}</p>
  <form class="search" id="lf"><input type="text" id="lq" placeholder="Filtrar por jogador (Steam ID ou link do perfil) — vazio mostra as principais" autocomplete="off" aria-label="Filtrar por jogador"><button>Procurar</button></form>
  <form class="search" id="lid"><input type="text" id="lidq" placeholder="ID da partida (canto inferior direito do jogo, 'PARTIDA: …')" autocomplete="off" aria-label="ID da partida"><button>Abrir partida</button></form>
  <div class="mpills" id="lmodes" role="group" aria-label="Modo de jogo"></div>
  <p class="hint" id="lst"></p><div id="lres" class="lgrid"><div class="load">A carregar…</div></div>`;
  let all=[],HH={},lm=lsGet('ga_lmode','all');
  const render=()=>{
    const keys=[...new Set(all.map(m=>m.mk))].filter(k=>k!=='?');
    if(lm!=='all'&&!keys.includes(lm))lm='all';
    const box=document.getElementById('lmodes');
    box.innerHTML=keys.length?`<span class="u">Modo</span><button type="button" class="mp${lm==='all'?' on':''}" data-k="all">Todos <small>${all.length}</small></button>`+keys.map(k=>`<button type="button" class="mp${lm===k?' on':''}" data-k="${k}">${esc(mlabel(k))} <small>${all.filter(m=>m.mk===k).length}</small></button>`).join(''):'';
    box.querySelectorAll('.mp').forEach(b=>b.onclick=()=>{lm=b.dataset.k;lsSet('ga_lmode',lm);render()});
    const ms=lm==='all'?all:all.filter(m=>m.mk===lm);
    document.getElementById('lres').innerHTML=ms.length?ms.slice(0,30).map(m=>liveCard(m,HH)).join(''):`<div class="note">Nenhuma partida${lm!=='all'?' em '+esc(mlabel(lm)):' em direto'}${ids.length?' para esse jogador':''} neste momento.${ids.length?'<br><br>A API só lista parte das partidas a decorrer, por isso a tua pode não aparecer mesmo estando a jogar. <a class="btn" href="#dl/manual"><b>Usar a Equipa manual</b></a>':''}</div>`;
    document.getElementById('lst').textContent=`${ms.length} partidas${lm!=='all'?' em '+mlabel(lm):''} · atualizado às ${clock()} · atualiza sozinho a cada 20 s`+(GA.assetErr?' · sem imagens dos heróis ('+GA.assetErr+')':'');
  };
  const refresh=async()=>{
    try{
      const [ms,H]=await Promise.all([DL.active(ids),DL.heroes()]);
      if(my!==tok)return;
      ms.forEach(m=>{liveCache[m.id]=m});
      ms.sort((a,b)=>(b.spectators||0)-(a.spectators||0)||((b.nw0||0)+(b.nw1||0))-((a.nw0||0)+(a.nw1||0)));
      all=ms;HH=H;render();
    }catch(e){if(my===tok)document.getElementById('lres').innerHTML=errBox(e)}
  };
  document.getElementById('lf').onsubmit=e=>{
    e.preventDefault();
    const v=document.getElementById('lq').value.trim(),p=DL.parseId(v);
    if(v&&!p.id){document.getElementById('lres').innerHTML=`<div class="err"><b>Usa um Steam ID</b>Aqui o filtro aceita SteamID64, ID da conta, [U:1:n] ou link steamcommunity.com/profiles/…</div>`;return}
    ids=p.id?[p.id]:[];refresh();
  };
  document.getElementById('lid').onsubmit=e=>{e.preventDefault();const v=document.getElementById('lidq').value.replace(/\D/g,'');if(v)location.hash='#dl/live/'+v};
  refresh();
  timer=setInterval(()=>{if(!document.hidden)refresh()},20000);
}

async function liveDetail(id){
  setNav('live');
  const my=tok,pts=[],st={players:{},n:0,raw:[],status:'a ligar…',err:''};
  let H={},done=false,lastM=null,dirty=false,extras=false,startT=0;
  $.innerHTML=`<span class="crumb" onclick="location.hash='#dl/live'">← Partidas em direto</span><div id="ld"><div class="load">A carregar a partida…</div></div><div id="lextra"></div>`;

  const kdaOf=p=>{const v=Object.values(st.players);return v.find(x=>x.id&&p.id&&x.id===p.id)||v.find(x=>x.hero!=null&&x.hero===p.hero)||null};
  const nm=(p,s)=>(p.id&&nameCache[p.id])||(s&&s.name)||(p.id?('Jogador '+p.id):'Anónimo');
  function drawTeams(m){
    const el=document.getElementById('lteams');if(!el)return;
    const has=Object.keys(st.players).length>0;
    const team=k=>m.players.filter(p=>(p.team===1?1:0)===k);
    const tbl=k=>`<div class="panel"><h2>Equipa ${k+1} <span class="u">· ${souls(k?m.nw1:m.nw0)} souls${(k?m.badge1:m.badge0)!=null?' · '+esc(lbl(k?m.badge1:m.badge0)):''}</span></h2><div class="tbw"><table class="t">
      <tr><th>Herói</th><th>Jogador</th>${has?'<th>K / D / A</th><th>KDA</th><th>Souls</th><th>Dano</th>':''}</tr>
      ${team(k).map(p=>{const s=has?kdaOf(p):null;return`<tr><td>${heroCell(H,p.hero)}</td><td>${p.id?`<a href="#dl/${esc(p.id)}">${esc(nm(p,s))}</a>`:esc(nm(p,s))}${p.id&&st.fr?GA.friendIcon(st.fr,p.id,x=>nameCache[x]):''}</td>${has?(s&&s.k!=null?`<td>${s.k} / ${s.d??0} / ${s.a??0}</td><td>${f2(S.kda(s.k,s.d??0,s.a??0))}</td><td>${souls(s.nw)}</td><td>${s.dmg==null?'–':souls(s.dmg)}</td>`:'<td class="u">–</td><td class="u">–</td><td class="u">–</td><td class="u">–</td>'):''}</tr>`}).join('')}</table></div></div>`;
    el.innerHTML=`${st.fr&&st.fr.groups?`<p class="hint">${GA.friendLegend(st.fr)}</p>`:''}<div class="cols">${tbl(0)}${tbl(1)}</div>`;
    const ks=document.getElementById('lks');
    if(ks)ks.innerHTML=`K/D/A em direto: ${esc(st.status)}${st.err?' ('+esc(st.err)+')':''}${st.n?' · '+st.n+' mensagens':''} ${st.err||/terminada|fechada/.test(st.status)?'<button class="ghost" id="lretry" type="button">Tentar de novo</button>':''}`;
    const rb=document.getElementById('lretry');if(rb)rb.onclick=()=>{sctl=null;st.err='';st.status='a ligar…';startStream()};
    const pre=document.getElementById('lraw');if(pre)pre.textContent=st.n+' mensagens recebidas\n\n'+st.raw.join('\n\n');
  }
  function startStream(){
    if(sctl)return;
    sctl=new AbortController();
    DL.liveEvents(id,{signal:sctl.signal,
      onStatus:s=>{st.status=s;dirty=true},
      onRaw:(n,d)=>{st.n++;if(st.raw.length<4)st.raw.push((n?n+': ':'')+d.slice(0,1500));dirty=true},
      onRecord:r=>{const cur=st.players[r.key]||{};for(const k in r)if(r[k]!=null)cur[k]=r[k];st.players[r.key]=cur;dirty=true}
    }).catch(e=>{if(e&&e.name==='AbortError')return;st.err=e.status?('HTTP '+e.status):'sem ligação';st.status='indisponível';dirty=true});
    if(!dtimer)dtimer=setInterval(()=>{if(dirty&&lastM){dirty=false;drawTeams(lastM)}},2000);
  }

  const refresh=async()=>{
    try{
      const known=liveCache[id],ids=known?known.players.map(p=>p.id).filter(Boolean).slice(0,1):[];
      const [ms,h]=await Promise.all([DL.active(ids),DL.heroes()]);
      if(my!==tok)return;
      H=h;
      let m=ms.find(x=>String(x.id)===String(id));
      const box=document.getElementById('ld');
      if(!m){
        /* Fora da lista da API: tenta montar a partida só com a transmissão (pelo ID). */
        startStream();
        const rec=Object.values(st.players).filter(x=>x.hero!=null);
        if(rec.length>=2){
          const sum=k=>rec.filter(x=>(x.team===1?1:0)===k).reduce((a,x)=>a+(x.nw||0),0);
          m={id,t:lastM?lastM.t:(startT||Date.now()),dur:null,nw0:sum(0),nw1:sum(1),badge0:null,badge1:null,spectators:null,mode:null,mk:'?',
            players:rec.map(x=>({id:x.id,hero:x.hero,team:x.team}))};
          if(!startT)startT=Date.now();
        }else{
          box.innerHTML=`<div class="err"><b>A procurar a partida ${esc(id)}…</b>Não está na lista da API; a tentar ler a transmissão diretamente.${st.err==='HTTP 404'?'<br><b>A API não tem esta partida (404).</b> Não há dados para mostrar aqui.':''}<br><span class="u">Estado: ${esc(st.status)}${st.err?' ('+esc(st.err)+')':''}${st.n?' · '+st.n+' mensagens':''}</span><br>Podes usar a <a href="#dl/manual"><b>Equipa manual</b></a> para escolher os heróis à mão.<details class="raw"><summary>Mensagens da transmissão (para depurar)</summary><pre>${esc(st.raw.join('\n\n'))}</pre></details></div>`;
          return;
        }
      }
      liveCache[m.id]=m;lastM=m;
      const need=m.players.map(p=>p.id).filter(i=>i&&!nameCache[i]);
      if(need.length){const pr=await DL.profiles(need);if(my!==tok)return;Object.values(pr).forEach(x=>{if(x)nameCache[x.id]=x.name})}
      const t=elapsed(m),lead=(m.nw0!=null&&m.nw1!=null)?m.nw0-m.nw1:null;
      if(lead!=null)pts.push({t,lead,n0:m.nw0,n1:m.nw1});
      box.innerHTML=`<div class="phead"><div><h1>Partida ${esc(m.id)} <span class="rank live">em direto</span>${modeBadge(m.mk)}</h1>
        <div class="meta">${dur(t)}${m.spectators!=null?' · '+esc(m.spectators)+' a ver':''} · atualizado às ${clock()}</div></div></div>
        <p class="hint">${DELAY} K/D/A, souls e dano por jogador vêm da transmissão da partida e podem demorar alguns segundos a aparecer.</p>
        <p class="hint" id="lks"></p>
        <div class="stats"><div class="stat"><b>${lead==null?'–':(lead>0?'+':'')+souls(lead)}</b><span>vantagem de souls da equipa 1</span></div>
        <div class="stat"><b>${souls(m.nw0)} / ${souls(m.nw1)}</b><span>souls equipa 1 / 2</span></div></div>
        <div id="lteams"></div>
        ${pts.length>1?`<div class="panel"><h2>Souls das duas equipas desde que abriste a página</h2><div class="ch" id="lc"></div></div>`:'<div class="note">O gráfico aparece quando houver mais de uma leitura (atualiza a cada 15 s).</div>'}
        <details class="raw"><summary>Mensagens da transmissão (para depurar)</summary><pre id="lraw"></pre></details>`;
      drawTeams(m);
      if(!st.frStarted&&GA.friends&&m.players.some(p=>p.id)){st.frStarted=true;GA.friends(m.players,{}).then(fr=>{if(my===tok){st.fr=fr;if(lastM)drawTeams(lastM)}}).catch(()=>{})}
      if(pts.length>1){
        chart(document.getElementById('lc'),{
          grid:{left:56,right:14,top:34,bottom:28},tooltip:{trigger:'axis',valueFormatter:v=>souls(v)},
          legend:{top:0,textStyle:{color:css('--mut')},data:['Equipa 1','Equipa 2']},
          xAxis:Object.assign({type:'category',data:pts.map(x=>dur(x.t)),boundaryGap:false},axis()),
          yAxis:Object.assign({type:'value',scale:true,axisLabel:{color:css('--mut'),formatter:v=>souls(v)}},{axisLine:axis().axisLine,splitLine:axis().splitLine}),
          series:[
            {name:'Equipa 1',type:'line',data:pts.map(x=>x.n0),showSymbol:pts.length<25,itemStyle:{color:'#7c3aed'},lineStyle:{color:'#7c3aed',width:2.5}},
            {name:'Equipa 2',type:'line',data:pts.map(x=>x.n1),showSymbol:pts.length<25,itemStyle:{color:'#e8590c'},lineStyle:{color:'#e8590c',width:2.5}}]});
      }
      startStream();
      if(!extras&&GA.liveExtras){extras=true;GA.liveExtras({id,getM:()=>lastM,H:()=>H,names:nameCache,el:document.getElementById('lextra'),alive:()=>my===tok})}
    }catch(e){if(my===tok)document.getElementById('ld').innerHTML=errBox(e)}
  };
  await refresh();
  if(my===tok&&!done)timer=setInterval(()=>{if(!document.hidden){disposeCharts();refresh()}},15000);
}

function comparar(){
  setNav('cmp');
  const me=myId();
  $.innerHTML=`<h1>Comparar jogadores</h1><p class="mut">Põe dois jogadores lado a lado: vitórias, KDA, souls e heróis mais jogados.</p>
  <form class="panel cmpf" id="cf"><label>Jogador A<input type="text" id="ca" value="${me||''}" placeholder="Steam ID ou link do perfil" autocomplete="off"></label><label>Jogador B<input type="text" id="cb" placeholder="Steam ID ou link do perfil" autocomplete="off"></label><button>Comparar</button></form>
  <div id="cr"></div>`;
  document.getElementById('cf').onsubmit=ev=>{
    ev.preventDefault();
    const a=DL.parseId(document.getElementById('ca').value),b=DL.parseId(document.getElementById('cb').value);
    if(a.id&&b.id){location.hash='#dl/compare/'+a.id+'/'+b.id;return}
    document.getElementById('cr').innerHTML='<div class="err"><b>IDs em falta</b>Preenche os dois jogadores com o SteamID64, o ID da conta ou o link steamcommunity.com/profiles/…</div>';
  };
}
function soon(){setNav('cs2');$.innerHTML=`<h1>CS2</h1><div class="soon">Em breve: perfil e histórico por Steam ID, e análise de demos com o visualizador que já tens em <a href="index.html#cs2">Revisão de partidas</a>.</div>`}

function route(){
  stopTimer();tok++;
  document.body.classList.remove('prof');
  $.onclick=null;$.onkeydown=null;
  disposeCharts();
  const p=location.hash.slice(1).split('/').filter(Boolean).map(decodeURIComponent);
  for(const h of (GA.routes||[])){const r=h(p);if(r)return r}
  if(p[0]==='cs2')return soon();
  if(p[0]==='dl'&&p[1]==='comparar')return comparar();
  if(p[0]==='dl'&&p[1]==='compare'&&p[2]&&p[3])return compare(p[2],p[3]);
  if(p[0]==='dl'&&p[1]==='live')return p[2]?liveDetail(p[2]):liveList();
  if(p[0]==='dl'&&p[1]==='match'&&p[2])return matchPage(p[2]);
  if(p[0]==='dl'&&p[1]==='items')return itemsPage(p[2]||myId());
  if(p[0]==='dl'&&p[1])return profile(p[1]);
  home();
}
addEventListener('hashchange',route);
GA.ui={$,esc,img,f1,f2,pct,dur,souls,day,css,chart,axis,errBox,heroCell,setNav,tok:()=>tok};
if(document.readyState==='complete')route();else addEventListener('load',route);
})();
