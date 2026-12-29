/* LOUVOR DO YOUTUBE NO PROGRAMA AO VIVO (29/12/2026). Usado pelo painel (radio-programa.js) e pelo site (radio-casa.js).
   Regras do YouTube: nada é baixado nem extraído. Cada ouvinte vê o vídeo no tocador oficial, sempre visível e sem nada por cima.
   O painel avisa em radio_mando.prog.yt = {id, t: hora em que o vídeo começou no painel, dur}; o ouvinte começa ATRASO segundos depois,
   que é o atraso da voz ao vivo. Enquanto o vídeo toca, a transmissão fica muda no aparelho; se ele não toca
   (tela apagada, vídeo bloqueado), o ouvinte continua na transmissão, que leva um fundo musical baixinho. */
var OBPCYt=(function(){
  'use strict';
  var ATRASO=6,api=null;
  function id(t){
    t=String(t||'').trim();
    var m=t.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})(?![\w-])/i);
    return m?m[1]:'';
  }
  /* só carrega o YouTube quando precisa */
  function abre(){
    return api||(api=new Promise(function(ok,erro){
      if(window.YT&&YT.Player)return ok(YT);
      var s=document.createElement('script'),t=setTimeout(function(){falha();},12000),antes=window.onYouTubeIframeAPIReady;
      function falha(){clearTimeout(t);api=null;s.remove();erro(new Error('O YouTube não abriu. Veja a internet.'));}
      window.onYouTubeIframeAPIReady=function(){clearTimeout(t);if(antes)antes();ok(window.YT);};
      s.src='https://www.youtube.com/iframe_api';s.onerror=falha;document.head.appendChild(s);
    }));
  }
  /* troca o elemento por um tocador; ev = {pronto(p), estado(n,p), erro(texto,codigo)} */
  function tocador(el,vid,ev,vars){
    return abre().then(function(YT){return new Promise(function(ok){
      var p=new YT.Player(el,{width:'100%',height:'100%',videoId:vid,playerVars:Object.assign({playsinline:1,rel:0,origin:location.origin},vars),events:{
        onReady:function(){ok(p);if(ev.pronto)ev.pronto(p);},
        onStateChange:function(e){if(ev.estado)ev.estado(e.data,p);},
        onAutoplayBlocked:function(){if(ev.preso)ev.preso();},
        onError:function(e){if(ev.erro)ev.erro(ERROS[e.data]||'Este vídeo não abriu. Procure outro.',e.data);}
      }});
    });});
  }
  var ERROS={2:'O link não está certo. Copie de novo no YouTube.',100:'Este vídeo foi apagado ou é particular. Procure outro.',101:'O dono deste vídeo não deixa tocar fora do YouTube. Procure outra gravação do mesmo louvor.'};ERROS[150]=ERROS[101];

  /* ---------- no aparelho de quem ouve ---------- */
  var som=null,hora=null,S=null,o={ATRASO:ATRASO,id:id,abre:abre,tocador:tocador,tocando:false};
  o.liga=function(a,h){som=a;hora=h;};
  function fecha(){
    var s=S;S=null;if(!s)return;clearInterval(s.bat);try{s.p.destroy();}catch(e){}s.cx.remove();
    if(o.tocando){o.tocando=false;som.muted=!!s.mudo;}
  }
  /* y = {id,t,dur,nome} ou null */
  o.ouve=function(y){
    if(!y||!y.id){fecha();return;}
    var k=y.id+'|'+y.t;if(S&&S.k===k)return;
    if(o.fechou===k)return;
    var quando=y.t+ATRASO*1000;if(y.dur&&hora()>quando+y.dur*1000-3000)return;
    if(S&&S.foi){var velha=S,falta=quando-1500-hora();if(falta>0){clearTimeout(velha.vez);velha.vez=setTimeout(function(){if(!S||S===velha)o.ouve(y);},falta);return;}} /* o anterior ainda está acabando aqui */
    fecha();
    var cx=document.createElement('section'),s=S={k:k,cx:cx};
    cx.id='yt-radio';cx.setAttribute('aria-label','Louvor do YouTube');
    /* o vídeo no menor tamanho que o YouTube aceita (200 x 200), nunca coberto; o botão grande só aparece se o aparelho prender o som */
    cx.innerHTML='<button type="button" class="yt-ouve" hidden>Toque aqui para ouvir o louvor</button><div class="yt-v"><div></div></div><div class="yt-t"><b>Tocando na rádio</b><span></span><button type="button" class="yt-f">Fechar</button></div>';
    var bt=cx.querySelector('.yt-ouve');
    cx.querySelector('span').textContent=y.nome||'Louvor do YouTube';
    cx.querySelector('.yt-f').onclick=function(){o.fechou=k;fecha();};
    document.body.appendChild(cx);
    function toca(){if(S!==s||s.foi)return;s.foi=Date.now();var pos=(hora()-quando)/1000;if(!som.muted)s.p.unMute();s.p.loadVideoById({videoId:y.id,startSeconds:pos>2?Math.floor(pos):0});}
    /* o aparelho não deixou o vídeo começar com som: segue mudo, no tempo certo, e pede um toque. A transmissão continua soando */
    function preso(){
      if(S!==s||s.preso||s.soa||!s.foi)return;s.preso=Date.now();bt.hidden=false;cx.classList.add('toque');
      if(s.p.getPlayerState()!==1){s.p.mute();s.p.playVideo();}
    }
    bt.onclick=function(){
      if(S!==s||!s.p)return;var falta=(hora()-quando)/1000-(s.p.getCurrentTime()||0);if(Math.abs(falta)>4)s.p.seekTo(Math.max(0,(hora()-quando)/1000),true);
      s.p.unMute();s.p.setVolume(100);s.p.playVideo();
      setTimeout(function(){if(S===s&&!s.soa)bt.textContent='Agora toque no vídeo';},1800); /* iPhone: o toque tem de ser no próprio vídeo */
    };
    tocador(cx.querySelector('.yt-v div'),y.id,{
      estado:function(n){if(S===s&&s.foi&&n===0)fecha();},
      preso:function(){preso();},
      erro:function(){if(S===s)fecha();}
    }).then(function(p){
      if(S!==s){try{p.destroy();}catch(e){}return;}
      s.p=p;setTimeout(toca,Math.max(0,quando-hora()));
      /* o som é sempre de um só: do vídeo quando ele toca à vista e com som, senão da transmissão */
      s.bat=setInterval(function(){
        if(!s.foi)return;
        var anda=p.getPlayerState()===1&&!document.hidden,quieto=o.tocando?s.mudo:som.muted,sim=anda&&(quieto||!p.isMuted());
        s.soa=sim;
        if(sim){
          if(!o.tocando){o.tocando=true;s.mudo=som.muted;s.preso=0;bt.hidden=true;cx.classList.remove('toque');}
          som.muted=true;if(s.mudo){if(!p.isMuted())p.mute();}else p.setVolume(Math.round(som.volume*100));
        }else{
          if(o.tocando){o.tocando=false;som.muted=!!s.mudo;}
          if(!document.hidden&&Date.now()-s.foi>3500&&p.getPlayerState()!==3)preso();
        }
      },400);
    }).catch(function(){if(S===s)fecha();});
  };
  /* tecla Mudo do rádio enquanto o vídeo toca; devolve se foi com ele */
  o.mudo=function(){if(!o.tocando||!S)return false;S.mudo=!S.mudo;if(!S.mudo)S.p.unMute();return true;};
  o.calado=function(){return o.tocando&&S?!!S.mudo:null;};
  return o;
})();
