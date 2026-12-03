/* Gerador de códigos de build do Deadlock (para colar no editor de builds do jogo).
   Formato (não documentado pela Valve, descoberto por terceiros): Base64( Zstandard( Protobuf ) ).
   Aqui o Zstandard é escrito com blocos "raw" (sem compressão), que são válidos e que o jogo aceita.
   Referência do formato: github.com/JoniSmiff/Deadlock-Browser-Build-Maker */
(function(){
'use strict';
const GA=window.GA=window.GA||{};
const te=new TextEncoder();

function varint(n){
  let v=BigInt(n);const o=[];
  while(v>=0x80n){o.push(Number(v&0x7Fn)|0x80);v>>=7n}
  o.push(Number(v));return o;
}
class W{
  constructor(){this.b=[]}
  push(a){for(let i=0;i<a.length;i++)this.b.push(a[i]);return this}
  v(f,n){return this.push(varint((f<<3)|0)).push(varint(n))}
  s(f,str){const d=te.encode(str);return this.push(varint((f<<3)|2)).push(varint(d.length)).push(d)}
  m(f,w){return this.push(varint((f<<3)|2)).push(varint(w.b.length)).push(w.b)}
  f32(f,x){const dv=new DataView(new ArrayBuffer(4));dv.setFloat32(0,x,true);return this.push(varint((f<<3)|5)).push(new Uint8Array(dv.buffer))}
}

function zstdRaw(data){
  const n=data.length,out=[0x28,0xB5,0x2F,0xFD];
  if(n>131071)throw new Error('Build demasiado grande');
  if(n<256){out.push(0x20,n)}                                   // single segment, tamanho em 1 byte
  else if(n<65792){out.push(0x60,(n-256)&255,(n-256)>>8)}       // tamanho em 2 bytes (valor-256)
  else out.push(0xA0,n&255,(n>>8)&255,(n>>16)&255,(n>>24)&255);
  const h=(n<<3)|1;                                              // último bloco, tipo raw, tamanho n
  out.push(h&255,(h>>8)&255,(h>>16)&255);
  const r=new Uint8Array(out.length+n);r.set(out);r.set(data,out.length);
  return r;
}
function b64(u8){let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)}

/* o: {heroId, name, desc, categories:[{name, desc, items:[{id, note}]}]} */
function make(o){
  const cats=(o.categories||[]).filter(c=>c.items&&c.items.length).map(c=>{
    const w=new W();
    c.items.forEach(it=>{
      const iw=new W().v(1,it.id);
      if(it.note){iw.s(2,String(it.note).slice(0,80));iw.v(4,0)}
      w.m(1,iw);
    });
    w.s(2,String(c.name).slice(0,40));
    if(c.desc)w.s(3,String(c.desc).slice(0,120));
    w.f32(4,12+81.75*Math.min(c.items.length,13));
    return w;
  });
  const det=new W();cats.forEach(c=>det.m(1,c));
  const top=new W().v(1,1).v(2,o.heroId).v(4,Math.floor(Date.now()/1000)).s(5,String(o.name).slice(0,60));
  if(o.desc)top.s(6,String(o.desc).slice(0,300));
  top.m(10,det);
  const bytes=Uint8Array.from(top.b);
  return{code:b64(zstdRaw(bytes)),size:bytes.length,tooBig:bytes.length>16000};
}
GA.build={make};
})();
