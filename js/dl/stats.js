/* Estatísticas genéricas (servem para Deadlock e, mais tarde, CS2).
   Recebe partidas normalizadas: {t, hero, won (true/false/null), k, d, a, nw, dur} */
(function(){
'use strict';
const GA=window.GA=window.GA||{};
const sum=a=>a.reduce((x,y)=>x+y,0);
const mean=a=>a.length?sum(a)/a.length:0;
const std=a=>{if(a.length<2)return 0;const m=mean(a);return Math.sqrt(sum(a.map(x=>(x-m)**2))/(a.length-1))};
const kda=(k,d,a)=>(k+a)/Math.max(1,d);
const rolling=(a,w)=>a.map((_,i)=>mean(a.slice(Math.max(0,i-w+1),i+1)));

function summarize(ms){
  const n=ms.length;
  if(!n)return{n:0};
  const known=ms.filter(m=>m.won===true||m.won===false);
  const wins=known.filter(m=>m.won).length;
  const per=ms.map(m=>kda(m.k,m.d,m.a));
  const cv=mean(per)?std(per)/mean(per):0;
  return{
    n,wins,known:known.length,
    wr:known.length?wins/known.length:null,
    k:mean(ms.map(m=>m.k)),d:mean(ms.map(m=>m.d)),a:mean(ms.map(m=>m.a)),
    kda:kda(sum(ms.map(m=>m.k)),sum(ms.map(m=>m.d)),sum(ms.map(m=>m.a))),
    nw:mean(ms.map(m=>m.nw)),dur:mean(ms.map(m=>m.dur)),
    /* Consistência provisória: 100 = KDA igual em todas as partidas; desce com a variação (coef. de variação). */
    consistency:n>=5?Math.round(Math.max(0,Math.min(100,100*(1-cv/1.5)))):null,
    per
  };
}

function byHero(ms){
  const g=new Map();
  ms.forEach(m=>{
    const r=g.get(m.hero)||{hero:m.hero,n:0,wins:0,known:0,k:0,d:0,a:0};
    r.n++;r.k+=m.k;r.d+=m.d;r.a+=m.a;
    if(m.won===true||m.won===false){r.known++;if(m.won)r.wins++}
    g.set(m.hero,r);
  });
  return[...g.values()].map(r=>({...r,wr:r.known?r.wins/r.known:null,kda:kda(r.k,r.d,r.a)})).sort((x,y)=>y.n-x.n);
}

GA.stats={sum,mean,std,kda,rolling,summarize,byHero};
})();
