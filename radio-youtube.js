/* LOUVOR DO YOUTUBE NO PROGRAMA AO VIVO (29/12/2026). Usado pelo painel (radio-programa.js) e pelo site (radio-casa.js).
   Regras do YouTube: nada é baixado nem extraído. Cada ouvinte vê o vídeo no tocador oficial, sempre visível e sem nada por cima.
   O painel avisa em radio_mando.prog.yt = {id, t: hora em que o vídeo começou no painel, dur}; o ouvinte começa ATRASO segundos depois,
   que é o atraso da voz ao vivo. Enquanto o vídeo toca, a transmissão fica muda no aparelho; se ele não toca
   (tela apagada, vídeo bloqueado), o ouvinte continua na transmissão, que leva um fundo musical baixinho. */
var OBPCYt=(function(){
  'use strict';
  var ATRASO=6,api=null,DEDO=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches); /* celular: o aviso "Sem som?" fica à vista até o primeiro toque, porque lá o vídeo pode andar mudo sem a página saber */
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
  o.aberto=function(y){return !!S&&S.k===y.id+'|'+y.t;};
  o.liga=function(a,h){som=a;hora=h;};
  function fecha(){
    var s=S;S=null;if(!s)return;clearInterval(s.bat);document.removeEventListener('click',s.dedo,true);try{s.p.destroy();}catch(e){}s.cx.remove();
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
    cx.innerHTML='<button type="button" class="yt-ouve" hidden>Toque aqui para ouvir o louvor</button><div class="yt-v"><div></div></div><div class="yt-t"><b>Tocando na rádio</b><span></span><button type="button" class="yt-s" hidden>Sem som?</button><button type="button" class="yt-f">Fechar</button></div>';
    var bt=cx.querySelector('.yt-ouve');
    cx.querySelector('span').textContent=y.nome||'Louvor do YouTube';
    cx.querySelector('.yt-f').onclick=function(){o.fechou=k;fecha();};
    document.body.appendChild(cx);
    function toca(){if(S!==s||s.foi)return;s.foi=Date.now();var pos=(hora()-quando)/1000;s.p.mute();s.p.loadVideoById({videoId:y.id,startSeconds:pos>2?Math.floor(pos):0});diz('O YouTube está abrindo');} /* começa mudo, que todo celular aceita, e o som é ligado logo que anda: assim não dependemos do mudo próprio do YouTube, que a página não enxerga */
    /* mostra o botão. barrou = o aparelho recusou o som: segue mudo, no tempo certo, até um toque. A transmissão continua soando.
       Só tira o som quando o aparelho recusou mesmo: durante o comercial o YouTube também diz que o vídeo "não começou" (29/12/2026: ficava mudo depois do comercial) */
    function diz(t){cx.querySelector('.yt-t b').textContent=t;}
    /* com o som saindo, some tudo: fica só um "Sem som?" pequeno ao lado, para o caso raro */
    function solto(){s.preso=0;bt.hidden=true;cx.classList.remove('toque');diz('Tocando na rádio');cx.querySelector('.yt-s').hidden=!DEDO||!!s.tocou;}
    function preso(barrou){
      if(S!==s||s.soa||!s.foi)return;bt.textContent='Toque aqui para ouvir o louvor';
      if(!s.preso){s.preso=Date.now();bt.hidden=false;cx.classList.add('toque');}
      if(barrou&&!s.barrou){s.barrou=true;s.p.mute();s.p.playVideo();}
    }
    bt.onclick=cx.querySelector('.yt-s').onclick=solta;
    function solta(){
      if(S!==s||!s.p||!s.foi)return;s.barrou=false;s.tocou=true;s.ult=Date.now();if(s.mudo)s.mudo=false;if(!o.tocando)som.muted=false;var foi=s.p.getCurrentTime()||0,falta=(hora()-quando)/1000-foi;if(foi>.5&&Math.abs(falta)>45)s.p.seekTo(Math.max(0,(hora()-quando)/1000),true);
      s.p.mute();s.p.unMute();s.p.setVolume(100);s.p.playVideo();if(s.soa)solto();
      setTimeout(function(){if(S===s&&!s.soa)bt.textContent='Agora toque no vídeo';},1800); /* iPhone: o toque tem de ser no próprio vídeo */
    }
    /* um toque em qualquer lugar da página também solta o som */
    s.dedo=function(e){if(!s.tocou&&s.preso&&!cx.contains(e.target)&&!(e.target.closest&&e.target.closest('#radio-card button,#radio-card input')))solta();};document.addEventListener('click',s.dedo,true);
    tocador(cx.querySelector('.yt-v div'),y.id,{
      estado:function(n){if(S===s&&s.foi&&n===0)fecha();},
      preso:function(){preso(true);},
      erro:function(){if(S===s)fecha();}
    }).then(function(p){
      if(S!==s){try{p.destroy();}catch(e){}return;}
      s.p=p;setTimeout(toca,Math.max(0,quando-hora()));
      /* o som é sempre de um só: do vídeo quando ele toca à vista e com som, senão da transmissão */
      s.bat=setInterval(function(){
        if(!s.foi)return;
        var est=p.getPlayerState(),anda=est===1&&!document.hidden,ja=Date.now(),quieto=o.tocando?s.mudo:som.muted,sim=anda&&(quieto||!p.isMuted());
        s.soa=sim;
        /* o vídeo anda mudo sem ninguém ter pedido (acontece depois do comercial): liga o som sozinho. Se o aparelho não deixar, ele pausa: aí volta mudo e o botão pede o toque */
        if(est!==s.est){s.est=est;s.desde=ja;}
        /* o comercial atrasou: pula para o ponto da rádio, senão o fim do louvor seria cortado */
        var atras=(hora()-quando)/1000-(p.getCurrentTime()||0);if(anda&&!s.certo){s.certo=true;if(atras>8)p.seekTo(atras,true);}
        var pode=!navigator.userActivation||navigator.userActivation.hasBeenActive;
        if(anda&&!sim&&!s.barrou&&pode&&(s.tenta||0)<4){if(ja-(s.ult||0)>1500){s.tenta=(s.tenta||0)+1;s.ult=ja;p.unMute();p.setVolume(100);}}
        else if(est===2&&s.ult&&ja-s.ult<1500)preso(true);
        if(sim){s.tenta=0;
          if(!o.tocando){o.tocando=true;s.mudo=som.muted;solto();}
          som.muted=true;if(s.mudo){if(!p.isMuted())p.mute();}else p.setVolume(Math.round(som.volume*100));
        }else{
          if(o.tocando){o.tocando=false;som.muted=!!s.mudo;}
          /* o botão grande só aparece se precisa mesmo do dedo: o som foi recusado, ou o vídeo parou. Comercial e internet lenta não contam (até 45 s) */
          if(!document.hidden&&(anda?s.barrou||!pode||(s.tenta||0)>3&&ja-s.ult>1500:ja-s.desde>(est===2?2500:45000)))preso();
        }
      },400);
    }).catch(function(){if(S===s)fecha();});
  };
  /* tecla Mudo do rádio enquanto o vídeo toca; devolve se foi com ele */
  o.mudo=function(){if(!o.tocando||!S)return false;S.mudo=!S.mudo;if(!S.mudo)S.p.unMute();return true;};
  o.calado=function(){return o.tocando&&S?!!S.mudo:null;};
  return o;
})();
