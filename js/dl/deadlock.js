/* Módulo Deadlock — pesquisa de jogadores e partidas através da Deadlock API (comunitária).
   Documentação: https://api.deadlock-api.com/docs
   Todos os pedidos passam por get(), que guarda a resposta em GA.raw para depuração. */
(function(){
'use strict';
const GA=window.GA=window.GA||{};
GA.raw={};
const API='https://api.deadlock-api.com',ASSETS='https://assets.deadlock-api.com';
const OFF=76561197960265728n;
const TIERS=['Obscurus','Initiate','Seeker','Alchemist','Arcanist','Ritualist','Emissary','Archon','Oracle','Phantom','Ascendant','Eternus'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pref=0;

/* Ordem de tentativa: direto → Worker (config.proxy) → proxy local (só em localhost, via serve.py). */
function routes(kind,path){
  /* assets: a API principal (/v1/assets/…) é a fonte confirmada; o host de assets fica como reserva */
  const r=kind==='assets'?[{u:API+path.replace('/v2/','/v1/assets/')},{u:ASSETS+path}]:[{u:API+path}];
  const px=(GA.config&&GA.config.proxy||'').replace(/\/$/,'');
  /* o Worker usa sempre a API principal (/dl/…): o host assets.deadlock-api.com não resolve (erro 1016 do Cloudflare) */
  if(px)r.push({u:px+'/dl'+(kind==='assets'?path.replace('/v2/','/v1/assets/'):path)});
  if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))r.push({u:(kind==='assets'?'/proxy/assets':'/proxy/dl')+path,local:true});
  return r;
}
async function get(kind,path,label){
  const rs=routes(kind,path);
  if(pref>=rs.length)pref=0;
  const order=[rs[pref]].concat(rs.filter((_,i)=>i!==pref));
  let lastErr;
  for(const c of order){
    try{
      for(let attempt=0;;attempt++){
        const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),20000);
        let r;try{r=await fetch(c.u,{signal:ctl.signal})}finally{clearTimeout(to)}
        if(c.local&&!r.headers.get('x-ga-proxy'))throw new TypeError('sem proxy local');
        if(r.status===429&&attempt<2){await sleep(900*(attempt+1));continue}
        if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}
        const j=await r.json();GA.raw[label||path]=j;GA.stale=null;pref=Math.max(0,rs.findIndex(x=>x.u===c.u));return j;
      }
    }catch(e){
      if(e.status&&kind!=='assets'&&(e.status<500&&e.status!==429||order.length===1))throw e;
      lastErr=e;
    }
  }
  if(lastErr&&lastErr.status)throw lastErr;
  const e=new Error('network');e.network=true;e.cause=lastErr;throw e;
}

/* Aceita: SteamID64, account ID, [U:1:n], link steamcommunity.com/profiles/…, ou um nome. */
function parseId(input){
  const s=String(input||'').trim();
  if(!s)return{};
  let m;
  if((m=s.match(/steamcommunity\.com\/profiles\/(\d{17})/)))return{id:Number(BigInt(m[1])-OFF)};
  if(/steamcommunity\.com\/id\//.test(s))return{vanity:true};
  if((m=s.match(/^\[U:1:(\d+)\]$/i)))return{id:Number(m[1])};
  if(/^\d{17}$/.test(s)){const v=BigInt(s)-OFF;return v>0n&&v<4294967296n?{id:Number(v)}:{bad:true}}
  if(/^\d{1,10}$/.test(s))return{id:Number(s)};
  return{name:s};
}
const toSteam64=id=>String(BigInt(id)+OFF);
const arr=j=>Array.isArray(j)?j:(j&&typeof j==='object'?[j]:[]);

async function searchName(q){
  const j=await get('api','/v1/players/steam-search?search_query='+encodeURIComponent(q),'search');
  return arr(j).map(p=>({id:p.account_id,name:p.personaname,avatar:p.avatar||p.avatarfull||''}));
}
const mkProfile=(id,j)=>j?{id,name:j.personaname||('Jogador '+id),avatar:j.avatarfull||j.avatar||'',url:j.profileurl||'',country:j.countrycode||''}:null;
async function profile(id){
  return mkProfile(id,arr(await get('api','/v1/players/steam?account_ids='+id,'profile'))[0]);
}
/* Vários perfis de uma vez (para a página de partida). Devolve {account_id: perfil}. */
async function profiles(ids){
  const out={};
  try{
    arr(await get('api','/v1/players/steam?account_ids='+ids.join(','),'profiles')).forEach(j=>{out[j.account_id]=mkProfile(j.account_id,j)});
  }catch(e){}
  return out;
}
/* Rank/badge: dezenas = escalão, unidades = divisão (suposição a confirmar). */
function badge(v){
  v=Number(v);
  if(!Number.isFinite(v)||v<=0)return null;
  const tier=Math.floor(v/10),div=v%10;
  return TIERS[tier]?TIERS[tier]+(div?' '+div:''):('Rank '+v);
}
/* Rank atual. Consoante o endpoint, a API devolve o badge em "rank" (ex. 83) ou em "division" + "division_tier". */
const badgeOf=r=>{
  if(!r||typeof r!=='object')return 0;
  let v=Number(r.rank);
  if(!(v>0)){const d=Number(r.division),t=Number(r.division_tier);if(d>0)v=d*10+(t>0?t:0)}
  return v>0?v:0;
};
const rankObj=(v,r,approx)=>{
  const tier=Math.floor(v/10),div=v%10;
  return TIERS[tier]?{raw:v,tier,div,name:TIERS[tier],label:badge(v),score:r&&r.player_score!=null?r.player_score:null,approx:!!approx}:null;
};
async function rank(id){
  const latest=rows=>arr(rows).filter(x=>x&&typeof x==='object').sort((a,b)=>(b.start_time||0)-(a.start_time||0));
  let r=null;
  try{r=latest(await get('api','/v1/players/mmr?account_ids='+id,'mmr')).find(x=>badgeOf(x)>0)}catch(e){}
  if(!r){try{r=latest(await get('api','/v1/players/'+id+'/mmr-history','mmr-history')).find(x=>badgeOf(x)>0)}catch(e){}}
  return r?rankObj(badgeOf(r),r,false):null;
}
/* Plano B quando a API não tem o rank do jogador: média de rank da equipa na última partida ranked (aproximação). */
async function rankEstimate(id,hist){
  const m=(hist||[]).find(x=>x.mk==='ranked');
  if(!m)return null;
  const j=await get('api','/v1/matches/'+m.id+'/metadata','match-rank');
  const mi=(j&&j.match_info)||j||{};
  const me=arr(mi.players).find(p=>Number(p.account_id)===Number(id));
  if(!me)return null;
  const v=Math.round(Number(teamNum(me.team)===1?mi.average_badge_team1:mi.average_badge_team0));
  return v>0?rankObj(v,null,true):null;
}
/* Emblemas oficiais dos ranks (se a API de assets os devolver; senão a interface desenha um emblema simples). */
let rkImgs=null;
async function rankImages(){
  if(rkImgs)return rkImgs;
  const hit=lcGet('rk:img',24*3600e3);
  if(hit&&Object.keys(hit).length)return rkImgs=hit;
  const m={};
  try{arr(await get('assets','/v2/ranks','ranks')).forEach(r=>{if(r&&r.tier!=null&&r.images&&typeof r.images==='object')m[r.tier]=r.images})}catch(e){}
  if(Object.keys(m).length)lcSet('rk:img',m);
  return rkImgs=m;
}
function rankImg(im,div){
  im=im||{};
  const ks=Object.keys(im).filter(k=>typeof im[k]==='string'&&/^https:\/\//.test(im[k]));
  const pick=re=>ks.find(k=>re.test(k));
  const k=(div&&pick(new RegExp('large.*(subrank|sub_rank|tier)_?'+div+'(?!\\d)','i')))||pick(/^large(_webp)?$/)||pick(/large/)||ks[0];
  return k?im[k]:'';
}
/* Modo de jogo: a API devolve match_mode (Unranked/Ranked/…) e game_mode (Normal/Street Brawl), em número ou texto. */
const MODES={ranked:'Ranked',unranked:'Normal',brawl:'Street Brawl',private:'Sala privada',bots:'Contra bots',other:'Outro','?':'Desconhecido'};
function modeKey(mm,gm){
  const g=String(gm==null?'':gm).toLowerCase();
  if(g==='2'||/brawl/.test(g))return'brawl';
  const m=String(mm==null?'':mm).toLowerCase();
  if(m===''||m==='null'||m==='undefined')return'?';
  if(/unranked/.test(m)||m==='1')return'unranked';
  if(/ranked/.test(m)||m==='4')return'ranked';
  if(/private/.test(m)||m==='2')return'private';
  if(/bot|coop/.test(m)||m==='3')return'bots';
  return'other';
}
function normMatch(r){
  const won=(r.match_result!=null&&r.player_team!=null)?Number(r.match_result)===Number(r.player_team):null;
  return{id:r.match_id,hero:r.hero_id,t:(r.start_time||0)*1000,dur:r.match_duration_s||0,
    k:r.player_kills??0,d:r.player_deaths??0,a:r.player_assists??0,nw:r.net_worth??0,lh:r.last_hits??0,dn:r.denies??0,won,mode:r.match_mode,mk:modeKey(r.match_mode,r.game_mode)};
}
async function history(id,fresh){
  let j;
  /* fresh: pede à API para ir buscar as partidas mais recentes (force_refetch); se falhar, usa o pedido normal */
  if(fresh){try{j=arr(await get('api','/v1/players/'+id+'/match-history?force_refetch=true','history'))}catch(e){}}
  if(!j)j=arr(await get('api','/v1/players/'+id+'/match-history','history'));
  return j.map(normMatch).sort((a,b)=>b.t-a.t);
}

/* ---------- partida ---------- */
const teamNum=t=>{if(typeof t==='number')return t;const m=String(t==null?'':t).match(/(\d)\s*$/);return m?Number(m[1]):null};
/* Nota (S/A/B/C/D) e posição (#1–#12) de cada jogador DENTRO da partida. Fórmula própria (não é a do Tracklock):
   compara cada jogador com a média dos 12 em 4 coisas — abates+assistências/2 (30%), mortes (20%), souls (25%) e dano (25%;
   se a API não trouxe o dano, 40% / 25% / 35%). 100 = média da partida. S ≥ 135 · A ≥ 112 · B ≥ 92 · C ≥ 72 · D abaixo. */
function rate(ps){
  if(!ps||ps.length<2)return;
  const n=ps.length,avg=f=>ps.reduce((s,p)=>s+f(p),0)/n,cl=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const imp=p=>p.k+p.a*0.5,aI=avg(imp)||1,aD=avg(p=>p.d),aN=avg(p=>p.nw)||1;
  const hasDmg=ps.every(p=>p.dmg!=null&&p.dmg>=0),aG=hasDmg?(avg(p=>p.dmg)||1):1;
  ps.forEach(p=>{
    const c=[cl(imp(p)/aI,0,2.5),cl((aD+.5)/(p.d+.5),0,2),cl(p.nw/aN,0,2)],W=hasDmg?[.30,.20,.25]:[.40,.25,.35];
    let v=c.reduce((s,x,i)=>s+x*W[i],0);
    if(hasDmg)v+=cl(p.dmg/aG,0,2.5)*.25;
    p.score=Math.round(v*100);
    p.grade=p.score>=135?'S':p.score>=112?'A':p.score>=92?'B':p.score>=72?'C':'D';
  });
  ps.slice().sort((a,b)=>b.score-a.score||b.nw-a.nw).forEach((p,i)=>{p.pos=i+1});
}
async function match(id){
  const j=await get('api','/v1/matches/'+id+'/metadata','match');
  const mi=(j&&j.match_info)||j||{};
  const players=arr(mi.players).filter(p=>p&&typeof p==='object').map(p=>{
    const st=Array.isArray(p.stats)?p.stats:[],last=st[st.length-1]||{};
    return{id:p.account_id,hero:p.hero_id,team:teamNum(p.team),
      k:p.kills??last.kills??0,d:p.deaths??last.deaths??0,a:p.assists??last.assists??0,
      nw:p.net_worth??last.net_worth??0,lh:p.last_hits??last.creep_kills??0,dn:p.denies??last.denies??0,
      lvl:p.level??null,dmg:last.player_damage??null,heal:last.player_healing??null,
      series:st.map(s=>({t:s.time_stamp_s,nw:s.net_worth})).filter(s=>s.t!=null&&s.nw!=null),
      items:arr(p.items).filter(i=>i&&i.item_id&&!i.sold_time_s).map(i=>i.item_id),
      inv:arr(p.items).filter(i=>i&&i.item_id).map(i=>({id:i.item_id,t:Number(i.game_time_s)||0,sold:Number(i.sold_time_s)||0})).sort((a,b)=>a.t-b.t)};
  });
  rate(players);
  return{id,players,dur:mi.duration_s||0,t:(mi.start_time||0)*1000,win:teamNum(mi.winning_team),mode:mi.match_mode,gmode:mi.game_mode,mk:modeKey(mi.match_mode,mi.game_mode)};
}
/* O que um jogador fez numa partida (herói, resultado, build, nota e posição). Fica guardado 60 dias no navegador;
   alimenta a nota do histórico e o separador Itens do perfil com um único pedido por partida. */
async function myBuild(mid,acct){
  const k='mm:'+mid+':'+acct,c=lcGet(k,60*864e5);
  if(c)return c;
  const M=await match(mid);
  const p=M.players.find(x=>String(x.id)===String(acct));
  const v=p?{hero:p.hero,win:M.win==null?null:M.win===p.team,inv:p.inv.map(x=>[x.id,x.t,x.sold]),
    grade:p.grade||null,pos:p.pos||null,score:p.score||null,n:M.players.length}:{none:1};
  lcSet(k,v);
  return v;
}
/* Nota e posição de um jogador numa partida, para a lista do histórico. */
async function myRating(mid,acct){
  const v=await myBuild(mid,acct);
  return v.none||!v.grade?null:{grade:v.grade,pos:v.pos,score:v.score,n:v.n};
}
/* Vantagem de souls da equipa 0 sobre a equipa 1, ao longo do tempo. */
function leadSeries(players){
  const ts=[...new Set(players.flatMap(p=>p.series.map(s=>s.t)))].sort((a,b)=>a-b);
  if(!ts.length)return[];
  const at=(p,t)=>{let v=0;for(const s of p.series){if(s.t<=t)v=s.nw;else break}return v};
  return ts.map(t=>{let a=0,b=0;players.forEach(p=>{const v=at(p,t);if(p.team===0)a+=v;else if(p.team===1)b+=v});return{t,lead:a-b}});
}


/* ---------- partidas em direto ---------- */
/* A Valve só publica partidas públicas com ~1–2 min de atraso. ids: filtra por jogadores (account IDs). */
function normActive(m){
  return{id:m.match_id,t:(m.start_time||0)*1000,dur:m.duration_s||null,
    nw0:m.net_worth_team_0??null,nw1:m.net_worth_team_1??null,
    badge0:m.average_badge_team0??null,badge1:m.average_badge_team1??null,
    spectators:m.spectators??null,mode:m.match_mode??m.game_mode??null,mk:modeKey(m.match_mode,m.game_mode),
    players:arr(m.players).map(p=>({id:p.account_id,hero:p.hero_id,team:teamNum(p.team)}))};
}
async function active(ids){
  ids=(ids||[]).filter(Boolean);
  const list=j=>arr(j).filter(m=>m&&m.match_id!=null).map(normActive);
  if(!ids.length)return list(await get('api','/v1/matches/active','active'));
  /* 1) filtro no servidor (enviamos os dois nomes de parâmetro; o que não existir é ignorado) */
  const q='?account_ids='+ids.join(',')+'&account_id='+ids.join(',');
  let r=[];
  try{r=list(await get('api','/v1/matches/active'+q,'active'))}catch(e){}
  /* o servidor pode ignorar o filtro e devolver as principais: só aceitamos o que contém o jogador */
  r=r.filter(m=>m.players.some(p=>ids.includes(Number(p.id))));
  if(r.length)return r;
  /* 2) plano B: lista completa sem filtro, filtrada aqui */
  const all=list(await get('api','/v1/matches/active','active'));
  return all.filter(m=>m.players.some(p=>ids.includes(Number(p.id))));
}

/* ---------- K/D/A em direto (transmissão da partida, via SSE) ----------
   GET /v1/matches/{id}/live/demo/events?subscribed_entities=player_controller,team
   O formato exato das mensagens não está confirmado: lemos qualquer objeto que tenha kills/deaths/assists
   e guardamos as primeiras mensagens em bruto para depuração. */
function walk(o,cb,depth){
  depth=depth||0;
  if(!o||typeof o!=='object'||depth>6)return;
  if(Array.isArray(o)){o.forEach(x=>walk(x,cb,depth+1));return}
  if('kills' in o||'deaths' in o||'assists' in o)cb(o);
  for(const k in o)walk(o[k],cb,depth+1);
}
function acct(o){
  const v=o.account_id??o.steam_id??o.steamid;
  if(v==null)return null;
  try{const b=BigInt(v);return Number(b>0xFFFFFFFFn?b-OFF:b)}catch(e){return null}
}
function liveRecord(o){
  const id=acct(o),key=id??o.steam_name??o.entity_index??o.index??o.hero_id;
  if(key==null)return null;
  return{key:String(key),id,hero:o.hero_id??null,name:o.steam_name??o.player_name??null,
    k:o.kills??null,d:o.deaths??null,a:o.assists??null,nw:o.net_worth??null,dmg:o.hero_damage??null,team:teamNum(o.team??o.team_num)};
}
async function liveEvents(id,h){
  const path='/v1/matches/'+encodeURIComponent(id)+'/live/demo/events?subscribed_entities=player_controller,team';
  const rs=routes('api',path);
  let lastErr;
  for(const c of rs){
    try{
      h.onStatus('a ligar…');
      const r=await fetch(c.u,{signal:h.signal,headers:{Accept:'text/event-stream'}});
      if(c.local&&!r.headers.get('x-ga-proxy'))throw new TypeError('sem proxy local');
      if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}
      if(!r.body||!r.body.getReader)throw new TypeError('sem streaming');
      h.onStatus('a receber');
      const rd=r.body.getReader(),dec=new TextDecoder();
      let buf='',ended=false;
      for(;;){
        const{done,value}=await rd.read();
        if(done)break;
        buf+=dec.decode(value,{stream:true});
        const parts=buf.split(/\r?\n\r?\n/);buf=parts.pop();
        for(const blk of parts){
          let name='',data=[];
          blk.split(/\r?\n/).forEach(l=>{if(l.startsWith('event:'))name=l.slice(6).trim();else if(l.startsWith('data:'))data.push(l.slice(5).replace(/^ /,''))});
          const text=data.join('\n');
          if(!name&&!text)continue;
          h.onRaw(name,text);
          if(name==='end'){ended=true;continue}
          let j;try{j=JSON.parse(text)}catch(e){continue}
          walk(j,o=>{const rec=liveRecord(o);if(rec)h.onRecord(rec)});
        }
      }
      h.onStatus(ended?'terminada':'ligação fechada');
      return;
    }catch(e){
      if(e&&e.name==='AbortError')throw e;
      if(e.status)throw e;
      lastErr=e;
    }
  }
  const e=new Error('network');e.network=true;e.cause=lastErr;throw e;
}

/* ---------- estatísticas globais (meta), itens contra heróis e amigos ---------- */
const qs=o=>Object.entries(o).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
/* f: {badge: rank médio mínimo (ex. 91 = Phantom 1+), days: janela em dias, mode: 'ranked,unranked'} */
function filt(f){
  f=f||{};
  const o={game_mode:'normal',match_mode:f.mode||'ranked,unranked'};
  if(f.badge)o.min_average_badge=f.badge;
  o.min_unix_timestamp=Math.floor(Date.now()/86400000)*86400-(f.days||14)*86400; // alinhado ao dia (ajuda a cache)
  return o;
}
/* Cópia de reserva no Firestore: SÓ LEITURA a partir do site (quem escreve é o GitHub Action em scripts/). */
async function fbDoc(id){
  const c=GA.config&&GA.config.firebase;
  if(!c||!c.projectId||!c.apiKey)return null;
  try{
    const r=await fetch('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(c.projectId)+'/databases/(default)/documents/cache/'+encodeURIComponent(id)+'?key='+encodeURIComponent(c.apiKey));
    if(!r.ok)return null;
    const f=(await r.json()).fields||{},at=Number((f.at&&(f.at.integerValue||f.at.doubleValue))||0),v=JSON.parse(f.json.stringValue);
    GA.stale={at,id};
    return{v,at};
  }catch(e){return null}
}
const CK='ga_c1:';
function lcGet(k,ttl){try{const j=JSON.parse(localStorage.getItem(CK+k));if(j&&Date.now()-j.t<ttl)return j.v}catch(e){}return null}
function lcSet(k,v){
  try{localStorage.setItem(CK+k,JSON.stringify({t:Date.now(),v}))}
  catch(e){try{Object.keys(localStorage).filter(x=>x.startsWith(CK)).forEach(x=>localStorage.removeItem(x))}catch(e2){}}
}
async function cached(key,ttl,fn){const c=lcGet(key,ttl);if(c)return c;const v=await fn();lcSet(key,v);return v}
function buyTime(r){
  for(const k of['avg_buy_time_s','avg_buy_time','average_buy_time_s','avg_buy_time_relative'])if(typeof r[k]==='number')return r[k];
  for(const k in r)if(/buy/i.test(k)&&/time/i.test(k)&&typeof r[k]==='number')return r[k];
  return null;
}
const H3=3*3600e3;
async function heroStats(f){
  const o=Object.assign(filt(f),{min_hero_matches:10});
  try{
    return await cached('hs:'+qs(o),H3,async()=>arr(await get('api','/v1/analytics/hero-stats?'+qs(o),'hero-stats'))
      .map(r=>({hero:r.hero_id,m:r.matches??r.matches_played??((r.wins||0)+(r.losses||0)),w:r.wins??0})).filter(r=>r.hero!=null&&r.m>0));
  }catch(e){
    const fb=await fbDoc('hs_b'+((f&&f.badge)||0)+'_d'+((f&&f.days)||14));
    if(fb)return fb.v;
    throw e;
  }
}
/* heroId: filtra pelo herói; enemyId: só partidas em que esse herói estava na equipa contrária. */
async function itemStats(heroId,enemyId,f,lane){
  const o=Object.assign(filt(f),{hero_ids:heroId||undefined,enemy_hero_ids:enemyId||undefined,same_lane_filter:lane?'true':undefined});
  let rows;
  try{
    rows=await cached('is:'+qs(o),H3,async()=>arr(await get('api','/v1/analytics/item-stats?'+qs(o),'item-stats'+(enemyId?':'+enemyId:'')))
      .map(r=>({item:r.item_id,m:r.matches??((r.wins||0)+(r.losses||0)),w:r.wins??0,t:buyTime(r)})).filter(r=>r.item!=null&&r.m>0));
  }catch(e){
    /* a cópia só tem a base de cada herói (sem inimigo nem lane) */
    const fb=(!enemyId&&!lane&&heroId)?await fbDoc('is_h'+heroId+'_b'+((f&&f.badge)||0)+'_d'+((f&&f.days)||14)):null;
    if(!fb)throw e;
    rows=fb.v;
  }
  /* O tempo de compra deve vir em segundos; se os valores forem todos pequenos, assume minutos. */
  const mx=Math.max(0,...rows.map(r=>r.t||0));
  return mx>0&&mx<200?rows.map(r=>({...r,t:r.t==null?null:r.t*60})):rows;
}
async function counterStats(f){
  const o=Object.assign(filt(f),{min_matches:10});
  return cached('cs:'+qs(o),H3,async()=>arr(await get('api','/v1/analytics/hero-counter-stats?'+qs(o),'hero-counter-stats'))
    .map(r=>({h:r.hero_id,e:r.enemy_hero_id??r.counter_hero_id,m:r.matches_played??r.matches??((r.wins||0)+(r.losses||0)),w:r.wins??0})).filter(r=>r.h!=null&&r.e!=null));
}
/* Contra quem o jogador mais joga (equipa adversária). */
async function enemyStats(id){
  return cached('es:'+id,3600e3,async()=>arr(await get('api','/v1/players/'+id+'/enemy-stats','enemies:'+id))
    .map(r=>({id:r.enemy_id??r.enemy_account_id??r.account_id,m:r.matches_played??(Array.isArray(r.matches)?r.matches.length:r.matches)??0,w:r.wins??0})).filter(r=>r.id!=null)
    .sort((a,b)=>b.m-a.m).slice(0,60));
}
/* Com quem o jogador mais joga (companheiros de equipa). */
async function mateStats(id){
  return cached('ms:'+id,3600e3,async()=>arr(await get('api','/v1/players/'+id+'/mate-stats','mates:'+id))
    .map(r=>({id:r.mate_id??r.mate_account_id??r.account_id,m:r.matches_played??r.matches??0,w:r.wins??0})).filter(r=>r.id!=null)
    .sort((a,b)=>b.m-a.m).slice(0,60));
}

const cacheAssets={};
/* Os dados de heróis/itens quase não mudam: guarda-os 24 h no navegador e nunca guarda uma falha. */
async function assetMap(path,label){
  if(cacheAssets[path])return cacheAssets[path];
  const key='as:'+path,hit=lcGet(key,24*3600e3);
  if(hit&&Object.keys(hit).length){return cacheAssets[path]=hit}
  let lastErr=null;
  for(let i=0;i<2;i++){
    try{
      const map={};
      arr(await get('assets',path,label)).forEach(h=>{if(h&&h.id!=null)map[h.id]=h});
      if(Object.keys(map).length){GA.assetErr=null;lcSet(key,map);return cacheAssets[path]=map}
      lastErr=new Error('resposta vazia');
    }catch(e){lastErr=e;await sleep(600)}
  }
  const fb=await fbDoc('assets_'+label);
  if(fb&&arr(fb.v).length){const map={};arr(fb.v).forEach(h=>{if(h&&h.id!=null)map[h.id]=h});if(Object.keys(map).length){GA.assetErr=null;return cacheAssets[path]=map}}
  GA.assetErr=path+': '+(lastErr&&(lastErr.status?'HTTP '+lastErr.status:lastErr.network?'sem ligação / bloqueado (CORS)':lastErr.message)||'erro');
  return{}; /* não fica em cache: a próxima abertura volta a tentar */
}
const imgOf=im=>{
  im=im||{};
  for(const k of['icon_hero_card','icon_image_small','icon_hero_card_webp','icon_image_small_webp','minimap_image','minimap_image_webp','top_bar_image','top_bar_image_webp'])
    if(typeof im[k]==='string'&&/^https:\/\//.test(im[k]))return im[k];
  return Object.values(im).find(v=>typeof v==='string'&&/^https:\/\/.+\.(png|webp|jpg|jpeg|svg)/i.test(v))||'';
};
async function heroes(){
  const raw=await assetMap('/v2/heroes','heroes'),map={};
  Object.values(raw).forEach(h=>{map[h.id]={name:h.name||h.class_name||('Herói #'+h.id),icon:imgOf(h.images)}});
  return map;
}
/* Informação dos itens (nome, tier 1–4, tipo). O tier vem dos dados do jogo; se faltar, deduz-se do preço. */
const tierOf=i=>{
  for(const k of['item_tier','tier']){
    const v=i[k];
    if(typeof v==='number'&&v>=1&&v<=4)return v;
    if(typeof v==='string'){const m=v.match(/([1-4])\s*$/);if(m)return Number(m[1])}
  }
  const c=Number(i.cost);
  if(Number.isFinite(c)&&c>0)return c<=1000?1:c<=2800?2:c<=5600?3:4;
  return null;
};
const SLOTS={weapon:'Arma',armor:'Vitalidade',vitality:'Vitalidade',tech:'Espírito',spirit:'Espírito'};
const slotOf=i=>{const v=String(i.item_slot_type||i.slot||'').toLowerCase();return SLOTS[v]||null};
const itemImg=i=>{
  for(const k of['shop_image_small','shop_image_small_webp','image','image_webp','shop_image','shop_image_webp'])
    if(typeof i[k]==='string'&&/^https:\/\//.test(i[k]))return i[k];
  const im=i.images;
  return im&&typeof im==='object'?(Object.values(im).find(v=>typeof v==='string'&&/^https:\/\/.+\.(png|webp|jpg|jpeg|svg)/i.test(v))||''):'';
};
async function itemInfo(){
  const raw=await assetMap('/v2/items','items'),map={};
  const byCls={};
  Object.values(raw).forEach(i=>{map[i.id]={name:i.name,tier:tierOf(i),slot:slotOf(i),cost:i.cost??null,img:itemImg(i),comps:i.component_items||i.components||[]};if(i.class_name)byCls[i.class_name]=i.id});
  /* ligações: componentes (itens de tier mais baixo) que este item exige para ser comprado */
  Object.values(map).forEach(m=>{m.comps=(m.comps||[]).map(c=>typeof c==='number'?c:byCls[c]).filter(x=>x!=null&&map[x])});
  return map;
}
async function items(){
  const info=await itemInfo(),map={};
  Object.keys(info).forEach(k=>{map[k]=info[k].name});
  return map;
}

GA.deadlock={MODES,TIERS,modeKey,parseId,toSteam64,searchName,profile,profiles,rank,rankEstimate,rankImages,rankImg,badge,history,match,myBuild,myRating,enemyStats,leadSeries,active,liveEvents,heroes,items,itemInfo,heroStats,itemStats,counterStats,mateStats};
})();
