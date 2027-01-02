/* Rádio gratuita na página inicial. O visual e os botões são os do index.html; aqui fica só de onde vem o som.
   Voltar para a rádio paga: painel, aba Rádio, "Rádio que toca no site" (radio_cfg.paga).
   Usa do index.html: radio, radioOn, _rErr, _rT, radioMsg, radioLuz, radioParar, radioFalhou, radioConecta. */
var RPROPRIA=(function(){
  'use strict';
  var FBR='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc',NOME='Rádio OBPC Jd. São Fernando';
  var lista=[],cfg={},mando=null,atual=null,leu=false,voz='',o={};
  var hora=OBPCRadio.hora,acertaHora=OBPCRadio.acertaHora;
  /* a página já recebe tudo do painel (D): só busca de novo se ela não estiver ligada */
  function ler(k){if(_ultCarga&&(aoVivo()||Date.now()-_ultCarga<3e5))return Promise.resolve(D[k]===undefined?null:D[k]);return fetch(FBR+'/'+k+'.json?t='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json();});}
  function carrega(){return Promise.all([ler('radio_lista'),ler('radio_cfg'),ler('radio_mando'),ler('aniversariantes').catch(function(){return null;})]).then(function(r){return OBPCRadio.confereNuvem(r[0]).then(function(){return r;});}).then(function(r){lista=OBPCRadio.lista(r[0]);OBPCRadio.festa(r[3]);var era=o.paga();cfg=r[1]||{};var mudou=leu&&era!==o.paga();veste();if(mudou&&radioOn){ouvinte.desliga();atual=null;_rErr=0;radioLuz(false);radioConecta();}obedece(r[2]);});}
  /* comando novo do painel (hora certa já, pular, trocar de playlist, gravação, ao vivo): vale na hora */
  function obedece(m){
    efeito(m);
    if(mando&&(!m||(+m.em||0)<(+mando.em||0)))return; /* resposta atrasada: já temos um mais novo */
    var novo=leu&&m&&m.id&&(!mando||mando.id!==m.id);mando=m&&m.id?m:null;
    if(!novo||!radioOn||o.paga())return;
    if(m.corta){var ouvia=ouvinte.vivo;ouvinte.corta(m.corta);if(ouvia||!m.item)return;} /* saiu do ao vivo: para na hora, passa a vinheta e a música volta */
    ytVe();
    if(m.vivo){if(ouvinte.vivo)mostraVivo();else if(m.suave&&!radio.paused)return baixa(function(){ouvinte.ja(m.vivo);});return ouvinte.ja(m.vivo);}
    if(ouvinte.vivo)return;
    var n=agora();if(n&&n.pos<5)n.pos=0;_rErr=0;toca(n);
  }
  /* efeito e igreja respondendo (31/12/2026): soa por cima do que estiver tocando, sem parar nem abaixar nada (pedido do Pastor). Os arquivos de radio-musicas/ar têm o volume médio dos louvores: dá para ouvir, sem destaque. Três tocadores, para um clique não cortar o outro */
  var fx=[],fxUlt='',fxVez=0,SEMSOM='data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';
  for(var q=0;q<3;q++)(function(a){a.preload='auto';a.onended=a.onerror=function(){fxFim(a);};fx.push(a);})(new Audio());
  function fxFim(a){if(!a.soa)return;a.soa=0;clearTimeout(a.lim);}
  /* o celular só deixa tocar o que já foi tocado num toque da pessoa: aproveita o toque que ligou a rádio */
  window.addEventListener('click',function(){if(!radioOn||fx.solto||fx.some(function(a){return a.soa;}))return;fx.solto=1;fx.forEach(function(a){a.src=SEMSOM;var p=a.play();if(p&&p.catch)p.catch(function(){});});});
  function efeito(m){
    var e=m&&m.ef;if(!e||!e.id||e.id===fxUlt)return;fxUlt=e.id;
    if(!radioOn||_rInt||o.paga()||radio.muted||Math.abs(hora()-e.t)>12000||!/^[a-z0-9-]+$/.test(e.n))return; /* velho: não toca atrasado */
    var a=fx[fxVez++%3];fxFim(a);
    a.soa=1;a.src='radio-musicas/ar/efeito-'+e.n+'.mp3';a.volume=baixando?volAntes:radio.volume;a.lim=setTimeout(function(){fxFim(a);},25000);
    var p=a.play();if(p&&p.catch)p.catch(function(){fxFim(a);});
  }
  function fxPara(){fx.forEach(function(a){if(a.soa){a.pause();fxFim(a);}});}
  /* devocional: o louvor abaixa em 2 s antes de o ao vivo entrar (no iPhone o volume é só do aparelho: lá troca direto) */
  var baixando=0,volAntes=1;
  function volta(){if(!baixando)return;clearInterval(baixando);baixando=0;radio.volume=volAntes;}
  function baixa(ok){
    volta();volAntes=radio.volume;var n=0;
    baixando=setInterval(function(){
      if(++n<=20){radio.volume=volAntes*(1-n/20);return;}
      if(n===21)ok();
      if(n>50)volta(); /* não entrou: a música volta */
    },100);
  }
  /* programa ao vivo: nome do programa e o louvor que está tocando nele (radio_mando.prog) */
  function mostraVivo(){
    var p=mando&&mando.vivo&&mando.prog||{},prog=p.p?p.p+(p.a?', com '+p.a:''):p.a?'Ao vivo com '+p.a:'Ao vivo: Pastor na rádio';
    radioMsg(p.m?'♪ '+p.m:prog);
    try{navigator.mediaSession.metadata=new MediaMetadata({title:p.m||prog,artist:p.m&&p.p||NOME,artwork:[{src:'favicon-512.png',sizes:'512x512',type:'image/png'}]});}catch(e){}
  }
  /* louvor do YouTube no programa: abre o vídeo por cima do rádio (radio-youtube.js) */
  /* a voz ao vivo pode falhar uns segundos no celular: isso não fecha o vídeo que já está aberto; só fecha quando o painel manda ou ele acaba */
  function ytVe(){var p=mando&&mando.vivo&&mando.prog;OBPCYt.ouve(radioOn&&p&&p.yt&&(ouvinte.vivo||OBPCYt.aberto(p.yt))?Object.assign({nome:p.m},p.yt):null);}
  OBPCYt.liga(radio,hora);
  function agora(){return OBPCRadio.noAr(lista,cfg,mando,hora());}
  function depois(n){return OBPCRadio.depois(lista,cfg,mando,hora(),n);}
  function selo(t){var s=document.querySelector('#radio-card .ao-vivo');if(s)s.lastChild.textContent=t;}
  function veste(){var f=document.querySelector('.pl-fora');if(f)f.hidden=!o.paga();if(!o.vivo())selo('No ar · 24 horas');}
  var ouvinte=OBPCAoVivo.Ouvinte(radio,{
    entra:function(){volta();clearTimeout(_rT);atual=null;radioLuz(false);selo('Ao vivo agora');mostraVivo();ytVe();},
    sai:function(){ytVe();selo('No ar · 24 horas');if(radioOn){_rErr=0;radioLuz(false);radioConecta();}},
    bloqueou:function(){radioInterrompida(true);}
  });
  /* 29/12/2026: com a tela do celular apagada, uns segundos sem som entre uma coisa e outra bastam para o aparelho desligar a rádio.
     A hora certa só era montada depois que a vinheta acabava, e ali a rádio parava. Agora o que vem no próximo minuto já fica pronto antes. */
  var pronta={},usando='';
  function chave(n){return (n.fixo||n.dia+'/'+n.i)+'|'+n.item.url;}
  function larga(k){var e=pronta[k];delete pronta[k];if(e){e.fora=1;if(e.ab)e.ab.abort();if(e.url)URL.revokeObjectURL(e.url);}}
  function prepara(){
    if(!radioOn||!leu||o.paga()||ouvinte.vivo||!atual||radio.paused)return;
    var dur=isFinite(radio.duration)&&radio.duration||atual.item.dur,t=hora()+Math.max(0,dur-radio.currentTime)*1000,n=atual,quer={};
    for(var k=0;k<4&&t-hora()<60000;k++){
      n=OBPCRadio.depois(lista,cfg,mando,t,n);if(!n)break;
      var c=chave(n);quer[c]=1;if(!pronta[c])busca(c,n,t);t+=Math.max(1,n.item.dur-n.pos)*1000;
    }
    Object.keys(pronta).forEach(function(c){if(!quer[c]&&c!==usando)larga(c);});
  }
  function busca(c,n,t){
    var e=pronta[c]={t:t},h=n.item.tipo==='hora';if(!h&&n.item.dur>900)return; /* pregação comprida: direto da nuvem, para não pesar no celular */
    if(!h)e.ab=new AbortController();
    (h?OBPCVoz.monta(t,n.item.clima):fetch(n.item.url,{signal:e.ab.signal}).then(function(r){if(r.status===404||r.status===401)ruins[n.item.url]=Date.now();if(!r.ok)throw 0;return r.blob();}).then(function(b){return {blob:new Blob([b],{type:'audio/mpeg'})};})).then(function(v){
      e.ab=null;if(!e.fora){e.nome=v.texto;e.url=URL.createObjectURL(v.blob);}
    }).catch(function(){e.ab=null;if(pronta[c]===e)setTimeout(function(){if(pronta[c]===e)delete pronta[c];},8000);}); /* tenta de novo; se não der, toca direto da nuvem, como antes */
  }
  setInterval(prepara,4000);radio.addEventListener('playing',function(){setTimeout(prepara,200);});
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&radioOn&&leu&&!_rInt&&!o.paga()&&!ouvinte.vivo&&radio.paused&&Date.now()-tocou>4000)radioConecta();}); /* o aparelho segurou a página: volta ao olhar para ela */
  var tocou=0;
  /* louvor que não abre: toca outro de tamanho parecido no lugar, sem deixar a rádio muda até a vez do seguinte */
  var ruins={};
  function ruim(u){return ruins[u]>Date.now()-6e5;}
  function outro(n){
    var l=o.louvores().filter(function(x){return !ruim(x.url)&&!OBPCRadio.muda(x);}).sort(function(a,b){return Math.abs(a.dur-n.item.dur)-Math.abs(b.dur-n.item.dur);});
    return l.length?Object.assign({},n,{item:l[0],pos:0}):n;
  }
  function toca(n){
    if(n&&n.item.tipo!=='hora'&&ruim(n.item.url))n=outro(n);
    tocou=Date.now();
    volta();clearTimeout(_rT);
    if(!n){atual=null;radioLuz(false);radioMsg(OBPCRadio.semNuvem()?'Os louvores voltam em breve: estamos trocando a nuvem das músicas.':'Os louvores estão sendo preparados. Volte daqui a pouco.');_rT=setTimeout(function(){carrega().catch(function(){}).then(function(){if(radioOn&&!atual&&!ouvinte.vivo)radioConecta();});},30000);return;} /* continua esperando: se alguém falar ao vivo, entra */
    atual=n;_rT=setTimeout(radioFalhou,30000);
    var c=chave(n),e=pronta[c];if(_rErr){larga(c);e=null;}else if(usando&&usando!==c)larga(usando);usando=c;if(e&&!e.url)e=null;
    if(n.item.tipo==='hora'){
      /* a hora certa já passou da metade: vai direto para o louvor */
      if(n.pos>3)return toca(depois(n));
      if(e&&Math.abs(hora()-e.t)<30000){n.item={url:'hora',tipo:'hora',nome:e.nome,dur:n.item.dur};radio.src=e.url;return da();}
      OBPCVoz.monta(hora(),n.item.clima).then(function(v){
        if(atual!==n||!radioOn||ouvinte.vivo)return;
        n.item={url:'hora',tipo:'hora',nome:v.texto,dur:n.item.dur};
        if(voz)URL.revokeObjectURL(voz);voz=radio.src=URL.createObjectURL(v.blob);da();
      }).catch(function(){if(atual===n&&radioOn&&!ouvinte.vivo)toca(depois(n));});
      return;
    }
    var pos=n.pos;radio.src=e?e.url:n.item.url;
    if(pos>1)radio.addEventListener('loadedmetadata',function f(){radio.removeEventListener('loadedmetadata',f);if(atual===n)try{radio.currentTime=Math.min(pos,(radio.duration||n.item.dur)-1);}catch(e){}});
    da();
  }
  function da(){var p=radio.play();if(p&&p.catch)p.catch(function(e){if(radioOn&&e&&e.name==='NotAllowedError'&&atual)radioInterrompida(true);});}
  /* a rádio aberta em duas abas (ou no aplicativo e no navegador) soava uma por cima da outra: toca só na última que ligou (31/12/2026) */
  try{var abas=new BroadcastChannel('obpc-radio');radio.addEventListener('playing',function(){if(radioOn)abas.postMessage(1);});abas.onmessage=function(){if(radioOn)radioParar();};}catch(e){}
  o.efeito=efeito;
  o.mando=function(){carrega().catch(function(){});};
  o.louvores=function(){return lista.filter(function(x){return !x.off&&(x.tipo==='musica'||!x.tipo);});};
  o.vivo=function(){return ouvinte.vivo;};
  o.paga=function(){return cfg.paga===true;};
  o.conecta=function(){
    if(!leu){pronto.then(function(){if(radioOn&&!atual&&!ouvinte.vivo)radioConecta();});return;}
    ouvinte.liga();
    /* a mesma música falhou duas vezes: passa para a seguinte */
    if(_rErr>1&&atual){if(atual.item.tipo==='hora'||atual.fixo)return toca(depois(atual));ruins[atual.item.url]=Date.now();return toca(atual);}
    var n=agora();if(n&&n.fixo&&n.pos<5)n.pos=0;toca(n);
  };
  /* no fim de cada uma vem a seguinte da programação, do começo */
  o.proxima=function(){
    if(!radioOn)return;
    if(ouvinte.vivo)return ouvinte.fimDoPedaco();
    toca(depois(atual));
  };
  o.mostra=function(){
    if(ouvinte.vivo)return mostraVivo();
    if(!atual)return;
    var nm=String(atual.item.nome||NOME).replace(/(\s*\(\d+\)|\s*-\s*c[oó]pia)+\s*$/i,'')||NOME; /* sem o "Copia" do nome do arquivo */
    radioMsg('♪ '+nm);
    try{navigator.mediaSession.metadata=new MediaMetadata({title:nm,artist:NOME,artwork:[{src:'favicon-512.png',sizes:'512x512',type:'image/png'}]});}catch(e){}
  };
  o.desliga=function(){fxPara();volta();ouvinte.desliga();OBPCYt.ouve(null);atual=null;veste();};
  /* sem o banco (internet ruim ou bloqueio), toca os hinos que já vêm com o site */
  var pronto=Promise.all([acertaHora(),Promise.race([carrega().catch(function(){}),new Promise(function(ok){setTimeout(ok,8000);})])]).then(function(){leu=true;veste();});
  setInterval(function(){carrega().catch(function(){});},5*60000);
  /* celular às vezes perde o aviso em tempo real sem perceber (troca de rede, tela apagada): com a rádio ligada, confere também por conta própria */
  setInterval(function(){
    if(!radioOn||!leu||o.paga())return;
    fetch(FBR+'/radio_mando.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(m){
      efeito(m);if(!m||!m.id||mando&&(mando.id===m.id||(+m.em||0)<=(+mando.em||0)))return;
      D.radio_mando=m;
      if(aoVivo())return carrega();
      return carregar().then(carrega); /* sem o aviso ligado, a lista daqui também pode estar velha */
    }).catch(function(){});
  },4000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)acertaHora();});
  return o;
})();
