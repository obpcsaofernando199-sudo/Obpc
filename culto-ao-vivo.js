/* CULTO AO VIVO NA RÁDIO, pelo celular do Estúdio de Mídia (29/12/2026, pedido do Pastor).
   Um toque: entra a vinheta "Ouça um pouquinho do nosso culto ao vivo" e, no fim dela, abre o microfone.
   Ao parar, o som do culto baixa aos poucos, entra "Você ouviu momentos do nosso culto" e a rádio volta sozinha à programação.
   Quem transmite é o radio-aovivo.js (o mesmo NO AR do painel). O painel manda mais: se o Pastor entrar ou sair por lá, este para.
   Precisa de radio-musicas/lista.js, radio-propria.js, radio-aovivo.js e nuvem.js. */
(function(g){
  'use strict';
  var FB='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc/';
  var VINHETAS=['radio-musicas/vinheta-culto-homem.mp3?v=1','radio-musicas/vinheta-culto-mulher.mp3?v=1'];
  var SAIDAS=['radio-musicas/vinheta-culto-fim-homem.mp3?v=1','radio-musicas/vinheta-culto-fim-mulher.mp3?v=1'];
  var LIMITE=15*60; /* segundos por vez: o banco grátis dá 10 GB por mês, somando o site */
  function $(i){return document.getElementById(i);}
  var R=g.OBPCRadio,V=g.OBPCAoVivo,x=null,outro=false,liberado=false,giro=0,N=g.OBPCNuvem,pergTs=0,fechou=false;
  if(!R||!V||!$('tela-vivo'))return;
  /* mudo no celular: a vinheta não pode sair no meio do culto */
  V.ajuste.fone=false;V.ajuste.fundo='';V.ajuste.mic='';V.ajuste.filtro='culto';
  function le(c){return fetch(FB+c+'.json?t='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json();});}
  function diz(t,mal){var e=$('viv-st');e.textContent=t;e.classList.toggle('verm',!!mal);}
  function cron(s){return ('0'+Math.floor(s/60)).slice(-2)+':'+('0'+Math.floor(s%60)).slice(-2);}
  function doDia(l){return l[Math.floor(Date.now()/864e5)%2];} /* um dia voz de homem, outro de mulher */
  /* 'fora' | 'liga' | 'vinheta' | 'ar' | 'saindo' */
  function mostra(e){
    var no=e!=='fora',b=$('viv-bt');b.textContent=e==='saindo'?'SAIR JÁ':no?'PARAR':'ENTRAR AO VIVO';b.classList.toggle('para',no);
    $('viv-voltar').hidden=no;$('viv-sinal').className='viv-sinal '+e;
    $('viv-sinal').textContent={fora:'FORA DO AR',liga:'LIGANDO',vinheta:'VINHETA',ar:'NO AR',saindo:'SAINDO'}[e];
    if(!no){$('viv-t').textContent='00:00';$('viv-mais').hidden=true;nivel(0);}
  }
  function nivel(v){var c=$('viv-nivel').children,n=Math.round(Math.min(1,Math.sqrt(v)*1.15)*c.length);for(var i=0;i<c.length;i++)c[i].style.height=i<n?'44px':'6px';}
  for(var k=0;k<14;k++)$('viv-nivel').appendChild(document.createElement('i'));

  /* ---- recado para quem ouve (radio_mando), igual ao do painel ---- */
  var mando=null;
  function poe(m){mando=m;return fetch(FB+'radio_mando.json',{method:'PUT',body:JSON.stringify(m)}).then(function(r){if(!r.ok)throw 0;});}
  async function insiste(f,vale){for(var i=0;i<40&&vale();i++){try{return await f();}catch(e){await new Promise(function(ok){setTimeout(ok,1500);});}}}
  function entrou(m,id){m=m||{};var t=R.hora();return Object.assign({},m,{em:t,id:id,vivo:id,corta:null,prog:{p:'Culto ao vivo',a:'',m:''}},m.volta?{}:{t:t,fim:t});}
  /* calmo: saiu com a vinheta de despedida. Não corta quem ouve: o que falta tocar toca até o fim */
  function saiu(m0,id,calmo){
    var m=Object.assign({},m0||{}),t=R.hora(),v=!calmo&&m.vivo===id?R.lista(g.OBPC_RADIO_BASE).filter(function(y){return y.curta;}):[];delete m.vivo;delete m.prog;
    delete m.corta;Object.assign(m,{em:t,id:'s'+t.toString(36)},calmo?{}:{corta:id},m.volta?{}:{t:t,fim:t});
    if(v.length){v=v[Math.floor(Math.random()*v.length)];Object.assign(m,{volta:R.ponto(m0,t),t:t,fim:t+Math.round(v.dur*1000),item:{url:v.url,nome:v.nome,tipo:'vinheta',dur:v.dur}});}
    return m;
  }

  /* ---- a equipe está liberada? Quem tem a senha entra sempre; os outros, só enquanto o Pastor deixar aberto ---- */
  function pode(){return N.minhaSenha()||N.aberta()>0;}
  function resta(){return N.minhaSenha()?1e9:Math.max(0,(N.aberta()-Date.now())/1000);}
  function perguntaEquipe(){if(N.minhaSenha()||Date.now()-pergTs<10000)return;pergTs=Date.now();N.equipe();}

  /* ---- o Pastor já está no ar pelo painel? ---- */
  function confere(){
    clearTimeout(giro);if($('tela-vivo').hidden)return;
    perguntaEquipe();
    if(!pode()){
      if(!x&&liberado){liberado=false;fechou=true;$('viv-bt').disabled=true;diz('Aguardando o Pastor liberar a equipe. Quando ele liberar, o botão acende sozinho.',true);}
      if(x&&!x.saindo){x.motivo='O Pastor fechou a liberação da equipe. A rádio voltou à programação.';despede(x);}
    }else if(fechou&&!x){fechou=false;liberado=true;$('viv-bt').disabled=outro;diz('Pronto para entrar.');}
    (x||document.hidden?Promise.resolve():V.estado().then(function(i){
      var era=outro;outro=!!i&&!i.fim&&R.hora()-i.t<9000;if(x)return;
      $('viv-bt').disabled=outro||!liberado;
      if(outro)diz('Já tem alguém no ar na rádio. Espere terminar para entrar.',true);else if(era)diz('Pronto para entrar.');
    },function(){})).then(function(){clearTimeout(giro);giro=setTimeout(confere,2500);});
  }
  /* chamada ao abrir a tela: confere a senha da equipe antes, para o toque em ENTRAR ser imediato */
  async function abre(){
    mostra('fora');$('viv-bt').disabled=true;liberado=false;fechou=false;outro=false;diz('Conferindo…');R.acertaHora();
    if(!g.isSecureContext||!navigator.mediaDevices||!g.AudioWorkletNode){diz('O navegador deste celular é antigo e não transmite. Atualize o navegador ou use outro celular.',true);return;}
    try{
      if((await le('radio_cfg/paga'))===true){diz('O site está na rádio paga. O ao vivo só toca na rádio gratuita.',true);return;}
      await g.OBPCNuvem.entra();
    }catch(e){diz(/senha/.test(e&&e.message||'')?'Aguardando o Pastor liberar a equipe. Peça a ele e tente de novo.':'Sem internet agora. Volte e tente de novo.',true);return;}
    liberado=true;$('viv-bt').disabled=false;diz('Pronto para entrar.');confere();
  }

  function acabou(y,motivo,mal){
    if(x!==y)return;x=null;clearTimeout(y.vt);mostra('fora');$('viv-bt').disabled=!liberado;diz(motivo||'Fora do ar. A rádio voltou à programação.',mal);confere();
  }
  function abreMic(y){if(x!==y||y.mic||y.saindo)return;y.mic=true;clearTimeout(y.vt);V.paraDeTocar();V.mudo(false);mostra('ar');diz('O som do culto está na rádio.');}
  /* despedida: o culto vai baixando, entra a vinheta de saída e só depois a transmissão termina.
     Antes de o culto entrar, ou no segundo toque, sai na hora */
  function despede(y){
    if(y.saindo||!y.mic||!V.aberto())return V.sairTodos();
    y.saindo=true;mostra('saindo');diz('O som do culto está baixando. Agora entra a vinheta de despedida e a rádio volta à programação.');
    V.mudo(true,true);
    function fim(){if(x!==y||y.fim)return;y.fim=true;clearTimeout(y.vt);
      /* espera o último pedaço chegar a quem ouve (no máximo 12 s, se a internet falhar) */
      var t=0;(function v(){if(x!==y)return;t+=500;if(t>=4500&&!y.atraso||t>=12000){y.calmo=!y.atraso;V.sairTodos();}else y.vt=setTimeout(v,500);})();}
    y.vt=setTimeout(function(){
      if(x!==y)return;y.vt=setTimeout(fim,18000);
      if(!V.toca(doDia(SAIDAS),function(s){if(s.fim)fim();}))fim();
    },2300);
  }
  function entra(){
    if(x||!liberado||outro)return;
    var y=x={lim:LIMITE,mic:false,id:'',seg:0};
    mostra('liga');diz('Ligando o microfone…');
    V.falar(function(s){
      if(s.fim){
        /* saiu daqui (ou o microfone caiu): avisa quem ouve. Se foi o painel, ele mesmo já avisou */
        if(s.id&&y.id){var m=saiu(mando,s.id,y.calmo);insiste(function(){return poe(m);},function(){return !x||x===y;});}
        acabou(y,y.motivo||s.motivo||(s.id?'':'O painel da rádio assumiu ou tirou o culto do ar.'),!!(s.motivo||!s.id));return;
      }
      if(x!==y)return;
      y.atraso=s.atraso||0;
      if(s.comecou){y.id=s.comecou;insiste(function(){return le('radio_mando').then(function(m){if(x===y)return poe(entrou(m,y.id));});},function(){return x===y;});return;}
      if(s.ar===undefined)return;
      nivel(y.mic&&!y.saindo?s.nivel:0);$('viv-t').textContent=cron(s.seg);
      var falta=y.lim-s.seg;$('viv-mais').hidden=falta>120||!!y.saindo;
      if(falta<=0&&!y.saindo){y.motivo='Chegou aos '+Math.round(y.lim/60)+' minutos e saiu sozinho. Se quiser, entre de novo.';despede(y);return;}
      if(!y.mic||y.saindo)return;
      if(s.atraso>3)diz('Internet fraca: o som está atrasando. Não feche esta tela.',true);
      else if((s.bruto||0)<.003&&s.seg>25)diz('Não estou ouvindo o culto. Confira o microfone do celular.',true);
      else if(resta()<=300)diz('A liberação do Pastor termina em '+cron(resta())+'. Peça a ele para dar mais tempo.',true);
      else if(falta<=120)diz('Sai do ar sozinho em '+cron(falta)+'.',true);
      else diz(y.escondeu?'A tela apagou ou saiu daqui: o som pode ter falhado. Deixe esta tela aberta.':'O som do culto está na rádio.',y.escondeu);
    }).then(function(){
      if(x!==y||!V.aberto())return;
      /* primeiro a vinheta, com o microfone fechado */
      V.mudo(true);mostra('vinheta');diz('Tocando a vinheta. O microfone abre sozinho no fim dela.');
      y.vt=setTimeout(function(){abreMic(y);},20000); /* a vinheta tem 12 s: se travar, o culto entra assim mesmo */
      if(!V.toca(doDia(VINHETAS),function(s){if(s.fim)abreMic(y);}))abreMic(y);
    }).catch(function(e){
      var n=e&&e.name;acabou(y,n==='NotAllowedError'?'O microfone está bloqueado. Toque no cadeado ao lado do endereço, permita o microfone e tente de novo.':n==='NotFoundError'?'Não achei microfone neste celular.':n==='NotReadableError'?'Outro aplicativo está usando o microfone. Feche-o e tente de novo.':'Não deu para entrar: '+(e&&e.message||'erro')+'.',true);
    });
  }
  $('viv-bt').onclick=function(){if(x)despede(x);else entra();};
  $('viv-mais').onclick=function(){if(x){x.lim+=LIMITE;this.hidden=true;}};
  document.addEventListener('visibilitychange',function(){if(!x)return;if(document.hidden)x.escondeu=true;else{var y=x;setTimeout(function(){y.escondeu=false;},15000);}});
  g.addEventListener('pagehide',function(){if(x&&x.id)try{fetch(FB+'radio_mando.json',{method:'PUT',body:JSON.stringify(saiu(mando,x.id)),keepalive:true});}catch(e){}});
  g.addEventListener('beforeunload',function(e){if(x){e.preventDefault();e.returnValue='';}});
  g.OBPCCultoVivo={abre:abre,noAr:function(){return !!x;}};
})(window);
