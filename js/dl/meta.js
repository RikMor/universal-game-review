/* Separador "Meta": heróis mais jogados, itens mais comprados e página de cada herói
   (itens recomendados, com escolha dos heróis inimigos e código de build). */
(function(){
'use strict';
const GA=window.GA=window.GA||{};
GA.routes=GA.routes||[];
GA.routes.push(p=>{
  if(p[0]==='dl'&&p[1]==='manual')return manual();
  if(p[0]!=='dl'||p[1]!=='meta')return;
  if(p[2]==='items')return items();
  if(p[2]&&/^\d+$/.test(p[2]))return heroPage(Number(p[2]));
  return heroes();
});
const DL=()=>GA.deadlock,U=()=>GA.ui,R=()=>GA.rec;
const tabs=on=>`<div class="tabs"><a class="${on==='h'?'on':''}" href="#dl/meta">Heróis</a><a class="${on==='i'?'on':''}" href="#dl/meta/items">Itens</a></div>`;

function sortable(rows,cols,state,redraw){
  /* cols: [{k,label,get,fmt}] */
  const s=state;
  const sorted=rows.slice().sort((a,b)=>{const x=cols.find(c=>c.k===s.k).get(a),y=cols.find(c=>c.k===s.k).get(b);return (s.dir==='asc'?1:-1)*((x>y)-(x<y))});
  return{sorted,head:cols.map(c=>`<th class="srt ${c.k===s.k?'on':''}" data-k="${c.k}" tabindex="0">${c.label}${c.k===s.k?(s.dir==='asc'?' ▲':' ▼'):''}</th>`).join('')};
}
function wireSort(root,state,redraw){
  root.querySelectorAll('th.srt').forEach(th=>{
    const go=()=>{const k=th.dataset.k;if(state.k===k)state.dir=state.dir==='asc'?'desc':'asc';else{state.k=k;state.dir='desc'}redraw()};
    th.onclick=go;th.onkeydown=e=>{if(e.key==='Enter')go()};
  });
}

async function heroes(){
  const u=U(),my=u.tok();
  u.setNav('meta');
  u.$.innerHTML=`<h1>Meta do Deadlock</h1>${tabs('h')}<div class="tools" id="mf"></div><div id="mb"><div class="load">A carregar…</div></div>`;
  const state={k:'m',dir:'desc'};
  const draw=async f=>{
    const box=document.getElementById('mb');
    box.innerHTML='<div class="load">A carregar…</div>';
    let rows,H;
    try{[rows,H]=await Promise.all([DL().heroStats(f),DL().heroes()])}catch(e){if(my===u.tok())box.innerHTML=u.errBox(e);return}
    if(my!==u.tok())return;
    if(!rows.length){box.innerHTML='<div class="note">Sem dados com estes filtros.</div>';return}
    const tot=rows.reduce((a,r)=>a+r.m,0)/12;
    const data=rows.map(r=>({...r,wr:r.w/r.m,pick:r.m/tot,name:R().hname(H,r.hero)}));
    const cols=[{k:'name',label:'Herói',get:r=>r.name},{k:'pick',label:'Presença',get:r=>r.pick},{k:'wr',label:'Vitórias',get:r=>r.wr},{k:'m',label:'Partidas',get:r=>r.m}];
    const paint=()=>{
      const {sorted,head}=sortable(data,cols,state);
      box.innerHTML=`<div class="panel"><h2>Presença e taxa de vitórias</h2><div class="ch" id="c1"></div></div>
        <div class="panel"><div class="tbw"><table class="t"><tr>${head}</tr>
        ${sorted.map(r=>`<tr class="clk" data-id="${r.hero}"><td>${u.heroCell(H,r.hero)}</td><td>${u.pct(r.pick)}</td><td>${u.pct(r.wr)}</td><td>${r.m.toLocaleString('pt-PT')}</td></tr>`).join('')}</table></div></div>
        <p class="hint">Presença = percentagem das partidas em que o herói aparece. Clica num herói para ver os itens.</p>`;
      wireSort(box,state,paint);
      box.querySelectorAll('tr.clk').forEach(tr=>{const go=()=>location.hash='#dl/meta/'+tr.dataset.id;tr.onclick=go});
      u.chart(document.getElementById('c1'),{
        grid:{left:46,right:16,top:14,bottom:36},
        tooltip:{formatter:q=>`${u.esc(q.data[2])}<br>Presença ${(q.data[0]*100).toFixed(0)}% · Vitórias ${(q.data[1]*100).toFixed(1)}%`},
        xAxis:Object.assign({type:'value',name:'Presença',nameLocation:'middle',nameGap:24,axisLabel:{color:u.css('--mut'),formatter:v=>Math.round(v*100)+'%'}},{axisLine:{lineStyle:{color:u.css('--line')}},splitLine:{lineStyle:{color:u.css('--line')}}}),
        yAxis:Object.assign({type:'value',scale:true,axisLabel:{color:u.css('--mut'),formatter:v=>Math.round(v*100)+'%'}},{axisLine:{lineStyle:{color:u.css('--line')}},splitLine:{lineStyle:{color:u.css('--line')}}}),
        series:[{type:'scatter',symbolSize:11,itemStyle:{color:'#7c3aed'},data:data.map(r=>[r.pick,r.wr,r.name])}]});
    };
    paint();
  };
  R().filterBar(document.getElementById('mf'),draw);
  draw(R().getFilters());
}

async function items(){
  const u=U(),my=u.tok();
  u.setNav('meta');
  u.$.innerHTML=`<h1>Meta do Deadlock</h1>${tabs('i')}<div class="tools" id="mf"></div><div id="mb"><div class="load">A carregar…</div></div>`;
  const state={k:'m',dir:'desc'};
  const draw=async f=>{
    const box=document.getElementById('mb');
    box.innerHTML='<div class="load">A carregar…</div>';
    let rows,I;
    try{[rows,I]=await Promise.all([DL().itemStats(null,null,f),DL().items()])}catch(e){if(my===u.tok())box.innerHTML=u.errBox(e);return}
    if(my!==u.tok())return;
    const mx=Math.max(0,...rows.map(r=>r.m)),minM=Math.max(200,mx*0.005);
    const data=rows.filter(r=>r.m>=minM).map(r=>({...r,wr:r.w/r.m,name:I[r.item]||('Item #'+r.item),tt:r.t==null?-1:r.t}));
    if(!data.length){box.innerHTML='<div class="note">Sem dados com estes filtros.</div>';return}
    const cols=[{k:'name',label:'Item',get:r=>r.name},{k:'wr',label:'Vitórias',get:r=>r.wr},{k:'m',label:'Partidas',get:r=>r.m},{k:'tt',label:'Compra',get:r=>r.tt}];
    const paint=()=>{
      const {sorted,head}=sortable(data,cols,state);
      box.innerHTML=`<div class="panel"><div class="tbw"><table class="t"><tr>${head}</tr>
        ${sorted.slice(0,80).map(r=>`<tr><td>${u.esc(r.name)}</td><td>${u.pct(r.wr)}</td><td>${r.m.toLocaleString('pt-PT')}</td><td>${R().mmss(r.t)}</td></tr>`).join('')}</table></div></div>
        <p class="hint">Itens comprados mais tarde tendem a ter mais vitórias (quem compra já está a ganhar), por isso compara itens de preço parecido. Mostra os 80 primeiros da ordenação.</p>`;
      wireSort(box,state,paint);
    };
    paint();
  };
  R().filterBar(document.getElementById('mf'),draw);
  draw(R().getFilters());
}

/* ---------- Equipa manual: marcas os 6 da tua equipa e os 6 inimigos, sem precisar da API ao vivo ---------- */
async function manual(){
  const u=U(),my=u.tok();
  u.setNav('manual');
  u.$.innerHTML=`<h1>Equipa manual</h1><p class="mut">Escolhe os heróis da tua equipa (o primeiro és tu) e os da equipa inimiga. Os itens recomendados são calculados contra os inimigos escolhidos. Fica guardado neste navegador.</p><div id="mn"><div class="load">A carregar…</div></div>`;
  let H;
  try{H=await DL().heroes()}catch(e){u.$.innerHTML=u.errBox(e);return}
  if(my!==u.tok())return;
  const KEY='ga_manual',norm=a=>Array.from({length:6},(_,i)=>String((a&&a[i])||''));
  let S={a:norm(),b:norm()};
  try{const j=JSON.parse(localStorage.getItem(KEY));if(j)S={a:norm(j.a),b:norm(j.b)}}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
  const ids=Object.keys(H).map(Number).sort((a,b)=>R().hname(H,a).localeCompare(R().hname(H,b)));
  const used=()=>new Set([...S.a,...S.b].filter(Boolean));
  const opts=(cur)=>{const us=used();return`<option value="">— escolher herói —</option>`+ids.map(h=>`<option value="${h}" ${String(h)===cur?'selected':''} ${us.has(String(h))&&String(h)!==cur?'disabled':''}>${u.esc(R().hname(H,h))}</option>`).join('')};
  const col=(t,title,color)=>`<div class="panel"><h2 style="color:${color}">${title}</h2>${S[t].map((c,i)=>`<div class="tools"><label>${t==='a'?(i===0?'Eu':'Aliado '+(i+1)):'Inimigo '+(i+1)}<select data-t="${t}" data-i="${i}">${opts(c)}</select></label></div>`).join('')}</div>`;
  document.getElementById('mn').innerHTML=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px"><div id="ma"></div><div id="mb"></div></div>
    <div class="tools"><button class="ghost" id="mclr" type="button">Limpar tudo</button></div>
    <div class="panel"><h2>Itens recomendados</h2><div class="tools"><div id="mf" class="row"></div></div><div id="mr" class="note">Escolhe o teu herói (primeira caixa, "Eu") para ver os itens.</div></div>`;
  let seq=0;
  const run=()=>{
    const box=document.getElementById('mr');
    if(!S.a[0]){box.className='note';box.innerHTML='Escolhe o teu herói (primeira caixa, "Eu") para ver os itens.';return}
    box.className='';
    const s=++seq;
    R().renderRec(box,{heroId:Number(S.a[0]),enemies:S.b.filter(Boolean).map(Number),filters:R().getFilters(),H,alive:()=>my===u.tok()&&s===seq});
  };
  const paint=()=>{
    document.getElementById('ma').innerHTML=col('a','A minha equipa','#7c3aed');
    document.getElementById('mb').innerHTML=col('b','Equipa inimiga','#e8590c');
    document.querySelectorAll('#mn select[data-t]').forEach(sel=>sel.onchange=()=>{
      S[sel.dataset.t][Number(sel.dataset.i)]=sel.value;save();paint();run();
    });
  };
  document.getElementById('mclr').onclick=()=>{S={a:norm(),b:norm()};save();paint();run()};
  R().filterBar(document.getElementById('mf'),run);
  paint();run();
}

async function heroPage(id){
  const u=U(),my=u.tok();
  u.setNav('meta');
  u.$.innerHTML=`<span class="crumb" onclick="location.hash='#dl/meta'">← Meta</span><div id="hp"><div class="load">A carregar…</div></div>`;
  let H,rows;
  try{[H,rows]=await Promise.all([DL().heroes(),DL().heroStats(R().getFilters()).catch(()=>[])])}catch(e){u.$.innerHTML=u.errBox(e);return}
  if(my!==u.tok())return;
  const enemies=[];
  const hr=rows.find(r=>r.hero===id);
  const ids=Object.keys(H).map(Number).filter(h=>h!==id).sort((a,b)=>R().hname(H,a).localeCompare(R().hname(H,b)));
  document.getElementById('hp').innerHTML=`<div class="phead">${H[id]&&u.img(H[id].icon)?`<img class="av lg" src="${u.esc(u.img(H[id].icon))}" alt="">`:'<span class="av lg"></span>'}
    <div><h1>${u.esc(R().hname(H,id))}</h1><div class="meta">${hr?`${u.pct(hr.w/hr.m)} de vitórias · ${hr.m.toLocaleString('pt-PT')} partidas (com os filtros abaixo)`:''}</div></div></div>
    <div class="panel"><h2>Itens recomendados</h2>
      <div class="tools"><div id="hf" class="row"></div></div>
      <div class="tools"><label>Contra <select id="he"><option value="">Escolhe um herói inimigo…</option>${ids.map(h=>`<option value="${h}">${u.esc(R().hname(H,h))}</option>`).join('')}</select></label><div id="hc" class="chips"></div></div>
      <div id="hr"></div></div>`;
  let seq=0;
  const run=()=>{const s=++seq;R().renderRec(document.getElementById('hr'),{heroId:id,enemies:enemies.slice(),filters:R().getFilters(),H,alive:()=>my===u.tok()&&s===seq})};
  const chips=()=>{
    const c=document.getElementById('hc');
    c.innerHTML=enemies.map(e=>`<span class="chip x" data-e="${e}" tabindex="0" title="Remover">${u.esc(R().hname(H,e))} ✕</span>`).join('');
    c.querySelectorAll('.chip').forEach(ch=>{const go=()=>{enemies.splice(enemies.indexOf(Number(ch.dataset.e)),1);chips();run()};ch.onclick=go;ch.onkeydown=e=>{if(e.key==='Enter')go()}});
  };
  document.getElementById('he').onchange=e=>{
    const v=Number(e.target.value);e.target.value='';
    if(!v||enemies.includes(v)||enemies.length>=6)return;
    enemies.push(v);chips();run();
  };
  R().filterBar(document.getElementById('hf'),run);
  run();
}
})();
