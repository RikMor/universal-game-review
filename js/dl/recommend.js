/* Itens recomendados (contra a equipa inimiga), código de build, duos/amigos.
   Método dos itens contra a equipa (medido, não opinião):
     para cada item e cada herói inimigo:  lift = WR do item contra esse herói − WR geral do item
                                                  − (WR do teu herói contra esse herói − WR geral do teu herói)
     o lift é encolhido por n/(n+250) (poucos jogos pesam menos) e a pontuação é a média pelos inimigos.
   Fonte: Deadlock API (item-stats com enemy_hero_ids, hero-counter-stats). */
(function(){
'use strict';
const GA=window.GA=window.GA||{};
const DL=()=>GA.deadlock,U=()=>GA.ui;
const RANKS=[[0,'Todos os ranks'],[61,'Emissary+'],[71,'Archon+'],[81,'Oracle+'],[91,'Phantom+'],[101,'Ascendant+']];
const DAYS=[7,14,30];

/* ---------- filtros (guardados no navegador) ---------- */
const FK='ga_filters';
function getFilters(){try{const f=JSON.parse(localStorage.getItem(FK));return{badge:Number(f.badge)||0,days:DAYS.includes(Number(f.days))?Number(f.days):14}}catch(e){return{badge:0,days:14}}}
function setFilters(f){try{localStorage.setItem(FK,JSON.stringify(f))}catch(e){}}
function filterBar(el,onChange){
  const f=getFilters();
  el.innerHTML=`<label>Rank <select class="fb">${RANKS.map(([v,n])=>`<option value="${v}" ${v===f.badge?'selected':''}>${n}</option>`).join('')}</select></label>
   <label>Período <select class="fd">${DAYS.map(d=>`<option value="${d}" ${d===f.days?'selected':''}>${d} dias</option>`).join('')}</select></label>`;
  const ch=()=>{const n={badge:Number(el.querySelector('.fb').value),days:Number(el.querySelector('.fd').value)};setFilters(n);onChange(n)};
  el.querySelector('.fb').onchange=ch;el.querySelector('.fd').onchange=ch;
}

/* ---------- utilitários ---------- */
function wilson(w,m){if(!m)return 0;const z=1.96,p=w/m;return(p+z*z/(2*m)-z*Math.sqrt((p*(1-p)+z*z/(4*m))/m))/(1+z*z/m)}
async function pool(list,n,fn){const q=list.slice();await Promise.all(Array.from({length:Math.min(n,q.length)},async()=>{while(q.length)await fn(q.shift())}))}
const hname=(H,id)=>(H&&H[id]&&H[id].name)||('Herói #'+id);
const mmss=t=>t==null?'–':Math.floor(t/60)+':'+String(Math.round(t%60)).padStart(2,'0');

/* ---------- cálculo ---------- */
async function compute({heroId,enemies,filters}){
  const D=DL();
  const uniq=[...new Set((enemies||[]).filter(e=>e!=null))].slice(0,6);
  const [base,hs,cs,info]=await Promise.all([D.itemStats(heroId,null,filters),D.heroStats(filters).catch(()=>[]),D.counterStats(filters).catch(()=>[]),D.itemInfo().catch(()=>({}))]);
  const hrow=hs.find(r=>r.hero===heroId),hb=hrow&&hrow.m?hrow.w/hrow.m:null,heroM=hrow?hrow.m:null;
  const per={};
  await pool(uniq,3,async e=>{try{const rows=await D.itemStats(heroId,e,filters);per[e]=new Map(rows.map(r=>[r.item,r]))}catch(err){per[e]=null}});
  /* Sinal geral (todos os heróis): quando este herói tem poucas partidas com um item contra um inimigo, olha-se também
     para como esse item corre contra esse inimigo em geral. O efeito médio do inimigo em todos os itens é retirado, para
     ficar só o efeito do item, e o sinal pesa menos do que o do próprio herói. */
  let gbase=null;const gper={},shift={};
  try{
    const g0=await D.itemStats(null,null,filters);
    gbase=new Map(g0.map(r=>[r.item,r]));
    await pool(uniq,3,async e=>{try{const rows=await D.itemStats(null,e,filters);gper[e]=new Map(rows.map(r=>[r.item,r]))}catch(err){gper[e]=null}});
    uniq.forEach(e=>{
      if(!gper[e])return;
      const ds=[];gper[e].forEach((r,id)=>{const b=gbase.get(id);if(b&&b.m>=500&&r.m>=200)ds.push(r.w/r.m-b.w/b.m)});
      ds.sort((x,y)=>x-y);shift[e]=ds.length?ds[ds.length>>1]:0;
    });
  }catch(err){gbase=null}
  const maxM=Math.max(0,...base.map(r=>r.m));
  const warn=heroM&&maxM>heroM*1.8?'Os números parecem de todos os heróis juntos: o filtro por herói pode não estar a funcionar na API. Vê os dados brutos.':'';
  const minM=Math.max(100,(heroM||0)*0.01),minS=Math.min(minM,40);
  const delta={};
  uniq.forEach(e=>{const c=cs.find(r=>r.h===heroId&&r.e===e);delta[e]=(c&&c.m>=30&&hb!=null)?c.w/c.m-hb:0});
  const denom=Math.max(1,uniq.filter(e=>per[e]||(gper[e]&&gbase)).length);
  const scored=[];
  base.forEach(b=>{
    if(b.m<minS)return;
    const bw=b.w/b.m;let sum=0,n=0;const parts=[];
    uniq.forEach(e=>{
      let lift=null,sz=0;
      const r=per[e]&&per[e].get(b.item);
      if(r&&r.m>=30){lift=((r.w/r.m)-bw-delta[e])*(r.m/(r.m+250));sz=r.m}
      else if(gbase&&gper[e]&&shift[e]!=null){
        const g=gper[e].get(b.item),gb=gbase.get(b.item);
        if(g&&gb&&g.m>=200&&gb.m>=500){lift=((g.w/g.m)-(gb.w/gb.m)-shift[e])*(g.m/(g.m+250))*0.6;sz=g.m}
      }
      if(lift==null)return;
      sum+=lift;n++;parts.push({e,lift,n:sz});
    });
    if(!n)return;
    parts.sort((x,y)=>y.lift-x.lift);
    scored.push({...b,wr:bw,score:sum/denom,why:parts.filter(p=>p.lift>0).slice(0,2).map(p=>p.e)});
  });
  /* Build completa: obrigatoriamente T1, T2, T3 e T4 (do início ao fim do jogo).
     Em cada tier: 1.º os itens que mais ajudam contra esta equipa; 2.º os de melhor taxa de vitórias
     (limite inferior de Wilson). Se faltarem itens, baixa-se o mínimo de partidas (minM → 30 → 1). */
  const NEED={1:6,2:8,3:8,4:8};
  const rowsB=base.filter(r=>r.m>=1).map(r=>({...r,wr:r.w/r.m,lb:wilson(r.w,r.m)})).sort((x,y)=>y.lb-x.lb);
  const scoreOf=new Map(scored.map(x=>[x.item,x]));
  const byTime=(x,y)=>(x.t==null)-(y.t==null)||(x.t||0)-(y.t||0);
  const tiers={1:[],2:[],3:[],4:[]},missingTiers=[];let noTier=true;
  [1,2,3,4].forEach(t=>{
    const pl=rowsB.filter(r=>{const i=info[r.item];return i&&i.tier===t});
    if(pl.length)noTier=false;
    const ch=[];
    const add=r=>{
      if(ch.length>=NEED[t]||ch.some(c=>c.item===r.item))return;
      const sc=scoreOf.get(r.item),i=info[r.item];
      ch.push({...r,tier:t,slot:i.slot,score:sc&&sc.score>0?sc.score:undefined,why:sc&&sc.score>0?sc.why:[]});
    };
    pl.filter(r=>r.m>=minS&&scoreOf.has(r.item)&&scoreOf.get(r.item).score>0)
      .sort((x,y)=>scoreOf.get(y.item).score-scoreOf.get(x.item).score).slice(0,Math.ceil(NEED[t]*0.5)).forEach(add);
    [minM,30,1].forEach(th=>pl.filter(r=>r.m>=th).forEach(add));
    tiers[t]=ch.sort(byTime);
    if(ch.length<NEED[t])missingTiers.push(t);
  });
  const all=rowsB.filter(r=>r.m>=minM).slice(0,12).sort(byTime);
  /* Ligações: um item de tier alto exige os componentes de tier mais baixo. Garante que estão na build
     (T4 → T3 → T2 → T1) e regista, em cada item, o que precisa e para que serve. */
  const baseOf=new Map(rowsB.map(r=>[r.item,r]));
  if(!noTier){
    for(let t=4;t>=2;t--)tiers[t].slice().forEach(r=>{
      ((info[r.item]||{}).comps||[]).forEach(c=>{
        const ct=(info[c]||{}).tier;
        if(!ct||ct>=t||tiers[ct].some(x=>x.item===c))return;
        const b=baseOf.get(c)||{item:c,m:0,w:0,wr:null,lb:0,t:null};
        tiers[ct].push({...b,tier:ct,slot:info[c].slot,score:undefined,why:[],prereq:true});
      });
    });
    const inB=new Set();[1,2,3,4].forEach(t=>tiers[t].forEach(r=>inB.add(r.item)));
    const nm=id=>(info[id]||{}).name||('Item #'+id);
    [1,2,3,4].forEach(t=>{
      tiers[t].forEach(r=>{
        const cs=((info[r.item]||{}).comps||[]).filter(c=>inB.has(c));
        r.needs=cs.map(nm);
        r.reqFor=[1,2,3,4].flatMap(k=>tiers[k]).filter(x=>((info[x.item]||{}).comps||[]).includes(r.item)).map(x=>nm(x.item));
      });
      tiers[t].sort(byTime);
    });
  }
  return{
    vs:scored.filter(x=>x.score>0).sort((x,y)=>y.score-x.score).slice(0,12).map(x=>({...x,slot:(info[x.item]||{}).slot,tier:(info[x.item]||{}).tier})),
    tiers,noTier,all,missingTiers,info,
    hb,heroM,warn,enemies:uniq,missing:uniq.filter(e=>!per[e]),noCounter:!cs.length
  };
}

/* ---------- código de build ---------- */
const PH=[[1,'T1 · Lane (início)','Itens baratos para a lane'],[2,'T2 · Início/meio','Primeiras melhorias'],[3,'T3 · Meio de jogo','Itens principais'],[4,'T4 · Final de jogo','Itens de fim de jogo']];
function buildFrom(res,ctx){
  const used=new Set();
  const take=(rows,n,note)=>rows.filter(r=>!used.has(r.item)).slice(0,n).map(r=>{used.add(r.item);return{id:r.item,note:note?note(r):undefined,row:r}});
  const en=res.enemies.map(e=>hname(ctx.H,e));
  /* descrição de cada tier = quando comprar (do tempo médio de compra dos itens); cada item diz contra que heróis ajuda */
  const when=(rows,fb)=>{
    const ts=rows.map(r=>r.t).filter(x=>x!=null&&x>0).sort((a,b)=>a-b);
    return ts.length>1?`Comprar entre ${mmss(ts[0])} e ${mmss(ts[ts.length-1])}`:ts.length?`Comprar por volta de ${mmss(ts[0])}`:fb;
  };
  const vsNote=r=>(r.why&&r.why.length)?'contra '+r.why.map(e=>hname(ctx.H,e)).join(', '):'';
  const cats=[];
  if(res.noTier)cats.push({name:'Jogo todo',desc:'Itens com melhor taxa de vitórias, por ordem média de compra',items:take(res.all,12)});
  else PH.forEach(([t,name,fb])=>cats.push({name,desc:when(res.tiers[t],fb),items:take(res.tiers[t],res.tiers[t].length,r=>{
    const a=[];
    if(vsNote(r))a.push(vsNote(r));
    if(r.needs&&r.needs.length)a.push('precisa de '+r.needs.join(', '));
    else if(r.prereq&&r.reqFor&&r.reqFor.length)a.push('para '+r.reqFor.join(', '));
    return a.join(' · ');
  })}));
  /* um separador por inimigo (como o "Situacional · contra a equipa" do jogo), em vez de uma nota "contra X" em cada item:
     cada item situacional vai para o separador do inimigo contra quem mais ajuda */
  if(!res.noTier&&!ctx.noSituational&&res.enemies.length)res.enemies.forEach(e=>{
    const items=take(res.vs.filter(r=>r.why&&r.why[0]===e),6,vsNote);
    if(items.length)cats.push({name:'Situacional · contra '+hname(ctx.H,e),desc:'Itens que ajudam contra '+hname(ctx.H,e),items});
  });
  const d=new Date().toLocaleDateString('pt-PT');
  const out=GA.build.make({heroId:ctx.heroId,
    name:en.length?`${hname(ctx.H,ctx.heroId)} vs ${en.slice(0,3).join(', ')}`:`${hname(ctx.H,ctx.heroId)} (meta)`,
    desc:`Gerado em ${d} (Universal Game Review) com dados da Deadlock API.`,categories:cats});
  out.cats=cats.filter(c=>c.items.length).map(c=>({name:c.name,desc:c.desc,n:c.items.length,rows:c.items.map(x=>x.row)}));
  return out;
}
async function copyText(text,ta){
  try{await navigator.clipboard.writeText(text);return true}catch(e){}
  try{ta.select();return document.execCommand('copy')}catch(e){return false}
}

/* ---------- painel de recomendações ---------- */
async function renderRec(el,ctx){
  const u=U();
  el.innerHTML='<div class="load">A calcular os itens…</div>';
  if(ctx.onBuild)ctx.onBuild(null);
  let res,I;
  try{[res,I]=await Promise.all([compute(ctx),DL().items()])}catch(e){if(ctx.alive&&!ctx.alive())return;el.innerHTML=u.errBox(e);return}
  if(ctx.alive&&!ctx.alive())return;
  const iname=id=>I[id]||('Item #'+id);
  /* ícones dos itens (vêm dos mesmos dados dos nomes; se faltarem, só aparece o nome) */
  let INF={};try{INF=await DL().itemInfo()}catch(e){}
  const iicon=id=>{const im=(INF[id]||{}).img,src=im&&u.img(im);return src?`<img class="iti" src="${u.esc(src)}" alt="" loading="lazy">`:'<span class="iti"></span>'};
  const GAINTIP='Pontos percentuais (pp) a mais na taxa de vitórias com este item contra os inimigos escolhidos, em comparação com a taxa normal do item. Quando o herói tem poucas partidas com o item, também conta como o item corre contra esse inimigo com todos os heróis (com menos peso).';
  const sub=a=>a.length?a.map(e=>hname(ctx.H,e)).join(', '):'';
  const table=(rows,extra,links)=>rows.length?`<div class="tbw"><table class="t"><tr><th>Item</th><th>Tipo</th><th>Vitórias</th><th>Partidas</th><th>Compra</th>${links?'<th>Ligações</th>':''}${extra?`<th title="${GAINTIP}">${extra} ⓘ</th>`:''}</tr>
    ${rows.map(r=>`<tr><td class="itc">${iicon(r.item)}${u.esc(iname(r.item))}</td><td class="u">${u.esc(r.slot||'–')}</td><td>${r.wr==null?'–':u.pct(r.wr)}</td><td>${r.m?r.m.toLocaleString('pt-PT'):'–'}</td><td>${mmss(r.t)}</td>${links?`<td class="u">${[r.needs&&r.needs.length?'precisa de '+u.esc(r.needs.join(', ')):'',r.reqFor&&r.reqFor.length?'→ para '+u.esc(r.reqFor.join(', ')):'',r.prereq?'(componente adicionado)':''].filter(Boolean).join(' · ')||'–'}</td>`:''}${extra?`<td>${r.score!=null?`<b class="w">+${(r.score*100).toFixed(1)} pp</b>${r.why&&r.why.length?' <span class="u">contra '+u.esc(sub(r.why))+'</span>':''}`:''}</td>`:''}</tr>`).join('')}</table></div>`:'<div class="note">Sem dados suficientes com estes filtros. Tenta um período maior ou "Todos os ranks".</div>';
  const b=buildFrom(res,ctx);
  if(ctx.onBuild)ctx.onBuild(b);
  /* a página mostra exatamente os separadores e os itens que vão no código da build (igual ao jogo) */
  const phases=b.cats.map(c=>`<h3>${u.esc(c.name)}</h3><p class="hint">${u.esc(c.desc||'')}</p>${table(c.rows,(!res.noTier&&res.enemies.length)?'Ganho contra a equipa':'',!res.noTier)}`).join('');
  const st=GA.stale?`<div class="note"><b>API indisponível.</b> A usar a cópia guardada${GA.stale.at?' (atualizada há '+Math.max(1,Math.round((Date.now()-GA.stale.at)/3600000))+' h)':''}. Os ganhos contra cada herói inimigo precisam da API, por isso a build mostra só a base do teu herói.</div>`:'';
  el.innerHTML=`${st}${res.warn?`<div class="err"><b>Atenção</b>${u.esc(res.warn)}</div>`:''}
    ${res.enemies.length?`<p class="hint">Inimigos considerados: ${u.esc(sub(res.enemies))}. ${res.missing.length?'Sem dados para: '+u.esc(sub(res.missing))+'. ':''}${res.noCounter?'Sem correção do confronto entre heróis. ':''}As diferenças costumam ser pequenas (1–3 pp): são um desempate, não uma regra.</p>`:''}
    <p class="hint">Build completa, do início ao fim (T1 a T4), com um separador situacional por inimigo no fim. É a mesma build que vai no código. Cada item de tier alto traz os componentes de que precisa (coluna Ligações). Em cada tier entram primeiro os itens que mais ajudam contra esta equipa e depois os de melhor taxa de vitórias. O ganho em pp (pontos percentuais) diz quanto a taxa de vitórias com o item sobe contra esta equipa, em relação à taxa normal do item: +1,4 pp é, por exemplo, passar de 55,0% para 56,4%.${res.missingTiers.length?' Faltam dados suficientes para encher o '+res.missingTiers.map(t=>'T'+t).join(', ')+': tenta um período maior ou "Todos os ranks".':''}</p>
    ${phases}
    ${ctx.hideCode?'':`    <h3>Código da build</h3>
    <div class="tools"><button id="rcb" type="button">Copiar código da build</button><span class="u" id="rcm"></span></div>
    <p class="hint">No jogo: abre o Build Browser → Criar nova build → carrega no botão de colar. Isto substitui a build que tiveres aberta no editor. O formato do código não é oficial da Valve e pode deixar de funcionar com uma atualização.${b.tooBig?' Esta build passa o limite de 16 000 bytes para publicar.':''}</p>`}
    <details class="raw"><summary>Dados brutos (para depurar)</summary><pre>${u.esc(JSON.stringify({item_asset:(GA.raw.items||[]).slice(0,1),item_stats:(GA.raw['item-stats']||[]).slice(0,2)},null,2))}</pre></details>
    ${ctx.hideCode?'':`<details class="raw"><summary>Ver o código</summary><textarea id="rct" readonly rows="4" style="width:100%">${u.esc(b.code)}</textarea></details>`}`;
  const btn=el.querySelector('#rcb');
  if(btn)btn.onclick=async()=>{const ok=await copyText(b.code,el.querySelector('#rct'));el.querySelector('#rcm').textContent=ok?'Copiado!':'Não consegui copiar: abre "Ver o código" e copia à mão.'};
}

/* ---------- página da partida em direto ---------- */
GA.liveExtras=function(o){
  const u=U(),el=o.el;
  const players=()=>(o.getM()||{players:[]}).players;
  const savedId=()=>{try{return Number(localStorage.getItem('ga_me'))||null}catch(e){return null}};
  el.innerHTML=`<div class="panel"><h2>Itens recomendados contra a equipa inimiga</h2>
    <p class="hint">Os inimigos são os da equipa contrária à tua. Só preciso de saber qual és tu: guarda o teu Steam ID uma vez e o herói é escolhido sozinho nas próximas partidas.</p>
    <div class="tools"><label>O meu Steam ID <input type="text" id="lmeid" placeholder="SteamID64 ou link do perfil" value="${savedId()||''}"></label><button class="ghost" id="lmeb" type="button">Guardar</button><span class="u" id="lmem"></span></div>
    <div class="tools"><label>Tu <select id="lme"><option value="">Escolhe o teu herói…</option>${players().map(p=>`<option value="${u.esc(p.hero)}">${u.esc(hname(o.H(),p.hero))} — ${u.esc((p.id&&o.names[p.id])||(p.id?'Jogador '+p.id:'Anónimo'))}</option>`).join('')}</select></label><div id="lfb" class="row"></div></div>
    <div id="lrec" class="note">Escolhe o teu herói para ver os itens.</div></div>
  <div class="panel"><h2>Duos e amigos</h2>
    <p class="hint">Estimativa (automática): cruza, para cada jogador, os companheiros com quem mais jogou. Dois da mesma equipa com muitas partidas juntas são provavelmente duo ou amigos. A API não indica quem entrou em grupo nesta partida.</p>
    <div class="tools"><label>Mínimo de partidas juntos <select id="lmin"><option>5</option><option selected>10</option><option>20</option></select></label><button class="ghost" id="ldu" type="button">Procurar duos</button></div>
    <div id="ldr"></div></div>`;
  let me=null,seq=0;
  const run=()=>{
    const m=o.getM();if(!m||me==null)return;
    const mine=m.players.find(p=>p.hero===me);if(!mine)return;
    const t=mine.team===1?1:0;
    const enemies=m.players.filter(p=>(p.team===1?1:0)!==t).map(p=>p.hero);
    const my=++seq;
    renderRec(el.querySelector('#lrec'),{heroId:me,enemies,filters:getFilters(),H:o.H(),alive:()=>o.alive()&&my===seq});
  };
  filterBar(el.querySelector('#lfb'),run);
  el.querySelector('#lme').onchange=e=>{
    me=e.target.value===''?null:Number(e.target.value);
    const p=players().find(x=>x.hero===me);
    try{if(p&&p.id)localStorage.setItem('ga_me',String(p.id))}catch(err){}
    if(me==null){el.querySelector('#lrec').innerHTML='<div class="note">Escolhe o teu herói para ver os itens.</div>';return}
    run();
  };
  const auto=()=>{
    const id=savedId(),msg=el.querySelector('#lmem');
    if(!id){msg.textContent='';return}
    const p=players().find(x=>x.id&&x.id===id);
    if(p){el.querySelector('#lme').value=String(p.hero);me=p.hero;msg.textContent='Reconhecido: '+hname(o.H(),p.hero)+'.';run()}
    else msg.textContent='O teu ID guardado não está nesta partida: escolhe o herói à mão.';
  };
  el.querySelector('#lmeb').onclick=()=>{
    const r=DL().parseId(el.querySelector('#lmeid').value);
    if(!r.id){el.querySelector('#lmem').textContent='Usa o SteamID64, o ID da conta ou o link steamcommunity.com/profiles/…';return}
    try{localStorage.setItem('ga_me',String(r.id))}catch(e){}
    auto();
  };
  auto();
  el.querySelector('#ldu').onclick=async()=>{
    const box=el.querySelector('#ldr'),min=Number(el.querySelector('#lmin').value);
    const ps=players().filter(p=>p.id);
    box.innerHTML='<div class="load">A procurar… (um pedido por jogador)</div>';
    const mates={};let fail=null;
    await pool(ps,3,async p=>{try{mates[p.id]=new Map((await DL().mateStats(p.id)).map(r=>[r.id,r]))}catch(e){fail=e}});
    if(!o.alive())return;
    if(!Object.keys(mates).length){box.innerHTML=u.errBox(fail);return}
    const pairs=[];
    for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
      const a=ps[i],b=ps[j];
      if((a.team===1?1:0)!==(b.team===1?1:0))continue;
      const x=mates[a.id]&&mates[a.id].get(b.id),y=mates[b.id]&&mates[b.id].get(a.id);
      const r=(x&&y)?(x.m>=y.m?x:y):(x||y);
      if(r&&r.m>=min)pairs.push({a,b,m:r.m,w:r.w});
    }
    pairs.sort((p,q)=>q.m-p.m);
    const nm=p=>(o.names[p.id])||('Jogador '+p.id);
    box.innerHTML=pairs.length?`<div class="tbw"><table class="t"><tr><th>Jogadores</th><th>Equipa</th><th>Partidas juntos</th><th>Vitórias juntos</th></tr>
      ${pairs.map(p=>`<tr><td>${u.esc(nm(p.a))} ↔ ${u.esc(nm(p.b))}</td><td>${(p.a.team===1?2:1)}</td><td>${p.m}</td><td>${u.pct(p.m?p.w/p.m:null)}</td></tr>`).join('')}</table></div>`
      :`<div class="note">Sem duos prováveis (mínimo ${min} partidas juntos).${fail?' Alguns jogadores não puderam ser consultados.':''}</div>`;
  };
  el.querySelector('#ldu').click();
};

/* ---------- perfil: com quem joga (carrega sozinho; com quem jogou e contra quem) ---------- */
GA.profileExtras=async function(id,el){
  const u=U();
  el.innerHTML='<div class="panel"><h2>Com quem joga</h2><div class="load">A carregar jogadores…</div></div>';
  const [a,b]=await Promise.allSettled([DL().mateStats(id),DL().enemyStats(id)]);
  if(!document.body.contains(el))return;
  /* só jogadores com 2 ou mais partidas (senão a lista fica enorme) */
  const many=r=>r.status==='fulfilled'?r.value.filter(x=>x.m>=2):null;
  const mates=many(a),foes=many(b);
  let lim=15;
  const paint=async()=>{
    const ids=[...new Set([...(mates||[]).slice(0,lim),...(foes||[]).slice(0,lim)].map(x=>x.id))];
    let pr={};try{pr=await DL().profiles(ids)}catch(e){}
    if(!document.body.contains(el))return;
    const av=p=>{const sr=p&&p.avatar&&u.img(p.avatar);return sr?`<img class="av sm" src="${u.esc(sr)}" alt="">`:'<span class="av sm"></span>'};
    const tbl=(rows,hdr,miss)=>rows===null?`<div class="note">${miss}</div>`:rows.length?`<div class="tbw"><table class="t"><tr><th>Jogador</th><th>Partidas</th><th>${hdr}</th></tr>${rows.slice(0,lim).map(r=>`<tr><td class="plc">${av(pr[r.id])}<a href="#dl/${u.esc(r.id)}">${u.esc((pr[r.id]&&pr[r.id].name)||('Jogador '+r.id))}</a></td><td>${r.m}</td><td>${u.pct(r.m?r.w/r.m:null)}</td></tr>`).join('')}</table></div>`:'<div class="note">Nenhum jogador com 2 ou mais partidas.</div>';
    const more=Math.max((mates||[]).length,(foes||[]).length)>lim&&lim<60;
    el.innerHTML=`<div class="plgrid"><div class="panel"><h2>Jogou com <span class="u hv">na mesma equipa</span></h2>${tbl(mates,'Vitórias juntos','A API não devolveu os companheiros.')}</div>
      <div class="panel"><h2>Jogou contra <span class="u hv">na equipa adversária</span></h2>${tbl(foes,'As tuas vitórias','A API não devolveu os adversários.')}</div></div>
      ${more?'<div class="tools"><button class="ghost" id="plm" type="button">Mostrar mais</button></div>':''}`;
    const mb=el.querySelector('#plm');if(mb)mb.onclick=()=>{lim=Math.min(60,lim+15);paint()};
  };
  paint();
};

/* ---------- amigos / duos: deteção automática e ícone colorido ---------- */
const FCOL=['#f59f00','#20c997','#e64980','#4dabf7','#9775fa','#94d82d'];
/* players: [{id,team}]. Devolve {of:{id:{color,with:[{id,m}]}},pairs,groups}. Quem tem a mesma cor é amigo/duo (estimativa). */
GA.friends=async function(players,o){
  const min=(o&&o.min)||10,ps=(players||[]).filter(p=>p.id);
  const mates={};
  await pool(ps,3,async p=>{try{mates[p.id]=new Map((await DL().mateStats(p.id)).map(r=>[r.id,r]))}catch(e){}});
  const par={};ps.forEach(p=>{par[p.id]=p.id});
  const find=x=>par[x]===x?x:(par[x]=find(par[x]));
  const pairs=[];
  for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
    const a=ps[i],b=ps[j];
    if((a.team===1?1:0)!==(b.team===1?1:0))continue;
    const x=mates[a.id]&&mates[a.id].get(b.id),y=mates[b.id]&&mates[b.id].get(a.id);
    const r=(x&&y)?(x.m>=y.m?x:y):(x||y);
    if(r&&r.m>=min){pairs.push({a:a.id,b:b.id,m:r.m,w:r.w});par[find(a.id)]=find(b.id)}
  }
  const roots=[...new Set(pairs.map(r=>find(r.a)))],of={};
  roots.forEach((r,i)=>{
    const color=FCOL[i%FCOL.length];
    ps.filter(p=>find(p.id)===r&&pairs.some(q=>q.a===p.id||q.b===p.id)).forEach(p=>{
      of[p.id]={color,with:pairs.filter(q=>q.a===p.id||q.b===p.id).map(q=>({id:q.a===p.id?q.b:q.a,m:q.m}))};
    });
  });
  return{of,pairs,groups:roots.length};
};
GA.friendIcon=function(fr,id,nameOf){
  const f=fr&&fr.of&&fr.of[id];if(!f)return'';
  const t='Amigos/duo (estimativa) com '+f.with.map(w=>(nameOf&&nameOf(w.id))||('Jogador '+w.id)).join(', ')+' · '+f.with.map(w=>w.m).join('/')+' partidas juntos';
  return `<span class="fico" style="color:${f.color}" title="${U().esc(t)}"><svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-label="amigos"><circle cx="8" cy="8" r="3.4"/><circle cx="16.5" cy="9" r="2.9"/><path d="M2 20c0-3.6 2.7-6 6-6s6 2.4 6 6z"/><path d="M14.6 14.4c.6-.2 1.3-.3 1.9-.3 3 0 5.5 2 5.5 5.2 0 .4-.3.7-.7.7h-5.6c0-2.2-.4-4-1.1-5.6z" opacity=".8"/></svg></span>`;
};
GA.friendLegend=fr=>fr&&fr.groups?`<span class="frl"><b>Amigos / duos</b> (estimativa pelas partidas juntos): os jogadores com o mesmo ícone colorido jogam juntos — ${[...new Set(Object.values(fr.of).map(f=>f.color))].map(c=>`<span class="fico" style="color:${c}"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="8" cy="8" r="3.4"/><circle cx="16.5" cy="9" r="2.9"/><path d="M2 20c0-3.6 2.7-6 6-6s6 2.4 6 6z"/></svg></span>`).join(' ')}</span>`:'';

GA.rec={compute,renderRec,filterBar,getFilters,RANKS,DAYS,wilson,hname,mmss,buildFrom,copyText};
})();
