/* PARABÉNS DOS MEMBROS (02/01/2027, pedido do Pastor). Usado pelo site (index.html) e pelo painel.
   - Rádio: no dia do aniversário, a felicitação com o nome entra de hora em hora (radio-propria.js lê itens()).
   - Banner com áudio: um vídeo pronto por membro (aniversarios/CODIGO.mp4). Membro novo, ou com outra cor de banner: o vídeo é feito na hora, neste aparelho.
   A voz com o nome está em aniversarios/CODIGO.mp3 (lista.js). Sem ela, toca a "geral", que não diz o nome.
   Membro = {nm, dt (ano-mês-dia ou só mês-dia), gen} */
var OBPCAniv=(function(){
  'use strict';
  var BASE=(document.currentScript&&document.currentScript.src||'').replace(/[^\/]*$/,''),V='?v=1';
  function som(){return window.OBPC_ANIV_SOM||{};}
  function chave(nm){
    var t=String(nm||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim(),h=2166136261;
    for(var i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619)>>>0;
    return ('0000000'+h.toString(16)).slice(-8);
  }
  function curto(nm){return String(nm||'').trim().split(/\s+/).filter(function(w,i){return i===0||!/^(da|de|do|das|dos|e)$/i.test(w);}).slice(0,2).join(' ');}
  function diaMes(dt){var p=String(dt||'').split('-');return p.length>1&&+p[p.length-2]&&+p[p.length-1]?[+p[p.length-2],+p[p.length-1]]:null;}
  function lista(v){return (Array.isArray(v)?v:v&&typeof v==='object'?Object.keys(v).map(function(k){return v[k];}):[]).filter(function(a){return a&&a.nm&&diaMes(a.dt);});}
  function audio(a){var s=som(),k=chave(a.nm);return s[k]?{k:k,dur:s[k]}:s.geral?{k:'geral',dur:s.geral}:null;}
  /* o que a rádio toca: cada um só no próprio dia (campo aniv = mês*100+dia) */
  function itens(v){return lista(v).map(function(a){var s=audio(a),d=diaMes(a.dt);return s&&{url:'aniversarios/'+s.k+'.mp3'+V,nome:'Feliz aniversário, '+curto(a.nm)+'!',tipo:'aniv',dur:s.dur,aniv:d[0]*100+d[1],ok:1};}).filter(Boolean);}
  function dados(nome,gen){return {nome:nome,msg:'Que Deus abençoe sua vida com saúde, paz e muitas alegrias!',rodape:'Com carinho, Família OBPC Jd. São Fernando',tema:gen||'m'};}
  function b3d(){return window.Banner3D?Promise.resolve():new Promise(function(ok,no){var s=document.createElement('script');s.src=BASE+'banner3d.js?v=8';s.onload=ok;s.onerror=no;document.head.appendChild(s);});}
  function pega(u){return fetch(BASE+'aniversarios/'+u+V).then(function(r){if(!r.ok)throw new Error('a internet não respondeu');return r;});}
  /* o aparelho grava o banner com a voz: leva o tempo do áudio (uns 28 segundos) */
  async function grava(a,ac,diz){
    var tipo=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(function(t){return window.MediaRecorder&&MediaRecorder.isTypeSupported(t);});
    if(!tipo||!ac||!HTMLCanvasElement.prototype.captureStream)throw new Error('este aparelho não grava vídeo. Tente pelo computador');
    var cv=document.createElement('canvas'),q=document.createElement('canvas');cv.width=q.width=1080;cv.height=q.height=1350;
    await b3d();await Banner3D.aniversario(q,dados(curto(a.nm),a.gen));
    var g=cv.getContext('2d');g.drawImage(q,0,0);
    var som=await ac.decodeAudioData(await (await pega(audio(a).k+'.mp3')).arrayBuffer()),src=ac.createBufferSource(),sai=ac.createMediaStreamDestination();
    src.buffer=som;src.connect(sai);if(ac.state!=='running')await ac.resume();
    var st=new MediaStream(cv.captureStream(10).getVideoTracks().concat(sai.stream.getAudioTracks())),rec=new MediaRecorder(st,{mimeType:tipo,videoBitsPerSecond:2500000}),p=[],t0=Date.now();
    return new Promise(function(ok,no){
      var tic=setInterval(function(){g.drawImage(q,0,0);diz('Fazendo o vídeo… '+Math.min(99,Math.round((Date.now()-t0)/som.duration/10))+'%');},100); /* tela parada não gera imagem: redesenha */
      rec.ondataavailable=function(e){if(e.data.size)p.push(e.data);};
      rec.onerror=function(){clearInterval(tic);no(new Error('o aparelho parou a gravação'));};
      rec.onstop=function(){clearInterval(tic);ok(new Blob(p,{type:tipo.split(';')[0]}));};
      src.onended=function(){setTimeout(function(){rec.stop();},200);};rec.start(1000);src.start();
    });
  }
  /* botão "Baixar o banner com áudio" */
  async function baixa(a,bt){
    if(bt&&bt.disabled)return;var era=bt?bt.textContent:'',diz=function(t){if(bt)bt.textContent=t;},AC=window.AudioContext||window.webkitAudioContext;
    var pronto=som()[chave(a.nm)]&&(a.gen||'m')==='m',ac=!pronto&&AC?new AC():null; /* o som precisa ser aberto no toque da pessoa */
    if(bt)bt.disabled=true;diz('Preparando…');
    try{
      var b=pronto?await (await pega(chave(a.nm)+'.mp4')).blob():await grava(a,ac,diz),l=document.createElement('a'),u=URL.createObjectURL(b);
      l.href=u;l.download='parabens-'+curto(a.nm).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-')+(/webm/.test(b.type)?'.webm':'.mp4');
      document.body.appendChild(l);l.click();l.remove();setTimeout(function(){URL.revokeObjectURL(u);},60000);return true;
    }finally{if(ac)ac.close();if(bt){bt.disabled=false;bt.textContent=era;}}
  }
  return {chave:chave,curto:curto,diaMes:diaMes,lista:lista,itens:itens,dados:dados,baixa:baixa};
})();
