/* Tocador da rádio gratuita (radio-gratis.html). A conta do que está no ar fica em radio-propria.js. */
(function(){
  'use strict';
  var FB='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc';
  var FRASE='Louvores e Palavra de Deus o dia todo',NOME='Rádio OBPC Jd. São Fernando';
  function q(i){return document.getElementById(i);}
  var a=q('radio-audio'),card=q('radio-card');
  var ligada=false,pausada=false,tocados=0,erros=0,lista=[],cfg={},atual=null,dif=0,leu=false,espera=null;
  if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform)))document.documentElement.classList.add('no-cel');

  /* hora certa do servidor: celular com relógio errado também acompanha a programação */
  function hora(){return Date.now()+dif;}
  function acertaHora(){var t0=Date.now();return fetch(location.pathname+'?h='+t0,{method:'HEAD',cache:'no-store'}).then(function(r){var d=Date.parse(r.headers.get('date')||'');if(d)dif=d+500-(t0+Date.now())/2;}).catch(function(){});}
  function ler(k){return fetch(FB+'/'+k+'.json?t='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json();});}
  function carrega(){return Promise.all([ler('radio_lista'),ler('radio_cfg')]).then(function(r){lista=OBPCRadio.lista(r[0]);cfg=r[1]||{};leu=true;});}

  function msg(t){q('radio-faixa').textContent=t;}
  function tela(){
    var luz=card.classList.contains('tocando');
    [['pl-toca',ligada],['pl-pausa',pausada],['pl-mudo',a.muted]].forEach(function(x){q(x[0]).setAttribute('aria-pressed',x[1]?'true':'false');});
    q('pl-est').textContent=ligada?(luz?(a.muted?'Sem som (mudo)':'Tocando'):'Ligando'):pausada?'Pausada':'Desligada';
    q('pl-tempo').textContent=(tocados>=3600?Math.floor(tocados/3600)+':':'')+('0'+Math.floor(tocados/60)%60).slice(-2)+':'+('0'+tocados%60).slice(-2);
    q('pl-vn').textContent=Math.round(a.volume*10);
    q('radio-rot').textContent=ligada?'Desligar':'Ligar';
    q('radio-play').textContent=ligada?'❚❚':'▶';
    q('radio-play').setAttribute('aria-label',ligada?'Desligar a rádio':'Tocar a rádio');
  }
  function luz(t){card.classList.toggle('tocando',t);tela();}

  function toca(n){
    if(!ligada)return;
    if(!n){ligada=true;luz(false);msg('Ainda não há músicas. Coloque no painel, em Rádio gratuita.');return;}
    atual=n;
    var pos=n.pos,p;
    a.src=n.item.url;
    if(pos>1)a.addEventListener('loadedmetadata',function f(){a.removeEventListener('loadedmetadata',f);try{a.currentTime=Math.min(pos,(a.duration||n.item.dur)-1);}catch(e){}});
    p=a.play();
    if(p&&p.catch)p.catch(function(e){if(e&&e.name==='NotAllowedError'&&ligada){desliga();msg('Toque em Tocar para ouvir');}});
    msg(n.item.nome||FRASE);
    var x=q('rg-prox');x.hidden=!n.prox;x.textContent=n.prox?'A seguir: '+(n.prox.nome||NOME):'';
    try{if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:n.item.nome||NOME,artist:NOME,artwork:[{src:'favicon-512.png',sizes:'512x512',type:'image/png'}]});}catch(e){}
  }
  /* alguém começou a falar ao vivo no painel: a música para, a voz entra; quando acaba, a programação volta */
  var ouvinte=OBPCAoVivo.Ouvinte(a,{
    entra:function(){clearTimeout(espera);atual=null;luz(false);selo('Ao vivo agora');msg('Ao vivo: Pastor na rádio');q('rg-prox').hidden=true;},
    sai:function(){selo('No ar · 24 horas');if(ligada)toca(OBPCRadio.agora(lista,cfg,hora()));},
    bloqueou:function(){desliga();msg('Toque em Tocar para ouvir');}
  });
  function selo(t){var s=card.querySelector('.ao-vivo');s.lastChild.textContent=t;}
  /* no fim de uma música: segue o relógio, mas sem cortar o começo da próxima por causa de poucos segundos */
  function proxima(){
    if(!ligada)return;
    if(ouvinte.vivo)return ouvinte.fimDoPedaco();
    var n=OBPCRadio.agora(lista,cfg,hora());
    if(n&&atual&&n.item.url===atual.item.url&&n.item.dur-n.pos<30)n=OBPCRadio.agora(lista,cfg,hora()+(n.item.dur-n.pos+.5)*1000);
    if(n&&n.pos<30)n.pos=0;
    toca(n);
  }
  function liga(){
    if(ligada)return;
    ligada=true;pausada=false;erros=0;a.muted=false;tela();msg('Ligando a rádio…');ouvinte.liga();
    /* com a lista já lida, toca dentro do próprio toque da pessoa (o iPhone exige) */
    if(leu)toca(OBPCRadio.agora(lista,cfg,hora()));
    else pronto.then(function(){if(leu)toca(OBPCRadio.agora(lista,cfg,hora()));else{desliga();msg('Sem internet. Toque em Tocar para tentar de novo.');pronto=comeca();}});
  }
  function desliga(){ouvinte.desliga();selo('No ar · 24 horas');ligada=false;pausada=false;tocados=0;atual=null;clearTimeout(espera);a.pause();a.removeAttribute('src');a.load();q('rg-prox').hidden=true;msg(FRASE);luz(false);}
  function pausa(){if(!ligada)return;var t=tocados;desliga();pausada=true;tocados=t;msg('Pausada. Toque em Tocar para voltar');tela();}

  a.addEventListener('playing',function(){if(!ligada)return;erros=0;luz(true);});
  a.addEventListener('ended',proxima);
  a.addEventListener('pause',function(){setTimeout(function(){if(ligada&&!ouvinte.vivo&&a.paused&&!a.ended&&!a.error&&a.getAttribute('src')&&card.classList.contains('tocando'))pausa();},400);});
  a.addEventListener('error',function(){
    if(!ligada||!a.getAttribute('src')||ouvinte.vivo)return;
    luz(false);erros++;
    clearTimeout(espera);
    if(erros>5){desliga();msg('Não consegui tocar. Veja a internet e toque em Tocar.');return;}
    /* música com defeito: passa para a seguinte; queda de internet: a mesma conta tenta de novo */
    msg('Reconectando…');
    espera=setTimeout(function(){
      if(!ligada)return;
      if(erros<2||!atual||!atual.prox)return toca(OBPCRadio.agora(lista,cfg,hora()));
      toca({item:atual.prox,pos:0,prox:null});
    },1500*erros);
  });
  q('radio-vol').addEventListener('input',function(){a.volume=+this.value;if(a.volume>0)a.muted=false;tela();});
  setInterval(function(){if(ligada&&card.classList.contains('tocando')){tocados++;tela();}},1000);
  setInterval(function(){carrega().catch(function(){});},5*60000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)acertaHora();});

  window.radioTocar=liga;window.radioPausar=pausa;window.radioParar=desliga;
  window.radioMudo=function(){a.muted=!a.muted;tela();};
  window.radioAlternar=function(){if(ligada)desliga();else liga();};
  function comeca(){return Promise.all([acertaHora(),carrega().catch(function(){})]);}
  var pronto=comeca();
  tela();
})();
