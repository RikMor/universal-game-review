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
  /* a ordem das caixas é a lane: 1.º e 2.º em York, 3.º e 4.º em Broadway (meio), 5.º e 6.º em Greenwich */
  const LN=['York','Broadway','Greenwich'];
  const norm0=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const hn=h=>R().hname(H,h);
  const hicon=h=>H[h]&&u.img(H[h].icon)?`<img src="${u.esc(u.img(H[h].icon))}" alt="" loading="lazy">`:'<span class="cbp"></span>';
  /* caixa de escrita com sugestões: escreves e aparecem os heróis que combinam (sem os já escolhidos) */
  const col=(t,title,color)=>`<div class="panel"><h2 style="color:${color}">${title}</h2>${S[t].map((c,i)=>`<div class="tools slot"><label>${t==='a'?(i===0?'Eu':'Aliado '+(i+1)):'Inimigo '+(i+1)}<span class="lane l${i>>1}" title="Lane onde joga (dois heróis por lane)">${LN[i>>1]}</span><div class="cb" data-t="${t}" data-i="${i}">${c?hicon(c):''}<input type="text" class="cbi" autocomplete="off" spellcheck="false" placeholder="Escreve o nome do herói…" value="${c?u.esc(hn(c)):''}" aria-label="Herói"><button type="button" class="cbx" tabindex="-1" title="Limpar" aria-label="Limpar" ${c?'':'hidden'}>×</button><div class="cbl" role="listbox" hidden></div></div></label><button type="button" class="ghost cpb" data-t="${t}" data-i="${i}" ${c?'':'disabled'} title="Copiar o código da build deste herói contra a equipa contrária">Copiar build</button></div>`).join('')}</div>`;
  document.getElementById('mn').innerHTML=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start"><div id="ma"></div><div id="mb"></div></div><textarea id="mct" readonly aria-hidden="true" tabindex="-1" style="position:absolute;left:-9999px;top:0;width:1px;height:1px"></textarea>
    <div class="tools"><button class="ghost" id="mclr" type="button">Limpar tudo</button><label class="chk" title="Se desligares, a build (página e código copiado) fica só com T1 a T4"><input type="checkbox" id="msit"> Incluir separadores situacionais (um por inimigo) na build</label><label class="chk" title="Junta à build um separador com itens que limpam debuffs e silêncio (Debuff Remover, Unstoppable…), mesmo que as estatísticas não os escolham"><input type="checkbox" id="mdb"> Incluir itens para tirar debuffs/silêncio</label></div>
    <div class="panel"><h2>Itens recomendados</h2><p class="hint">Escolhe o campeão de que queres ver a build. Os inimigos são os da equipa contrária a esse campeão.</p><div class="tools"><label>Ver os itens de <select id="msel"></select></label><div id="mf" class="row"></div></div><div id="mr" class="note">Escolhe pelo menos um herói para ver os itens.</div></div>`;
  let seq=0,view=['a',0],sit=true;
  try{sit=localStorage.getItem('ga_sit')!=='0'}catch(e){}
  let db=false;
  try{db=localStorage.getItem('ga_db')==='1'}catch(e){}
  const filled=()=>[['a',S.a],['b',S.b]].flatMap(([t,arr])=>arr.map((h,i)=>h?[t,i,h]:null).filter(Boolean));
  const opp=t=>(t==='a'?S.b:S.a).filter(Boolean).map(Number);
  const slotName=(t,i)=>t==='a'?(i===0?'Eu':'Aliado '+(i+1)):'Inimigo '+(i+1);
  /* seletor: escolhes qual dos heróis da partida queres ver (os inimigos são a equipa contrária a ele) */
  const paintSel=()=>{
    const el=document.getElementById('msel');if(!el)return;
    const f=filled();
    if(!f.some(([t,i])=>t===view[0]&&i===view[1]))view=f.length?[f[0][0],f[0][1]]:['a',0];
    el.innerHTML=f.length?f.map(([t,i,h])=>`<option value="${t}${i}" ${t===view[0]&&i===view[1]?'selected':''}>${u.esc(hn(h))} — ${slotName(t,i)} · ${LN[i>>1]}</option>`).join(''):'<option>–</option>';
    el.disabled=!f.length;
    el.onchange=()=>{view=[el.value[0],Number(el.value.slice(1))];run()};
  };
  const run=()=>{
    const box=document.getElementById('mr');
    paintSel();
    if(!filled().length){box.className='note';box.innerHTML='Escolhe pelo menos um herói para ver os itens.';return}
    box.className='';
    const [t,i]=view,s=++seq;
    R().renderRec(box,{heroId:Number(S[t][i]),enemies:opp(t),filters:R().getFilters(),H,hideCode:true,noSituational:!sit,antiDebuff:db,alive:()=>my===u.tok()&&s===seq});
  };
  /* botão à frente de cada herói: copia o código da build desse herói contra a equipa contrária */
  const copyBuild=async b=>{
    const t=b.dataset.t,i=Number(b.dataset.i),h=Number(S[t][i]);if(!h)return;
    b.disabled=true;b.textContent='A calcular…';
    let ok=false,code='';
    try{
      const res=await R().compute({heroId:h,enemies:opp(t),filters:R().getFilters()});
      code=R().buildFrom(res,{heroId:h,H,noSituational:!sit,antiDebuff:db,utilIds:db?await R().utilIds():[]}).code;
      const ta=document.getElementById('mct');ta.value=code;
      ok=await R().copyText(code,ta);
    }catch(e){code=''}
    b.disabled=false;b.textContent=ok?'Copiado!':(code?'Copiar build':'Erro');
    if(!ok&&code)window.prompt('Não consegui copiar sozinho. Copia o código (Ctrl+C):',code);
    setTimeout(()=>{if(document.body.contains(b))b.textContent='Copiar build'},2200);
  };
  const paint=()=>{
    document.getElementById('ma').innerHTML=col('a','A minha equipa','#7c3aed');
    document.getElementById('mb').innerHTML=col('b','Equipa inimiga','#e8590c');
    document.querySelectorAll('#mn .cpb').forEach(b=>{b.onclick=()=>copyBuild(b)});
    document.querySelectorAll('#mn .cb').forEach(box=>{
      const t=box.dataset.t,i=Number(box.dataset.i),inp=box.querySelector('.cbi'),list=box.querySelector('.cbl'),clr=box.querySelector('.cbx');
      let act=-1,cur=[];
      const close=()=>{list.hidden=true;act=-1};
      const pick=h=>{
        S[t][i]=String(h);save();
        /* passa para a caixa de baixo da MESMA equipa; só quando essa equipa está cheia vai para a outra */
        let nx=null;
        for(let n=1;n<6&&!nx;n++){const k=(i+n)%6;if(!S[t][k])nx=[t,k]}
        if(!nx){const o=t==='a'?'b':'a',k=S[o].findIndex(x=>!x);if(k>=0)nx=[o,k]}
        paint();run();
        if(nx){const el=document.querySelector('#mn .cb[data-t="'+nx[0]+'"][data-i="'+nx[1]+'"] .cbi');if(el)el.focus()}
      };
      const show=(all)=>{
        const q=norm0(inp.value.trim()),us=used();
        cur=ids.filter(h=>!us.has(String(h))||String(h)===S[t][i]).filter(h=>all||!q||norm0(hn(h)).includes(q));
        if(!all&&q)cur.sort((x,y)=>(norm0(hn(y)).startsWith(q)-norm0(hn(x)).startsWith(q))||hn(x).localeCompare(hn(y)));
        act=cur.length&&!all&&q?0:-1;
        list.innerHTML=cur.length?cur.map((h,k)=>`<div class="cbo${k===act?' on':''}" role="option" data-h="${h}">${hicon(h)}<span>${u.esc(hn(h))}</span></div>`).join(''):'<div class="cbn">Nenhum herói com esse nome</div>';
        list.hidden=false;
      };
      const mark=()=>{[...list.querySelectorAll('.cbo')].forEach((el,k)=>el.classList.toggle('on',k===act));const el=list.querySelector('.cbo.on');if(el)el.scrollIntoView({block:'nearest'})};
      inp.onfocus=()=>{inp.select();show(!!S[t][i])};
      inp.oninput=()=>show(false);
      inp.onkeydown=e=>{
        if(e.key==='ArrowDown'){e.preventDefault();if(list.hidden)show(false);else{act=Math.min(cur.length-1,act+1);mark()}}
        else if(e.key==='ArrowUp'){e.preventDefault();act=Math.max(0,act-1);mark()}
        else if(e.key==='Enter'){e.preventDefault();const h=cur[act>=0?act:0];if(h!=null&&!list.hidden)pick(h)}
        /* Tab = Enter: escolhe o herói em destaque (só se escreveste algo) e passa à caixa seguinte; sem texto, o Tab anda normalmente */
        else if(e.key==='Tab'&&!e.shiftKey&&!list.hidden&&act>=0&&cur[act]!=null){e.preventDefault();pick(cur[act])}
        else if(e.key==='Escape'){inp.value=S[t][i]?hn(S[t][i]):'';close();inp.blur()}
      };
      inp.onblur=()=>{setTimeout(()=>{close();inp.value=S[t][i]?hn(S[t][i]):''},120)};
      list.onmousedown=e=>{e.preventDefault();const o=e.target.closest('.cbo');if(o)pick(o.dataset.h)};
      clr.onmousedown=e=>{e.preventDefault();S[t][i]='';save();paint();run();const el=document.querySelector('#mn .cb[data-t="'+t+'"][data-i="'+i+'"] .cbi');if(el)el.focus()};
    });
  };
  document.getElementById('mclr').onclick=()=>{S={a:norm(),b:norm()};save();paint();run()};
  R().filterBar(document.getElementById('mf'),run);
  const cb=document.getElementById('msit');
  cb.checked=sit;
  cb.onchange=()=>{sit=cb.checked;try{localStorage.setItem('ga_sit',sit?'1':'0')}catch(e){}run()};
  const cd=document.getElementById('mdb');
  cd.checked=db;
  cd.onchange=()=>{db=cd.checked;try{localStorage.setItem('ga_db',db?'1':'0')}catch(e){}run()};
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
      <div class="tools"><label>Contra <div class="cb" id="hcb"><input type="text" class="cbi" autocomplete="off" spellcheck="false" placeholder="Escreve o nome de um herói inimigo…" aria-label="Herói inimigo"><div class="cbl" role="listbox" hidden></div></div></label><div id="hc" class="chips"></div></div>
      <div id="hr"></div></div>`;
  let seq=0;
  const run=()=>{const s=++seq;R().renderRec(document.getElementById('hr'),{heroId:id,enemies:enemies.slice(),filters:R().getFilters(),H,alive:()=>my===u.tok()&&s===seq})};
  const chips=()=>{
    const c=document.getElementById('hc');
    c.innerHTML=enemies.map(e=>`<span class="chip x" data-e="${e}" tabindex="0" title="Remover">${u.esc(R().hname(H,e))} ✕</span>`).join('');
    c.querySelectorAll('.chip').forEach(ch=>{const go=()=>{enemies.splice(enemies.indexOf(Number(ch.dataset.e)),1);chips();run()};ch.onclick=go;ch.onkeydown=e=>{if(e.key==='Enter')go()}});
  };
  /* caixa de escrita com sugestões: escreves, escolhes e o herói entra nos inimigos */
  const nz=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const hn=h=>R().hname(H,h),hic=h=>H[h]&&u.img(H[h].icon)?`<img src="${u.esc(u.img(H[h].icon))}" alt="" loading="lazy">`:'<span class="cbp"></span>';
  const inp=document.querySelector('#hcb .cbi'),list=document.querySelector('#hcb .cbl');
  let act=-1,cur=[];
  const close=()=>{list.hidden=true;act=-1};
  const add=h=>{h=Number(h);if(!h||enemies.includes(h)||enemies.length>=6)return;enemies.push(h);chips();run();inp.value='';show()};
  const show=()=>{
    const q=nz(inp.value.trim());
    cur=ids.filter(h=>!enemies.includes(h)&&(!q||nz(hn(h)).includes(q)));
    if(q)cur.sort((x,y)=>(nz(hn(y)).startsWith(q)-nz(hn(x)).startsWith(q))||hn(x).localeCompare(hn(y)));
    act=q&&cur.length?0:-1;
    list.innerHTML=enemies.length>=6?'<div class="cbn">Máximo de 6 inimigos: remove um para adicionar outro.</div>':cur.length?cur.map((h,k)=>`<div class="cbo${k===act?' on':''}" role="option" data-h="${h}">${hic(h)}<span>${u.esc(hn(h))}</span></div>`).join(''):'<div class="cbn">Nenhum herói com esse nome</div>';
    list.hidden=false;
  };
  const mark=()=>{[...list.querySelectorAll('.cbo')].forEach((el,k)=>el.classList.toggle('on',k===act));const el=list.querySelector('.cbo.on');if(el)el.scrollIntoView({block:'nearest'})};
  inp.onfocus=show;inp.oninput=show;
  inp.onkeydown=e=>{
    if(e.key==='ArrowDown'){e.preventDefault();if(list.hidden)show();else{act=Math.min(cur.length-1,act+1);mark()}}
    else if(e.key==='ArrowUp'){e.preventDefault();act=Math.max(0,act-1);mark()}
    else if(e.key==='Enter'){e.preventDefault();const h=cur[act>=0?act:0];if(h!=null&&!list.hidden)add(h)}
    else if(e.key==='Escape'){inp.value='';close();inp.blur()}
  };
  inp.onblur=()=>setTimeout(()=>{close();inp.value=''},120);
  list.onmousedown=e=>{e.preventDefault();const o=e.target.closest('.cbo');if(o)add(o.dataset.h)};
  R().filterBar(document.getElementById('hf'),run);
  run();
}
})();
