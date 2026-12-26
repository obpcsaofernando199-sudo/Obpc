/* AO VIVO NA RÁDIO GRATUITA — sem servidor de transmissão.
   Quem fala: o aparelho transforma a voz em MP3 e grava um pedacinho a cada 3 s no Firebase.
   Quem ouve: busca os pedacinhos em ordem e emenda (uns 10 a 15 s de atraso).
   Fica FORA de /obpc de propósito: a página inicial escuta /obpc inteiro e baixaria a voz sem precisar.
   /obpc_aovivo = {info:{id,n,t,fim}, a:{<id>:{<n>:base64}}}  ·  só os últimos pedaços ficam guardados.
   Banco gratuito: 10 GB por mês e 100 ligações ao mesmo tempo, somando o site. */
(function(g){
  'use strict';
  var URLB='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc_aovivo';
  var SEG=3,GUARDA=20,KBPS=40,TAXA=24000;
  function ler(c){return fetch(URLB+'/'+c+'.json?t='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json();});}
  function b64(u){var s='';for(var i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);}
  function bytes(t){var s=atob(t),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}

  /* ---------- quem fala ---------- */
  var F=null;
  async function falar(avisa){
    if(F)return;
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!navigator.mediaDevices||!AC||!window.AudioWorkletNode)throw new Error('este aparelho não consegue transmitir');
    var ctx=new AC({sampleRate:TAXA});ctx.resume(); /* logo no toque, senão o iPhone não libera */
    var f=F={id:'v'+Date.now(),n:0,fila:[],bytes:[],desde:0,ctx:ctx,avisa:avisa,vivo:true,nivel:0,ini:Date.now()};
    try{
      /* outra pessoa no ar? */
      var i=await ler('info');
      if(i&&!i.fim&&await noAr(i))throw new Error('já tem alguém ao vivo');
      f.mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      var cod="registerProcessor('voz',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4608);this.n=0}process(e){var c=e[0][0];if(c)for(var i=0;i<c.length;i++){this.b[this.n++]=c[i];if(this.n===4608){this.port.postMessage(this.b.slice());this.n=0}}return true}})";
      var u=URL.createObjectURL(new Blob([cod],{type:'text/javascript'}));
      await ctx.audioWorklet.addModule(u);URL.revokeObjectURL(u);
      f.w=new Worker('radio-mp3-worker.js?v=2');
      f.w.postMessage({inicio:1,canais:1,taxa:TAXA,kbps:KBPS,vivo:1});
      f.w.onmessage=function(m){if(m.data.mp3){f.bytes.push(m.data.mp3);corta(f,false);}};
      var no=new AudioWorkletNode(ctx,'voz');
      no.port.onmessage=function(m){if(!f.vivo)return;var p=0;for(var i=0;i<m.data.length;i+=8)p=Math.max(p,Math.abs(m.data[i]));f.nivel=p;f.desde+=m.data.length;f.w.postMessage({e:m.data});};
      ctx.createMediaStreamSource(f.mic).connect(no);
      f.mic.getAudioTracks()[0].onended=function(){parar('O microfone foi desligado.');};
      tela(f);f.vis=function(){if(!document.hidden){tela(f);ctx.resume();}};document.addEventListener('visibilitychange',f.vis);
      f.bat=setInterval(function(){if(f.vivo)avisa({ar:f.n>0,seg:Math.round((Date.now()-f.ini)/1000),nivel:f.nivel,atraso:f.fila.length});},500);
    }catch(e){fecha(f);throw e;}
  }
  function tela(f){try{navigator.wakeLock.request('screen').then(function(l){if(F!==f)l.release();else f.trava=l;},function(){});}catch(e){}}
  function corta(f,resto){
    if(!f.bytes.length||(!resto&&f.desde<SEG*TAXA))return;
    f.desde=0;var t=0;f.bytes.forEach(function(b){t+=b.length;});
    var u=new Uint8Array(t),p=0;f.bytes.forEach(function(b){u.set(b,p);p+=b.length;});f.bytes=[];
    f.fila.push(b64(u));envia(f);
  }
  async function envia(f){
    if(f.enviando)return;f.enviando=true;
    while(f.fila.length&&!f.desistiu){
      var n=f.n+1,o={info:{id:f.id,n:n,t:{'.sv':'timestamp'}}};
      o['a/'+f.id+'/'+n]=f.fila[0];if(n>GUARDA)o['a/'+f.id+'/'+(n-GUARDA)]=null;
      try{
        var c=new AbortController(),t=setTimeout(function(){c.abort();},15000);
        var r=await fetch(URLB+'.json',{method:'PATCH',body:JSON.stringify(o),signal:c.signal});clearTimeout(t);
        if(r.status===401||r.status===403){f.desistiu=true;parar('O banco não deixou transmitir.');break;}
        if(!r.ok)throw 0;
        f.n=n;f.fila.shift();
      }catch(e){if(!f.vivo&&Date.now()-f.fimEm>20000)break;await new Promise(function(ok){setTimeout(ok,1500);});}
    }
    f.enviando=false;
  }
  function fecha(f){f.vivo=false;clearInterval(f.bat);if(f.vis)document.removeEventListener('visibilitychange',f.vis);try{f.mic.getTracks().forEach(function(t){t.onended=null;t.stop();});}catch(e){}try{f.trava.release();}catch(e){}try{f.w.terminate();}catch(e){}try{f.ctx.close();}catch(e){}if(F===f)F=null;}
  async function parar(motivo){
    var f=F;if(!f||!f.vivo)return;
    f.vivo=false;f.fimEm=Date.now();corta(f,true);fecha(f);f.avisa({fim:true,motivo:motivo||''});
    while(f.enviando)await new Promise(function(ok){setTimeout(ok,200);});
    if(!f.n)return;
    try{await fetch(URLB+'/info.json',{method:'PATCH',body:JSON.stringify({fim:true})});}catch(e){}
    /* dá tempo de quem ouve terminar e limpa a voz do banco */
    setTimeout(function(){fetch(URLB+'/a/'+f.id+'.json',{method:'DELETE'}).catch(function(){});},60000);
  }

  /* ---------- quem ouve ---------- */
  /* está no ar se o número do pedaço continua andando (não depende do relógio do aparelho) */
  function noAr(i){return new Promise(function(ok){setTimeout(function(){ler('info').then(function(j){ok(!!j&&!j.fim&&j.id===i.id&&j.n>i.n);},function(){ok(false);});},7000);});}
  /* cb.entra() quando começa o ao vivo; cb.sai() quando acaba */
  function Ouvinte(a,cb){
    var o={ligado:false,vivo:false},visto=null,t=null,S=null;
    function volta(ms){clearTimeout(t);if(o.ligado)t=setTimeout(olha,ms);}
    function olha(){
      ler('info').then(function(i){
        if(!o.ligado)return;
        if(o.vivo){segue(i);return volta(2500);}
        if(i&&!i.fim&&visto&&visto.id===i.id&&i.n>visto.n){entra(i);visto=null;return volta(500);}
        var novo=i&&!i.fim&&(!visto||visto.id!==i.id);
        visto=i&&!i.fim?{id:i.id,n:i.n}:null;
        volta(novo?4000:20000); /* apareceu algo novo: confere logo se está mesmo andando */
      }).catch(function(){if(o.vivo&&Date.now()-S.mexeu>45000)sai();volta(o.vivo?2500:20000);});
    }
    function entra(i){
      o.vivo=true;S={id:i.id,prox:Math.max(1,i.n-2),ult:i.n,fila:[],mexeu:Date.now()};
      var MS=window.ManagedMediaSource||window.MediaSource,s=S;
      cb.entra();
      if(MS&&MS.isTypeSupported('audio/mpeg')){
        if(window.ManagedMediaSource)a.disableRemotePlayback=true;
        s.ms=new MS();var u=URL.createObjectURL(s.ms);a.src=u;
        s.ms.addEventListener('sourceopen',function(){URL.revokeObjectURL(u);if(S!==s||s.sb)return;s.sb=s.ms.addSourceBuffer('audio/mpeg');try{s.sb.mode='sequence';}catch(e){}s.sb.addEventListener('updateend',poe);poe();});
        toca();
      }
      segue(i);
    }
    function toca(){var p=a.play();if(p&&p.catch)p.catch(function(e){if(e&&e.name==='NotAllowedError'&&o.vivo)cb.bloqueou();});}
    function segue(i){
      var s=S;
      if(i&&i.id===s.id){if(i.n>s.ult){s.ult=i.n;s.mexeu=Date.now();}if(i.fim)s.fim=true;}else s.fim=true;
      if(!s.fim&&Date.now()-s.mexeu>45000)s.fim=true; /* quem falava caiu */
      if(s.prox<s.ult-GUARDA+4)s.prox=s.ult-2; /* ficou para trás: pula para o agora */
      busca(s);if(s.fim)acaba(s);
    }
    async function busca(s){
      if(s.busca)return;s.busca=true;
      while(S===s&&s.prox<=s.ult){
        try{var x=await ler('a/'+s.id+'/'+s.prox);if(S!==s)return;s.prox++;if(x){s.fila.push(bytes(x));poe();}}catch(e){break;}
      }
      s.busca=false;if(S===s&&s.fim)acaba(s);
    }
    function poe(){
      var s=S;if(!s)return;
      if(!s.ms)return emenda();
      if(!s.sb||s.sb.updating||s.ms.readyState!=='open')return;
      try{
        var b=a.buffered;
        if(b.length){
          var f=b.end(b.length-1);
          if(a.currentTime<b.start(0))a.currentTime=b.start(0);
          else if(f-a.currentTime>30)a.currentTime=f-8; /* atraso grande demais: chega mais perto do agora */
          if(a.currentTime-b.start(0)>90){s.sb.remove(0,a.currentTime-30);return;}
        }
        if(s.fila.length)s.sb.appendBuffer(s.fila.shift());
      }catch(e){}
    }
    /* aparelho sem MediaSource: toca os pedaços em grupos, um atrás do outro */
    function emenda(){
      var s=S;if(!s||s.tocando||s.fila.length<(s.fim||s.ja?1:3))return;
      s.tocando=s.ja=true;var u=URL.createObjectURL(new Blob(s.fila,{type:'audio/mpeg'}));s.fila=[];
      if(s.url)URL.revokeObjectURL(s.url);s.url=u;a.src=u;toca();
    }
    function acaba(s){
      if(s.busca||s.prox<=s.ult&&Date.now()-s.mexeu<60000)return;
      if(s.acabando)return;s.acabando=true;
      var lim=Date.now()+40000;
      (function v(){
        if(S!==s)return;
        var b=a.buffered,resto=s.ms?(b.length?b.end(b.length-1)-a.currentTime:0):(s.tocando?1:0);
        if((!s.fila.length&&resto<.4)||Date.now()>lim)return sai();
        poe();setTimeout(v,300);
      })();
    }
    function sai(){if(!o.vivo)return;solta();visto=null;cb.sai();}
    function solta(){if(S&&S.url)URL.revokeObjectURL(S.url);S=null;o.vivo=false;}
    o.fimDoPedaco=function(){if(S&&!S.ms){S.tocando=false;emenda();}};
    o.liga=function(){if(o.ligado)return;o.ligado=true;visto=null;olha();};
    o.desliga=function(){o.ligado=false;clearTimeout(t);solta();};
    return o;
  }
  g.OBPCAoVivo={falar:falar,parar:parar,falando:function(){return !!F;},Ouvinte:Ouvinte};
})(window);
