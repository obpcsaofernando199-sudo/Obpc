/* ═══ BANNER 3D REALISTA — OBPC Jd. São Fernando ═══
   Desenha banners parados (sem animação) com material de verdade: parede de madeira com lâmpada,
   placa de latão gravada e parafusada, papel preso com tachinha, folhinha de calendário e letras de metal em relevo.
   Só imagens de Bíblia (nada de cruz ou santos).
   Uso:  Banner3D.aniversario(canvas, {nome, msg, rodape, foto, tema})  -> Promise
         Banner3D.culto(canvas, {titulo, versiculo, referencia, dia, data, horario, local, tema}) -> Promise */
(function(){
'use strict';
var FONTES='https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=EB+Garamond:ital,wght@0,600;0,700;1,500;1,600&family=Manrope:wght@500;600;700;800&display=swap';
var BIBLIAS=['photo-1499652848871-1527a310b13a','photo-1772939119762-98d63c75b337','photo-1777421389250-b8488f933832','photo-1772939119764-7aac08ea201c','photo-1777421389268-ebefab72e96d'].map(function(id){return 'https://images.unsplash.com/'+id+'?w=1400&q=80&fm=jpg&fit=crop';});

var _css=null;
function fontesProntas(){
  /* espera primeiro a folha de estilo das fontes; sem isso o primeiro banner saía com letra comum */
  if(!_css)_css=new Promise(function(r){var l=document.createElement('link');l.rel='stylesheet';l.href=FONTES;l.setAttribute('data-b3d','1');l.onload=l.onerror=r;document.head.appendChild(l);});
  if(!document.fonts||!document.fonts.load)return Promise.resolve();
  var t=["900 100px 'Cinzel'","700 60px 'Cinzel'","600 40px 'EB Garamond'","700 40px 'EB Garamond'","italic 500 40px 'EB Garamond'","italic 600 40px 'EB Garamond'","700 40px 'Manrope'","800 40px 'Manrope'"];
  return Promise.race([_css.then(function(){return Promise.all(t.map(function(f){return document.fonts.load(f,'Aãç').catch(function(){});}));}),new Promise(function(r){setTimeout(r,4000);})]);
}
function carregar(src){return new Promise(function(ok,no){if(!src)return no();var im=new Image();if(!/^data:/.test(src))im.crossOrigin='anonymous';im.onload=function(){ok(im);};im.onerror=no;im.src=src;setTimeout(no,9000);});}
/* fotos dos materiais (pasta fotos-real, ao lado deste arquivo) */
var BASE=(function(){var s=document.currentScript&&document.currentScript.src;return s?s.replace(/[^\/]*$/,''):'';})();
var _mat={};
function material(n){if(!_mat[n])_mat[n]=carregar(BASE+'fotos-real/'+n+'.webp').catch(function(){delete _mat[n];return null;});return _mat[n];}
function rnd(seed){var s=seed>>>0||1;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function hashStr(t){var h=2166136261;t=String(t||'');for(var i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
function hexRgb(h){h=h.replace('#','');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];}
function rgba(h,a){var c=hexRgb(h);return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')';}

function fotoNitida(g,im,x,y,w,h){var esc=Math.max(w/im.width,h/im.height),iw=im.width*esc,ih=im.height*esc;g.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih);}

function vinheta(g,W,H,forca){var v=g.createRadialGradient(W/2,H*0.45,H*0.25,W/2,H*0.5,H*0.85);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,'+(forca||.7)+')');g.fillStyle=v;g.fillRect(0,0,W,H);}
function grao(g,W,H,seed){var R=rnd(seed),c=document.createElement('canvas');c.width=160;c.height=160;var cg=c.getContext('2d'),d=cg.createImageData(160,160);for(var i=0;i<d.data.length;i+=4){var v=128+(R()-.5)*60;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=14;}cg.putImageData(d,0,0);g.save();g.fillStyle=g.createPattern(c,'repeat');g.globalCompositeOperation='overlay';g.fillRect(0,0,W,H);g.restore();}

/* ouro metálico para preencher letras e molduras */
function ouro(g,y,h,paleta){var p=paleta||OURO,lg=g.createLinearGradient(0,y,0,y+h);lg.addColorStop(0,p[0]);lg.addColorStop(.28,p[1]);lg.addColorStop(.5,p[2]);lg.addColorStop(.56,p[3]);lg.addColorStop(.8,p[1]);lg.addColorStop(1,p[4]);return lg;}
var OURO=['#FFF6D5','#F6D27A','#C8902E','#E9B655','#8A5A10'];
var ROSE=['#FFF1EA','#F3C4B2','#C98470','#E5A894','#7E4535'];
var PRATA=['#FFFFFF','#E3E8F0','#9AA4B5','#C7CEDA','#5D6678'];

/* texto em relevo 3D: sombra no chão, corpo com profundidade, face metálica e brilho */
function texto3D(g,txt,x,y,fonte,tam,op){
  op=op||{};var prof=op.prof||Math.round(tam*0.09),pal=op.paleta||OURO,esp=op.esp||0;
  g.save();g.font=fonte;g.textAlign=op.align||'center';g.textBaseline='alphabetic';
  if(esp&&'letterSpacing' in g)g.letterSpacing=esp+'px';
  // sombra projetada
  g.save();g.shadowColor='rgba(0,0,0,.75)';g.shadowBlur=tam*.45;g.shadowOffsetY=tam*.22;g.fillStyle='rgba(0,0,0,.6)';g.fillText(txt,x,y+prof);g.restore();
  // corpo (extrusão)
  for(var i=prof;i>0;i--){var k=i/prof;g.fillStyle='rgb('+Math.round(70+60*(1-k))+','+Math.round(42+38*(1-k))+','+Math.round(8+10*(1-k))+')';if(pal===PRATA)g.fillStyle='rgb('+Math.round(50+60*(1-k))+','+Math.round(56+60*(1-k))+','+Math.round(70+60*(1-k))+')';if(pal===ROSE)g.fillStyle='rgb('+Math.round(90+60*(1-k))+','+Math.round(44+40*(1-k))+','+Math.round(34+30*(1-k))+')';g.fillText(txt,x+i*0.25,y+i);}
  // contorno fino escuro para nitidez (antes da face, para não riscar a letra por dentro)
  g.lineWidth=Math.max(2,tam*0.024);g.strokeStyle='rgba(60,35,5,.6)';g.strokeText(txt,x,y);
  // face
  g.fillStyle=ouro(g,y-tam*.85,tam,pal);g.fillText(txt,x,y);
  // brilho na metade de cima
  g.save();g.globalCompositeOperation='source-atop';var hl=g.createLinearGradient(0,y-tam*.85,0,y-tam*.3);hl.addColorStop(0,'rgba(255,255,255,.55)');hl.addColorStop(1,'rgba(255,255,255,0)');g.restore();
  g.save();g.beginPath();g.rect(0,y-tam*.95,g.canvas.width,tam*.5);g.clip();g.globalAlpha=.35;g.fillStyle='#fff';g.fillText(txt,x,y);g.restore();
  g.fillStyle=ouro(g,y-tam*.85,tam,pal);g.globalAlpha=.55;g.fillText(txt,x,y);g.globalAlpha=1;
  g.restore();
}
function ajustarFonte(g,txt,max,tamMax,tamMin,fam){var t=tamMax;g.font=fam.replace('$',t);while(t>tamMin&&g.measureText(txt).width>max){t-=2;g.font=fam.replace('$',t);}return t;}
function quebrar(g,txt,max){var p=String(txt||'').split(/\s+/),ls=[],l='';p.forEach(function(w){var t=l?l+' '+w:w;if(g.measureText(t).width>max&&l){ls.push(l);l=w;}else l=t;});if(l)ls.push(l);return ls;}
/* não deixa uma palavrinha ("E", "DE") sozinha numa linha */
function juntarCurtas(ls){var o=[];for(var i=0;i<ls.length;i++){if(ls[i].length<=3&&i+1<ls.length){ls[i+1]=ls[i]+' '+ls[i+1];continue;}if(ls[i].length<=3&&o.length){o[o.length-1]+=' '+ls[i];continue;}o.push(ls[i]);}return o;}
/* sombra + forma cheia */
function peca(g,x,y,w,h,r,cor,sombra){g.save();g.shadowColor='rgba(0,0,0,.72)';g.shadowBlur=sombra||34;g.shadowOffsetY=(sombra||34)*.55;rr(g,x,y,w,h,r);g.fillStyle=cor;g.fill();g.restore();}
/* parafuso de fenda reta */
function parafuso(g,x,y,r,ang,pal){
  g.save();g.translate(x,y);g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=r*.6;g.shadowOffsetY=r*.25;
  var f=g.createRadialGradient(-r*.35,-r*.45,r*.1,0,0,r*1.05);f.addColorStop(0,pal[0]);f.addColorStop(.45,pal[1]);f.addColorStop(1,pal[4]);
  g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fillStyle=f;g.fill();g.shadowColor='transparent';g.lineWidth=1.5;g.strokeStyle='rgba(40,22,2,.6)';g.stroke();
  g.rotate(ang);g.fillStyle='rgba(30,16,2,.9)';g.fillRect(-r*.8,-r*.13,r*1.6,r*.26);g.fillStyle='rgba(255,250,225,.55)';g.fillRect(-r*.78,r*.13,r*1.56,r*.09);g.restore();
}
/* metal escovado: faixas de brilho + riscos finos */
function metal(g,x,y,w,h,r,pal,seed){
  peca(g,x,y,w,h,r,pal[4],38);
  var lg=g.createLinearGradient(x,y,x+w,y+h);lg.addColorStop(0,pal[1]);lg.addColorStop(.22,pal[0]);lg.addColorStop(.45,pal[3]);lg.addColorStop(.62,pal[1]);lg.addColorStop(.8,pal[2]);lg.addColorStop(1,pal[3]);
  g.save();rr(g,x,y,w,h,r);g.clip();g.fillStyle=lg;g.fillRect(x,y,w,h);
  var R=rnd(seed||9);for(var i=0;i<h*1.1;i++){g.fillStyle=R()>.5?'rgba(255,255,255,'+(R()*.13)+')':'rgba(70,40,0,'+(R()*.11)+')';g.fillRect(x+R()*w*.5-w*.1,y+R()*h,w*(.3+R()*.8),1);}
  var b=g.createLinearGradient(0,y,0,y+h);b.addColorStop(0,'rgba(255,255,255,.35)');b.addColorStop(.12,'rgba(255,255,255,0)');b.addColorStop(.86,'rgba(0,0,0,0)');b.addColorStop(1,'rgba(40,20,0,.35)');g.fillStyle=b;g.fillRect(x,y,w,h);g.restore();
  rr(g,x+1.5,y+1.5,w-3,h-3,r);g.lineWidth=3;var e=g.createLinearGradient(0,y,0,y+h);e.addColorStop(0,'rgba(255,253,235,.95)');e.addColorStop(1,'rgba(60,34,2,.8)');g.strokeStyle=e;g.stroke();
}
/* placa de latão (ou cobre, ou prata) com parafusos nos cantos */
function chapa(g,x,y,w,h,pal,o){
  o=o||{};metal(g,x,y,w,h,o.r||14,pal,o.seed);
  if(o.risco!==false){rr(g,x+13,y+13,w-26,h-26,Math.max(4,(o.r||14)-6));g.lineWidth=2.5;g.strokeStyle='rgba(66,36,2,.6)';g.stroke();rr(g,x+14.5,y+14.5,w-29,h-29,Math.max(4,(o.r||14)-6));g.lineWidth=1.2;g.strokeStyle='rgba(255,250,225,.6)';g.stroke();}
  var k=o.pr||11,m=o.pm||34,a=[.5,-.7,1.1,-.25];(o.dois?[[x+m,y+h/2],[x+w-m,y+h/2]]:[[x+m,y+m],[x+w-m,y+m],[x+m,y+h-m],[x+w-m,y+h-m]]).forEach(function(q,i){parafuso(g,q[0],q[1],k,a[i],pal);});
}
/* texto gravado no metal (baixo-relevo) */
function gravado(g,txt,x,y,fonte,align,esp){
  g.save();g.font=fonte;g.textAlign=align||'center';if(esp&&'letterSpacing' in g){g.letterSpacing=esp+'px';if(g.textAlign==='center')x+=esp/2;}
  g.fillStyle='rgba(255,252,232,.85)';g.fillText(txt,x,y+2.5);g.fillStyle='#2E1802';g.fillText(txt,x,y);g.restore();
}
/* folha de papel presa com tachinhas */
function papel(g,x,y,w,h,pal,seed){
  peca(g,x,y,w,h,4,'#E9D9B4',40);
  g.save();rr(g,x,y,w,h,4);g.clip();var l=g.createLinearGradient(x,y,x+w*.4,y+h);l.addColorStop(0,'#FFFAEB');l.addColorStop(.6,'#F8EDD2');l.addColorStop(1,'#E6D3A8');g.fillStyle=l;g.fillRect(x,y,w,h);
  var R=rnd(seed||5);for(var i=0;i<260;i++){g.fillStyle='rgba(120,80,20,'+(R()*.09)+')';g.fillRect(x+R()*w,y+R()*h,1+R()*14,1);}
  var b=g.createRadialGradient(x+w/2,y+h/2,Math.min(w,h)*.4,x+w/2,y+h/2,w*.62);b.addColorStop(0,'rgba(120,75,15,0)');b.addColorStop(1,'rgba(120,75,15,.2)');g.fillStyle=b;g.fillRect(x,y,w,h);g.restore();
  [[x+30,y+28],[x+w-30,y+28]].forEach(function(q){g.save();g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=9;g.shadowOffsetX=4;g.shadowOffsetY=8;var f=g.createRadialGradient(q[0]-4,q[1]-5,1,q[0],q[1],13);f.addColorStop(0,pal[0]);f.addColorStop(.5,pal[1]);f.addColorStop(1,pal[4]);g.fillStyle=f;g.beginPath();g.arc(q[0],q[1],12,0,Math.PI*2);g.fill();g.restore();});
}
/* folhinha de calendário: faixa vermelha com o mês, dia grande no papel */
function folhinha(g,x,y,w,h,dia,mes){
  for(var i=3;i>=0;i--)peca(g,x+i*2,y+i*5,w-i*4,h,8,i?'#D8C9A6':'#FFFAEC',i===3?24:3);
  g.save();rr(g,x,y,w,h,8);g.clip();var p=g.createLinearGradient(0,y,0,y+h);p.addColorStop(0,'#FFFDF4');p.addColorStop(1,'#EADCBB');g.fillStyle=p;g.fillRect(x,y,w,h);
  var fx=h*.29,v=g.createLinearGradient(0,y,0,y+fx);v.addColorStop(0,'#D2362C');v.addColorStop(1,'#8F140E');g.fillStyle=v;g.fillRect(x,y,w,fx);g.fillStyle='rgba(0,0,0,.28)';g.fillRect(x,y+fx,w,3);g.restore();
  [x+w*.27,x+w*.73].forEach(function(a){g.fillStyle='#2A0604';g.beginPath();g.arc(a,y+13,8,0,Math.PI*2);g.fill();var m=g.createLinearGradient(a-6,0,a+6,0);m.addColorStop(0,'#6d7278');m.addColorStop(.4,'#fff');m.addColorStop(1,'#5a5f66');g.save();g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=5;g.fillStyle=m;rr(g,a-5,y-17,10,32,5);g.fill();g.restore();});
  g.save();g.textAlign='center';g.fillStyle='#fff';g.font="800 "+Math.round(h*.155)+"px 'Manrope'";if('letterSpacing' in g)g.letterSpacing='3px';g.fillText(mes.toUpperCase(),x+w/2+1,y+fx*.83);if('letterSpacing' in g)g.letterSpacing='0px';
  g.fillStyle='#22160A';g.font="900 "+Math.round(h*.54)+"px 'Cinzel'";g.fillText(dia,x+w/2,y+h*.84);g.restore();
}
/* moldura de madeira com friso de metal em volta do banner */
function moldura(g,W,H,nog,pal,e){
  var c=document.createElement('canvas');c.width=W;c.height=H;var q=c.getContext('2d');
  if(nog){var pt=q.createPattern(nog,'repeat');q.fillStyle=pt;}else q.fillStyle='#4a2612';q.fillRect(0,0,W,H);
  function lado(x1,y1,x2,y2,pts,claro){var l=q.createLinearGradient(x1,y1,x2,y2);l.addColorStop(0,claro?'rgba(255,222,175,.55)':'rgba(0,0,0,.25)');l.addColorStop(.3,'rgba(0,0,0,.05)');l.addColorStop(1,'rgba(0,0,0,.62)');q.fillStyle=l;q.beginPath();pts.forEach(function(p,i){i?q.lineTo(p[0],p[1]):q.moveTo(p[0],p[1]);});q.closePath();q.fill();}
  lado(0,0,0,e,[[0,0],[W,0],[W-e,e],[e,e]],1);lado(0,0,e,0,[[0,0],[e,e],[e,H-e],[0,H]],1);
  lado(0,H-e,0,H,[[0,H],[W,H],[W-e,H-e],[e,H-e]],0);lado(W-e,0,W,0,[[W,0],[W,H],[W-e,H-e],[W-e,e]],0);
  q.clearRect(e,e,W-2*e,H-2*e);
  g.save();g.shadowColor='rgba(0,0,0,.9)';g.shadowBlur=46;g.shadowOffsetY=14;g.drawImage(c,0,0);g.restore();
  g.lineWidth=7;g.strokeStyle=ouro(g,e,H-2*e,pal);g.strokeRect(e+1,e+1,W-2*e-2,H-2*e-2);g.lineWidth=1.5;g.strokeStyle='rgba(40,20,0,.8)';g.strokeRect(e+5.5,e+5.5,W-2*e-11,H-2*e-11);
}
/* tinge a cena com a cor da luz de cada culto, sem apagar a madeira */
function tingir(g,W,H,cor,a){g.save();g.globalCompositeOperation='soft-light';g.fillStyle=rgba(cor,a);g.fillRect(0,0,W,H);g.restore();}
/* moldura redonda de metal para a foto (ou iniciais em relevo) */
function medalhao(g,cx,cy,r,im,iniciais,pal){
  pal=pal||OURO;
  g.save();g.shadowColor='rgba(0,0,0,.8)';g.shadowBlur=70;g.shadowOffsetY=36;g.beginPath();g.arc(cx,cy,r+34,0,Math.PI*2);g.fillStyle='#2a1c08';g.fill();g.restore();
  // aro externo metálico
  g.beginPath();g.arc(cx,cy,r+34,0,Math.PI*2);g.fillStyle=ouro(g,cy-r-34,(r+34)*2,pal);g.fill();
  g.beginPath();g.arc(cx,cy,r+20,0,Math.PI*2);var bv=g.createLinearGradient(0,cy-r,0,cy+r);bv.addColorStop(0,'rgba(60,35,5,.8)');bv.addColorStop(1,'rgba(255,240,200,.6)');g.fillStyle=bv;g.fill();
  g.beginPath();g.arc(cx,cy,r+14,0,Math.PI*2);g.fillStyle=ouro(g,cy+r,-(r*2),pal);g.fill();
  // foto
  g.save();g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.clip();
  if(im){fotoNitida(g,im,cx-r,cy-r,r*2,r*2);}
  else{var f=g.createRadialGradient(cx-r*.3,cy-r*.4,10,cx,cy,r*1.2);f.addColorStop(0,'#6B3A1E');f.addColorStop(1,'#1E0D05');g.fillStyle=f;g.fillRect(cx-r,cy-r,r*2,r*2);
    if(iniciais){var t=Math.round(r*.9);texto3D(g,iniciais,cx,cy+t*.34,"900 "+t+"px 'Cinzel'",t,{paleta:pal,prof:Math.round(t*.07)});}}
  // sombra interna + reflexo de vidro
  var is=g.createRadialGradient(cx,cy,r*.72,cx,cy,r);is.addColorStop(0,'rgba(0,0,0,0)');is.addColorStop(1,'rgba(0,0,0,.55)');g.fillStyle=is;g.fillRect(cx-r,cy-r,r*2,r*2);
  g.beginPath();g.ellipse(cx-r*.18,cy-r*.55,r*.78,r*.36,-.25,0,Math.PI*2);var gl=g.createLinearGradient(0,cy-r,0,cy-r*.2);gl.addColorStop(0,'rgba(255,255,255,.28)');gl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gl;g.fill();
  g.restore();
  // brilho no aro
  g.save();g.globalCompositeOperation='screen';var sp=g.createRadialGradient(cx-r*.6,cy-r*.75,0,cx-r*.6,cy-r*.75,r*.5);sp.addColorStop(0,'rgba(255,255,255,.75)');sp.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sp;g.beginPath();g.arc(cx,cy,r+34,0,Math.PI*2);g.arc(cx,cy,r,0,Math.PI*2,true);g.fill();g.restore();
}
/* ═══ ANIVERSÁRIO (1080×1350) ═══ */
/* figurinhas não entram no banner (só no texto do WhatsApp) */
var EMOJI=/[\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g;
var TEMAS_ANV={
  m:{pal:OURO,luz:'#F2C14E',tom:null},
  f:{pal:ROSE,luz:'#F3C4B2',tom:['#C2456A',.5]},
  k:{pal:OURO,luz:'#FFD36B',tom:['#2E9C93',.5]}
};
function aniversario(cv,o){
  o=o||{};var t=TEMAS_ANV[o.tema]||TEMAS_ANV.m,W=cv.width,H=cv.height,g=cv.getContext('2d'),seed=hashStr((o.nome||'')+(o.tema||'')),pal=t.pal;
  return Promise.all([fontesProntas(),o.foto?carregar(o.foto).catch(function(){return null;}):null,material('mesa-m'),material('nogueira')]).then(function(r){
    var foto=r[1],par=r[2],nog=r[3];
    var bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#5a3218');bg.addColorStop(1,'#1c0d05');g.fillStyle=bg;g.fillRect(0,0,W,H);
    // mesa com a Bíblia aberta no pé do banner, parede de madeira atrás
    if(par){var ih=W*par.height/par.width;g.drawImage(par,0,H-ih,W,ih);}
    if(t.tom)tingir(g,W,H,t.tom[0],t.tom[1]);
    g.save();g.globalCompositeOperation='screen';var lz=g.createRadialGradient(W/2,150,20,W/2,320,W*.72);lz.addColorStop(0,rgba(t.luz,.5));lz.addColorStop(.5,rgba(t.luz,.16));lz.addColorStop(1,rgba(t.luz,0));g.fillStyle=lz;g.fillRect(0,0,W,H);g.restore();
    vinheta(g,W,H,.45);
    chapa(g,W/2-290,66,580,80,pal,{dois:1,seed:seed+1,r:10,pm:36});
    gravado(g,'FELIZ ANIVERSÁRIO',W/2,118,"800 34px 'Manrope'",'center',5);
    var ini=String(o.nome||'').trim().split(/\s+/).filter(function(p,i){return !i||!/^(da|de|do|das|dos|e)$/i.test(p);}).slice(0,2).map(function(p){return p[0]||'';}).join('').toUpperCase()||'♥';
    medalhao(g,W/2,336,138,foto,ini,pal);
    texto3D(g,'Parabéns',W/2,628,"900 116px 'Cinzel'",116,{paleta:pal});
    // nome gravado na placa
    var nome=String(o.nome||'Nome do aniversariante').trim();
    var tn=ajustarFonte(g,nome,W*.7,66,30,"700 $px 'EB Garamond'");
    g.font="700 "+tn+"px 'EB Garamond'";var pw=Math.max(520,Math.min(W*.84,g.measureText(nome).width+170));
    chapa(g,W/2-pw/2,674,pw,106,pal,{dois:1,seed:seed+2,pm:42,pr:12});
    gravado(g,nome,W/2,727+tn*.3,"700 "+tn+"px 'EB Garamond'");
    // mensagem num papel preso na madeira
    var msg=String(o.msg||'Que Deus te abençoe neste novo ano de vida!').replace(EMOJI,'').replace(/\s+/g,' ').trim();
    g.font="600 40px 'EB Garamond'";var ls=quebrar(g,msg,W*.7).slice(0,3);
    var ph=116+ls.length*48,py=806;
    papel(g,W*.1,py,W*.8,ph,pal,seed);
    g.save();g.textAlign='center';g.fillStyle='#2A1A08';g.font="600 40px 'EB Garamond'";ls.forEach(function(l,i){g.fillText(l,W/2,py+66+i*48);});
    g.font="italic 500 30px 'EB Garamond'";g.fillStyle='#7A2A12';g.fillText('“Este é o dia que o Senhor fez.” Salmos 118:24',W/2,py+66+ls.length*48+14);g.restore();
    grao(g,W,H,seed);
    moldura(g,W,H,nog,pal,34);
    // rodapé
    var rod=String(o.rodape||'Com carinho, Família OBPC Jd. São Fernando');var tr=ajustarFonte(g,rod,W*.8,29,18,"700 $px 'Manrope'");
    g.save();g.textAlign='center';g.font="700 "+tr+"px 'Manrope'";g.fillStyle='#FFF1D6';g.shadowColor='#000';g.shadowBlur=8;g.shadowOffsetY=2;g.fillText(rod,W/2,H-58);g.restore();
    return cv;
  });
}

/* ═══ CULTO (1080×1920) ═══
   Cada culto tem visual próprio: a cor da luz na madeira e o metal (ouro, cobre ou prata).
   topo = palavra pequena acima do título; sub = frase abaixo do título. 
   fundo = nome de uma foto pronta (sem nada, usa a foto do próprio culto), 'mesa' (madeira com a Bíblia) ou o endereço de uma foto. Nunca cruz ou santos. */
var ESTILOS={
  celebracao:{topo:'CULTO DE',tit:'CELEBRAÇÃO',sub:'Venha celebrar ao Senhor conosco',luz:'#FFC94D',pal:'OURO',foto:'celebracao',v:'Alegrei-me quando me disseram: Vamos à casa do Senhor.',r:'Salmos 122:1'},
  familia:{topo:'CULTO DA',tit:'FAMÍLIA',sub:'Traga toda a sua família',luz:'#F0B070',pal:'OURO',foto:'familia',v:'Eu e a minha casa serviremos ao Senhor.',r:'Josué 24:15'},
  ensino:{topo:'CULTO DE',tit:'ENSINO',sub:'Crescendo na Palavra de Deus',luz:'#F2C14E',pal:'OURO',foto:'ensino',v:'Lâmpada para os meus pés é a tua palavra.',r:'Salmos 119:105'},
  estudo:{topo:'QUARTA-FEIRA',tit:'ESTUDO BÍBLICO',sub:'Abra a sua Bíblia e venha aprender',luz:'#F4D7A0',pal:'OURO',foto:'estudo',v:'Examinais as Escrituras, porque vós cuidais ter nelas a vida eterna.',r:'João 5:39'},
  qoracao:{topo:'QUARTA-FEIRA',tit:'CULTO DE ORAÇÃO',sub:'Buscando a face de Deus',luz:'#AFC2FF',pal:'PRATA',foto:'oracao',v:'Orai sem cessar.',r:'1 Tessalonicenses 5:17'},
  oracao:{topo:'CULTO DE',tit:'ORAÇÃO',sub:'Buscando a face de Deus',luz:'#AFC2FF',pal:'PRATA',foto:'oracao2',v:'Orai sem cessar.',r:'1 Tessalonicenses 5:17'},
  quarta:{topo:'QUARTA-FEIRA',tit:'ADORAÇÃO',sub:'Uma noite de adoração',luz:'#D8B4E8',pal:'OURO',foto:'adoracao2',v:'Adorai ao Senhor na beleza da sua santidade.',r:'Salmos 96:9'},
  adoracao:{topo:'CULTO DE',tit:'ADORAÇÃO',sub:'Venha adorar ao Senhor',luz:'#D8B4E8',pal:'OURO',foto:'adoracao',v:'Adorai ao Senhor na beleza da sua santidade.',r:'Salmos 96:9'},
  louvor:{topo:'CULTO DE',tit:'LOUVOR',sub:'Cante ao Senhor um cântico novo',luz:'#E9C877',pal:'OURO',foto:'louvor',v:'Tudo quanto tem fôlego louve ao Senhor.',r:'Salmos 150:6'},
  ceia:{topo:'CULTO DE',tit:'SANTA CEIA',sub:'Fazei isto em memória de mim',luz:'#E9C877',pal:'OURO',foto:'ceia',v:'Isto é o meu corpo que é partido por vós; fazei isto em memória de mim.',r:'1 Coríntios 11:24'},
  primicias:{topo:'CULTO DE',tit:'PRIMÍCIAS',sub:'O melhor para o Senhor',luz:'#E9C877',pal:'OURO',foto:'primicias',v:'Honra ao Senhor com os teus bens e com as primícias de toda a tua renda.',r:'Provérbios 3:9'},
  missoes:{topo:'CULTO DE',tit:'MISSÕES',sub:'Ide por todo o mundo',luz:'#8FD9C4',pal:'OURO',foto:'missoes',v:'Ide por todo o mundo, pregai o evangelho a toda criatura.',r:'Marcos 16:15'},
  jubrac:{topo:'JUBRAC',tit:'CULTO DE JOVENS',sub:'Juventude que adora a Deus',luz:'#FF7A3D',pal:'OURO',foto:'jovens',v:'Lembra-te do teu Criador nos dias da tua mocidade.',r:'Eclesiastes 12:1'},
  menibrac:{topo:'MENIBRAC',tit:'CULTO DAS CRIANÇAS',sub:'Deixai vir a mim as crianças',luz:'#FFE08A',pal:'OURO',foto:'criancas',v:'Instrui o menino no caminho em que deve andar.',r:'Provérbios 22:6'},
  ufebrac:{topo:'UFEBRAC',tit:'CULTO DAS MULHERES',sub:'Mulheres que servem ao Senhor',luz:'#F3B6C9',pal:'ROSE',foto:'mulheres',v:'A mulher que teme ao Senhor, essa será louvada.',r:'Provérbios 31:30'},
  umasbrac:{topo:'UMASBRAC',tit:'CULTO DOS HOMENS',sub:'Homens de fé e de oração',luz:'#B9C6D8',pal:'PRATA',foto:'homens',v:'Portai-vos varonilmente e fortalecei-vos.',r:'1 Coríntios 16:13'},
  campanha:{topo:'CAMPANHA',tit:'12 DIAS DE CLAMOR',sub:'para 12 meses de Bênçãos',luz:'#FFB14D',pal:'OURO',foto:'campanha',v:'Clama a mim, e responder-te-ei.',r:'Jeremias 33:3'},
  especial:{topo:'CULTO',tit:'CULTO ESPECIAL',sub:'Você é nosso convidado',luz:'#F2C14E',pal:'OURO',foto:'especial',v:'Grandes coisas fez o Senhor por nós, e por isso estamos alegres.',r:'Salmos 126:3'}
};
/* fotos reais prontas (pasta fotos-real/culto; NOME.webp em pé e NOME-h.webp deitada). Fotos: Unsplash (uso livre); Santa Ceia criada no Canva da igreja */
var FOTOS=[['campanha','Campanha'],['campanha2','Oração ao amanhecer'],['ceia','Santa Ceia'],['primicias','Cesta de frutas'],['primicias2','Colheita'],['familia','Família'],['familia2','Família ao entardecer'],['missoes','Globo'],['missoes2','Globo e livros'],['celebracao','Celebração'],['celebracao2','Mãos levantadas'],['adoracao','Adoração'],['adoracao2','Violão'],['oracao','Oração'],['oracao2','Mãos em oração'],['louvor','Harpa'],['ensino','Bíblia clara'],['estudo','Bíblia aberta'],['especial','Bíblia na mesa'],['homens','Bíblia e café'],['homens2','Bíblia na madeira'],['mulheres','Flores na Bíblia'],['mulheres2','Bíblia e flores'],['criancas','Blocos de madeira'],['criancas2','Brinquedos'],['jovens','Jovens · Jesus'],['jovens2','Jovens em louvor']];
function fotoUrl(k,deitada){return FOTOS.some(function(f){return f[0]===k;})?BASE+'fotos-real/culto/'+k+(deitada?'-h':'')+'.webp':'';}
var MESES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function culto(cv,o){
  o=o||{};var es=ESTILOS[o.tema]||ESTILOS.especial,PAL={OURO:OURO,ROSE:ROSE,PRATA:PRATA}[es.pal]||OURO;
  var W=cv.width,H=cv.height,g=cv.getContext('2d'),cor=es.luz||o.cor||'#F2C14E',seed=hashStr((o.titulo||'')+(o.tema||''));
  var topo=o.topo!=null?o.topo:es.topo,sub=o.sub!=null?o.sub:es.sub;
  var fd=o.fundo||es.foto,foto=fd==='mesa'?'':fotoUrl(fd)||(fd==='biblia'?BIBLIAS[seed%BIBLIAS.length]:fd);
  return Promise.all([fontesProntas(),foto?carregar(foto).catch(function(){return null;}):null,material('mesa-m'),material('nogueira')]).then(function(r){
    var im=r[1],mesa=r[2],nog=r[3];
    var bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#6a3c1d');bg.addColorStop(1,'#1a0c04');g.fillStyle=bg;g.fillRect(0,0,W,H);
    if(im){fotoNitida(g,im,0,-150,W,H+150);var esc=g.createLinearGradient(0,0,0,H);[[0,.8],[.3,.62],[.42,.12],[.62,.05],[.76,.5],[1,.85]].forEach(function(p){esc.addColorStop(p[0],'rgba(14,7,2,'+p[1]+')');});g.fillStyle=esc;g.fillRect(0,0,W,H);}
    else if(mesa){fotoNitida(g,mesa,0,0,W,H);tingir(g,W,H,cor,.3);}
    // luz da lâmpada na cor do culto
    g.save();g.globalCompositeOperation='screen';var lz=g.createRadialGradient(W/2,130,20,W/2,240,W*.8);lz.addColorStop(0,rgba(cor,im?.3:.26));lz.addColorStop(1,rgba(cor,0));g.fillStyle=lz;g.fillRect(0,0,W,H);g.restore();
    vinheta(g,W,H,.45);
    // sem versículo, o bloco do título desce para o meio da parede
    var vers=String(o.versiculo||'').trim(),ref=String(o.referencia||'').trim(),pBase=H-(im?430:720);
    var tit=String(o.titulo||'CULTO').toUpperCase(),linhas=[],tam=im?132:vers?138:166,nl=im||vers?2:3;
    while(tam>58){g.font="900 "+tam+"px 'Cinzel'";linhas=juntarCurtas(quebrar(g,tit,W*.82));if(linhas.length<=(tam>96?nl:3)&&linhas.every(function(l){return g.measureText(l).width<=W*.84;}))break;tam-=6;}
    g.font="italic 500 54px 'EB Garamond'";var sl=sub?quebrar(g,String(sub),W*.78).slice(0,2):[],ced=/Ç/.test(linhas[linhas.length-1])?tam*.12:0;
    var fim=(topo?278:200)+tam*(.98+(linhas.length-1)*1.12)+(sl.length?ced+sl.length*60+24:0),desce=vers||im?0:Math.max(0,(pBase-fim)*.42);
    g.save();g.translate(0,desce);
    // plaquinha de cima
    if(topo){var tp=String(topo).toUpperCase();var tt=ajustarFonte(g,tp,W*.6,42,24,"800 $px 'Manrope'"),lw;g.font="800 "+tt+"px 'Manrope'";lw=g.measureText(tp).width+tp.length*8+150;
      chapa(g,W/2-lw/2,132,lw,92,PAL,{dois:1,seed:seed+1,r:10,pm:36});gravado(g,tp,W/2,178+tt*.36,"800 "+tt+"px 'Manrope'",'center',8);}
    // título em letras de metal
    var y=(topo?278:200)+tam*.86;linhas.forEach(function(l){texto3D(g,l,W/2,y,"900 "+tam+"px 'Cinzel'",tam,{paleta:PAL});y+=tam*1.12;});
    y-=tam*1.12-tam*.12;
    if(sub){g.save();g.textAlign='center';g.font="italic 500 54px 'EB Garamond'";g.fillStyle='#FFF1D6';g.shadowColor='rgba(0,0,0,.95)';g.shadowBlur=14;g.shadowOffsetY=3;
      y+=ced;sl.forEach(function(l,i){g.fillText(l,W/2,y+66+i*60);});g.restore();y+=sl.length*60+24;}
    g.restore();y+=desce;
    // versículo no papel
    if(vers){var tv=im?40:46,vl;for(;tv>=(im?28:32);tv-=2){g.font="italic 600 "+tv+"px 'EB Garamond'";vl=quebrar(g,'“'+vers.replace(/^["“]|["”]$/g,'')+'”',W*(im?.71:.7));if(vl.length<=(im?2:4))break;}
      var al2=tv*1.24;if(im&&vl.length>3){vl=vl.slice(0,3);vl[2]=vl[2].replace(/[\s,.;:”]+$/,'')+'…”';}if(vl.length>5){vl=vl.slice(0,5);vl[4]=vl[4].replace(/[\s,.;:”]+$/,'')+'…”';}
      var vh=(im?58:78)+vl.length*al2+(ref?(im?46:56):14),vy=im?Math.max(y+30,pBase-vh-26):y+36;papel(g,W*.09,vy,W*.82,vh,PAL,seed);
      g.save();g.textAlign='center';g.fillStyle='#2A1A08';g.font="italic 600 "+tv+"px 'EB Garamond'";vl.forEach(function(l,i){g.fillText(l,W/2,vy+(im?38:52)+tv*.7+i*al2);});
      if(ref){g.font="800 "+(im?28:32)+"px 'Manrope'";g.fillStyle='#8F1D12';g.fillText(ref,W/2,vy+vh-(im?26:34));}g.restore();y=vy+vh;}
    // placa com o dia e a hora
    var data=String(o.data||'').trim(),dia='',mes='';var md=data.match(/^(\d{1,2})[\/\-.](\d{1,2})/);if(md){dia=String(+md[1]);mes=MESES[(+md[2]-1)%12]||'';}
    var bh=300,by=im?pBase:Math.min(H-440,Math.max(y+56,pBase));chapa(g,W*.075,by,W*.85,bh,PAL,{seed:seed+4,r:16,pm:36,pr:13});
    if(dia)folhinha(g,W*.075+72,by+50,204,200,dia,mes);
    var tx=dia?W*.075+324:W/2,al=dia?'left':'center',lg=dia?W*.85-324-56:W*.72;
    var diaSem=String(o.dia||'').trim()||'Venha adorar',hr=String(o.horario||'').trim(),loc=String(o.local||'').trim(),ll=[];
    var tl=30;if(loc){tl=ajustarFonte(g,loc,lg,30,25,"700 $px 'Manrope'");ll=quebrar(g,loc,lg).slice(0,2);}
    /* campanha: um horário para cada dia, uma linha cada */
    var hs=o.horas&&o.horas.length?o.horas.slice(0,3):null;if(hs){hr='';ll=hs;tl=36;hs.forEach(function(l){tl=Math.min(tl,ajustarFonte(g,l,lg,36,24,"700 $px 'Manrope'"));});}var pl=hs?46:38;
    var alt=66+(hr?72:0)+ll.length*pl,ty=by+(bh-alt)/2+54,td=ajustarFonte(g,diaSem,lg,64,34,"800 $px 'Manrope'");
    gravado(g,diaSem,tx,ty,"800 "+td+"px 'Manrope'",al);
    if(hr){ty+=74;gravado(g,'às '+hr.replace(/^às\s*/i,''),tx,ty,"800 "+ajustarFonte(g,'às '+hr,lg,62,34,"800 $px 'Manrope'")+"px 'Manrope'",al);}
    ll.forEach(function(l,i){gravado(g,l,tx,ty+(hs?54:48)+i*pl,"700 "+tl+"px 'Manrope'",al);});
    grao(g,W,H,seed);
    moldura(g,W,H,nog,PAL,36);
    g.save();g.textAlign='center';g.font="800 32px 'Manrope'";g.fillStyle='#FFF1D6';g.shadowColor='#000';g.shadowBlur=10;g.shadowOffsetY=2;if('letterSpacing' in g)g.letterSpacing='4px';g.fillText('OBPC JD. SÃO FERNANDO',W/2+2,H-62);g.restore();
    return cv;
  });
}
/* ═══ CARTÃO DEITADO (1200×675): imagem realista para o que foi publicado no painel sem foto ═══
   o = {selo, titulo, sub, data:'dd/mm', hora, local, tema} */
function cartao(cv,o){
  o=o||{};var es=ESTILOS[o.tema]||ESTILOS.especial,PAL={OURO:OURO,ROSE:ROSE,PRATA:PRATA}[es.pal]||OURO;
  var W=cv.width=1200,H=cv.height=675,g=cv.getContext('2d'),seed=hashStr(o.titulo);
  return Promise.all([fontesProntas(),material('mesa'),material('nogueira'),o.objeto?material(o.objeto):null,o.objeto||!(o.foto||(o.tema&&es.foto))?null:carregar(fotoUrl(o.foto||es.foto,true)).catch(function(){return null;})]).then(function(r){
    var bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#6a3c1d');bg.addColorStop(1,'#1a0c04');g.fillStyle=bg;g.fillRect(0,0,W,H);
    if(r[4]){fotoNitida(g,r[4],0,0,W,H);var es2=g.createLinearGradient(0,0,0,H);[[0,.55],[.4,.42],[.6,.18],[1,.45]].forEach(function(p){es2.addColorStop(p[0],'rgba(14,7,2,'+p[1]+')');});g.fillStyle=es2;g.fillRect(0,0,W,H);
      /* sombra só atrás das letras */
      g.save();g.translate(W/2,250);g.scale(1,.32);var sb2=g.createRadialGradient(0,0,60,0,0,620);sb2.addColorStop(0,'rgba(14,7,2,.6)');sb2.addColorStop(.6,'rgba(14,7,2,.42)');sb2.addColorStop(1,'rgba(14,7,2,0)');g.fillStyle=sb2;g.fillRect(-W/2,-700,W,1500);g.restore();}
    else if(r[1]){fotoNitida(g,r[1],0,0,W,H);if(o.tema)tingir(g,W,H,es.luz,.3);}
    g.save();g.globalCompositeOperation='screen';var lz=g.createRadialGradient(W/2,40,10,W/2,120,W*.55);lz.addColorStop(0,rgba(es.luz,.34));lz.addColorStop(1,rgba(es.luz,0));g.fillStyle=lz;g.fillRect(0,0,W,H);g.restore();
    var md=String(o.data||'').match(/^(\d{1,2})[\/\-.](\d{1,2})/),dia=md?String(+md[1]):'',mes=md?MESES[(+md[2]-1)%12]||'':'';
    var y=58;
    if(o.selo){var sl=String(o.selo).toUpperCase(),ts=ajustarFonte(g,sl,560,28,18,"800 $px 'Manrope'");g.font="800 "+ts+"px 'Manrope'";var lw=Math.max(260,g.measureText(sl).width+sl.length*4+130);
      chapa(g,W/2-lw/2,y,lw,62,PAL,{dois:1,seed:seed+1,r:8,pm:30,pr:9});gravado(g,sl,W/2,y+31+ts*.36,"800 "+ts+"px 'Manrope'",'center',4);}
    y+=62;
    /* título em letras de metal, no máximo 2 linhas */
    var tit=String(o.titulo||'').replace(EMOJI,'').replace(/\s+/g,' ').trim().toUpperCase(),ls=[],tam=104;
    while(tam>44){g.font="900 "+tam+"px 'Cinzel'";ls=juntarCurtas(quebrar(g,tit,W*.84));if(ls.length<=(tam>74?1:2)&&ls.every(function(l){return g.measureText(l).width<=W*.86;}))break;tam-=4;}
    if(ls.length>2){ls=ls.slice(0,2);ls[1]+='…';}
    var livre=(r[3]?362:dia||o.hora||o.local?404:470)-y,alt=ls.length*tam*1.1+(o.sub?52:0);y+=Math.max(14,(livre-alt)/2)+tam*.86;
    ls.forEach(function(l){texto3D(g,l,W/2,y,"900 "+tam+"px 'Cinzel'",tam,{paleta:PAL});y+=tam*1.1;});y-=tam*1.1;
    if(o.sub){var sb=String(o.sub).replace(EMOJI,'').replace(/\s+/g,' ').trim();g.font="italic 500 40px 'EB Garamond'";var s1=quebrar(g,sb,W*.8);sb=s1[0]+(s1.length>1?'…':'');
      g.save();g.textAlign='center';g.fillStyle='#FFF1D6';g.shadowColor='rgba(0,0,0,.95)';g.shadowBlur=12;g.shadowOffsetY=3;g.fillText(sb,W/2,y+58+(/Ç/.test(ls[ls.length-1])?tam*.12:0));g.restore();}
    vinheta(g,W,H,.3);
    /* objeto de verdade sobre a mesa (ex.: a rádio) */
    if(r[3]){var ow=520,oh=ow*r[3].height/r[3].width;g.save();g.shadowColor='rgba(0,0,0,.85)';g.shadowBlur=30;g.shadowOffsetY=14;g.drawImage(r[3],W/2-ow/2+30,H-62-oh,ow,oh);g.restore();}
    /* placa com data, hora e lugar, entre a Bíblia e o vaso */
    var hs=o.horas&&o.horas.length?o.horas.slice(0,3):null;if(hs)o.local=hs[0];
    var lin=[];if(o.hora&&!hs)lin.push(/^às/i.test(o.hora)?o.hora:'às '+o.hora);if(o.dia)lin.unshift(o.dia);
    if(dia||lin.length||o.local){var pw=dia&&(lin.length||o.local)?(o.local?570:500):(dia?190:460),px=W/2-pw/2+(pw>190?24:0),py=432,ph=172;
      if(pw>190)chapa(g,px,py,pw,ph,PAL,{seed:seed+4,r:12,pm:26,pr:9});
      if(dia)folhinha(g,pw>190?px+44:W/2-66,py+(pw>190?28:20),128,122,dia,mes);
      if(pw>190){var tx=dia?px+200:px+pw/2,al=dia?'left':'center',lg=dia?pw-246:pw-90,tl=0,loc=String(o.local||'');
        if(loc)tl=ajustarFonte(g,loc,lg,24,14,"700 $px 'Manrope'");
        if(hs){tl=27;hs.forEach(function(l){tl=Math.min(tl,ajustarFonte(g,l,lg,27,16,"700 $px 'Manrope'"));});}
        var th=lin.length*46+(hs?hs.length*31:loc?34:0),ty=py+(ph-th)/2+36;
        lin.forEach(function(l){gravado(g,l,tx,ty,"800 "+ajustarFonte(g,l,lg,40,22,"800 $px 'Manrope'")+"px 'Manrope'",al);ty+=46;});
        if(hs)hs.forEach(function(l,i){gravado(g,l,tx,ty-10+i*31,"700 "+tl+"px 'Manrope'",al);});
        else if(loc){g.font="700 "+tl+"px 'Manrope'";gravado(g,quebrar(g,loc,lg)[0],tx,ty-8,"700 "+tl+"px 'Manrope'",al);}}}
    grao(g,W,H,seed);moldura(g,W,H,r[2],PAL,22);
    g.save();g.textAlign='center';g.font="800 20px 'Manrope'";g.fillStyle='#FFF1D6';g.shadowColor='#000';g.shadowBlur=8;if('letterSpacing' in g)g.letterSpacing='3px';g.fillText('OBPC JD. SÃO FERNANDO',W/2,H-36);g.restore();
    return cv;
  });
}
/* esta foto é um banner do visual antigo? (procura a borda dourada da caixa de data, que só ele tinha) */
function ehBannerAntigo(im){
  if(Math.abs(im.width/im.height-9/16)>.01||im.width<500)return false;
  try{var c=document.createElement('canvas');c.width=1080;c.height=1920;var q=c.getContext('2d',{willReadFrequently:true});q.drawImage(im,0,0,1080,1920);var ok=0,n=0;
    [[66,1500,1590],[1014,1680,1750]].forEach(function(t){for(var y=t[1];y<t[2];y+=10){n++;var d=q.getImageData(t[0]-16,y,33,1).data,mx=0;function l(i){return d[i*4]+d[i*4+1]+d[i*4+2];}
      for(var x=12;x<=20;x++)mx=Math.max(mx,l(x));if(mx>l(0)+60&&mx>l(32)+60)ok++;}});
    return ok/n>.7;}catch(e){return false;}
}
var DIAS=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
function temaDe(t){t=String(t||'').toUpperCase();var k=[['celebracao',/CELEBRA/],['familia',/FAM[ÍI]LIA/],['ceia',/CEIA/],['primicias',/PRIM[ÍI]CIAS/],['oracao',/ORA[ÇC][ÃA]O/],['estudo',/ESTUDO/],['ensino',/ENSINO/],['louvor',/LOUVOR/],['missoes',/MISS[ÕO]/],['jubrac',/JUBRAC|JOVENS/],['menibrac',/MENIBRAC|CRIAN/],['ufebrac',/UFEBRAC|MULHERES/],['umasbrac',/UMASBRAC|HOMENS/],['adoracao',/ADORA[ÇC]/],['campanha',/CAMPANHA|CLAMOR/]].filter(function(x){return x[1].test(t);})[0];return k?k[0]:'';}
/* dados do Destaque do mês → banner em pé ou cartão deitado */
function dadosDestaque(b){
  var p=String(b.dt||'').split('-'),d=p.length===3?new Date(+p[0],+p[1]-1,+p[2]):null,sub=String(b.subtit||''),v='',m=sub.match(/^(?:Domingo|Segunda-feira|Terça-feira|Quarta-feira|Quinta-feira|Sexta-feira|Sábado)(?: • [^—]*)?(?:\s*— (.*))?$/);
  if(m){v=m[1]||'';sub='';}
  return {titulo:b.titulo||'Você é nosso convidado',tema:temaDe(b.titulo),dia:d?DIAS[d.getDay()]:'',data:d?p[2]+'/'+p[1]:'',horario:b.hora||'',hora:b.hora||'',local:b.local||'',versiculo:v,sub:sub,selo:b.badge||'Não perca'};
}
function destaqueAntigo(b){return carregar(b.bgUrl).then(function(im){if(!ehBannerAntigo(im))return null;var o=dadosDestaque(b),c=document.createElement('canvas');c.width=1080;c.height=1920;
  if(!o.sub)delete o.sub;if(TITULOS.indexOf(o.titulo.toUpperCase())<0){o.topo='CULTO';if(o.sub==null)o.sub='';}return culto(c,o).then(function(){return c;});}).catch(function(){return null;});}
/* banner já publicado no visual antigo: desenha de novo com os mesmos dados, só na tela (não muda o que está gravado) */
var NOVO=Date.UTC(2026,11,24,15,22,40);
var TITULOS=['CELEBRAÇÃO','FAMÍLIA','ENSINO','ESTUDO BÍBLICO','CULTO DE ORAÇÃO','ORAÇÃO','ADORAÇÃO','LOUVOR','SANTA CEIA E PRIMÍCIAS','SANTA CEIA','PRIMÍCIAS','MISSÕES','CULTO DE JOVENS','CULTO DAS CRIANÇAS','CULTO DAS MULHERES','CULTO DOS HOMENS','CULTO ESPECIAL'];
/* recorta a foto redonda do banner antigo; se ali só havia as iniciais (fundo azul-marinho), não há foto */
function fotoAntiga(im){
  try{var c=document.createElement('canvas');c.width=c.height=400;var q=c.getContext('2d'),k=im.width/1080;q.drawImage(im,340*k,230*k,400*k,400*k,0,0,400,400);
    var az=0,n=0;for(var a=0;a<24;a++){var p=q.getImageData(200+Math.round(Math.cos(a*Math.PI/12)*160),200+Math.round(Math.sin(a*Math.PI/12)*160),1,1).data;n++;if(p[2]>=p[0]+3&&p[0]<75&&p[1]<85&&p[2]<130)az++;}
    return az/n>.6?null:c.toDataURL('image/jpeg',.92);}catch(e){return null;}
}
function renovar(tipo,b){
  if(!b||!b.img||!(+b.ts<NOVO))return Promise.resolve(null);
  var c=document.createElement('canvas');c.width=1080;c.height=tipo==='culto'?1920:1350;var p;
  if(tipo==='culto'){if(!b.titulo||!b.tema)return Promise.resolve(null);
    var o={titulo:b.titulo,tema:b.tema,dia:b.dia,data:b.data,horario:b.horario,local:b.local,versiculo:b.versiculo,referencia:b.referencia};
    if(TITULOS.indexOf(String(b.titulo).toUpperCase())<0){o.topo='CULTO';o.sub='';}p=culto(c,o);}
  else{if(!b.nm)return Promise.resolve(null);p=carregar(b.img).then(function(im){if(Math.abs(im.width/im.height-.8)>.02)throw 0;return aniversario(c,{nome:b.nm,msg:b.msg,rodape:b.rodape,tema:b.tema,foto:fotoAntiga(im)});});}
  return p.then(function(){return new Promise(function(ok){c.toBlob(ok,'image/jpeg',.9);});}).catch(function(){return null;});
}
/* período de uma campanha: '6 a 17 de janeiro' */
var MES_N=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function periodo(de,ate){var a=String(de||'').split('-'),z=String(ate||'').split('-');if(a.length!==3||z.length!==3||ate<=de)return '';return +a[2]+(a[1]===z[1]?'':' de '+MES_N[a[1]-1])+' a '+(+z[2])+' de '+MES_N[z[1]-1];}
/* horários diferentes na semana, no sábado e no domingo */
function horas(sem,sab,dom){return sab||dom?[['Seg. a sexta: ',sem],['Sábado: ',sab],['Domingo: ',dom]].filter(function(x){return x[1];}).map(function(x){return x[0]+x[1];}):[];}
window.Banner3D={periodo:periodo,horas:horas,renovar:renovar,cartao:cartao,temaDe:temaDe,dadosDestaque:dadosDestaque,destaqueAntigo:destaqueAntigo,aniversario:aniversario,culto:culto,estilos:ESTILOS,fotos:FOTOS,fotoUrl:fotoUrl};
})();
