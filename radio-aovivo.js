/* AO VIVO NA RÁDIO GRATUITA — sem servidor de transmissão.
   Quem fala: o aparelho transforma a voz em MP3 e grava um pedacinho a cada 2 s no Firebase.
   Quem ouve: busca os pedacinhos em ordem e emenda (uns 5 s de atraso). O painel avisa na hora que começou (radio_mando).
   Fica FORA de /obpc de propósito: a página inicial escuta /obpc inteiro e baixaria a voz sem precisar.
   /obpc_aovivo = {info:{id,n,t,fim}, dono:<id>, a:{<id>:{i:{n,t,fim}, <n>:base64}}}  ·  só o dono transmite: outro painel entrou ou mandou sair, este para  ·  só os últimos pedaços ficam guardados.
   Banco gratuito: 10 GB por mês e 100 ligações ao mesmo tempo, somando o site. */
(function(g){
  'use strict';
  var URLB='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc_aovivo';
  var SEG=2,GUARDA=30,KBPS=80;
  var ajuste={mic:'',filtro:'radialista',fundo:'',fone:true,foneVol:.22,ruido:null,vol:'medio',mudo:false}; /* escolhidos no painel */
  function ler(c){return fetch(URLB+'/'+c+'.json?t='+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.json();});}
  /* a transmissão que vale agora: {id,n,t,fim} ou null. Quem manda é o dono; painel com versão antiga não conhece o dono e fica sem efeito */
  function deId(id){return ler('a/'+id+'/i').then(function(i){return i&&{id:id,n:i.n||0,t:i.t,fim:i.fim};});}
  function estado(){return ler('dono').then(function(d){return !d?ler('info'):d==='fora'?null:deId(d).then(function(i){return i||ler('info').then(function(x){return x&&x.id===d?x:null;});});});}
  function b64(u){var s='';for(var i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);}
  function bytes(t){var s=atob(t),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}

  /* ---------- microfone ---------- */
  /* sem o filtro de ligação do navegador (eco e volume automático), que deixa a voz com som de telefone */
  /* culto: também sem o corte de ruído, que engole o louvor e a igreja cantando */
  /* painel da rádio: trava no microfone da rádio (ajuste.trava). Se ele não estiver ligado, avisa; nunca abre outro no lugar. Pedido do Pastor, 29/12/2026 */
  var RADIO=/r[áa]dio/i;
  function nomeMic(t){return (t||'').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i,'');}
  async function abreMic(){
    if(!ajuste.trava)return pegaMic();
    function solta(s){s.getTracks().forEach(function(t){t.stop();});}
    function certo(s){var n=nomeMic(s.getAudioTracks()[0].label);return ajuste.trava===true?RADIO.test(n):n===ajuste.trava;}
    var s=null;try{s=await pegaMic(true);}catch(e){if(!e||e.name!=='OverconstrainedError'&&e.name!=='NotFoundError')throw e;}
    if(s&&certo(s))return s;
    var l=(await navigator.mediaDevices.enumerateDevices()).filter(function(d){return d.kind==='audioinput'&&d.deviceId!=='default'&&d.deviceId!=='communications';}),r=l.find(function(d){return ajuste.trava===true?RADIO.test(d.label):nomeMic(d.label)===ajuste.trava;});
    if(!r&&ajuste.trava===true&&s)return s; /* este aparelho nunca teve o microfone da rádio */
    if(s)solta(s);
    if(!r)throw new Error('o "'+(ajuste.trava===true?'microfone da rádio':ajuste.trava)+'" não está ligado no computador. Confira o cabo');
    var era=ajuste.mic;ajuste.mic=r.deviceId;try{return await pegaMic(true);}catch(e){ajuste.mic=era;throw e;}
  }
  function pegaMic(so){
    var q={echoCancellation:false,noiseSuppression:ajuste.filtro!=='culto',autoGainControl:false,channelCount:{ideal:1}};
    if(!ajuste.mic)return navigator.mediaDevices.getUserMedia({audio:q});
    return navigator.mediaDevices.getUserMedia({audio:Object.assign({deviceId:{exact:ajuste.mic}},q)}).catch(function(e){
      if(!so&&e&&(e.name==='OverconstrainedError'||e.name==='NotFoundError'))return navigator.mediaDevices.getUserMedia({audio:q}); /* foi desplugado: usa o padrão, e o painel avisa (m.trocou) */
      throw e;
    });
  }
  /* ---------- fundo musical ----------
     Só entra no que vai ao ar (ou no teste). No fone de quem fala sai só o fundo, sem atraso; a voz não volta. */
  var FUNDOS={mensagem:121.90476,patrocinio:68.57143,oracao:142.22222,devocional:75.78948,leitura:96,hino:154.83871,graca:94.73684,santo:133.33333,adoracao:96,piano:99.31034,violao:91.42857,esperanca:101.05263,alegria:76.8,reflexao:87.27273},_fundo={}; /* segundos de uma volta; o arquivo tem 0,15 s de sobra em cada ponta */
  function abreFundo(ctx,nome){
    return _fundo[nome]||(_fundo[nome]=fetch('radio-musicas/fundo-'+nome+'.mp3').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();}).then(function(b){return ctx.decodeAudioData(b);}).catch(function(){_fundo[nome]=null;throw new Error('o fundo musical não abriu');}));
  }
  /* troca o fundo do microfone que está aberto; sem microfone aberto, só guarda a escolha */
  function poeFundo(m,devagar){
    if(m.fNome===ajuste.fundo)return Promise.resolve();
    var nome=m.fNome=ajuste.fundo,v=m.fAtual,t=m.ctx.currentTime;m.fAtual=null;
    if(v){v.g.gain.cancelScheduledValues(t);v.g.gain.setTargetAtTime(0,t,devagar?1.1:.3);v.s.stop(t+(devagar?7:2));}
    if(!nome)return Promise.resolve();
    return abreFundo(m.ctx,nome).then(function(b){
      if(!m.vivo||m.fNome!==nome||m.fAtual)return;
      var s=m.ctx.createBufferSource(),g2=m.ctx.createGain(),t=m.ctx.currentTime;
      s.buffer=b;s.loop=true;s.loopStart=.15;s.loopEnd=.15+FUNDOS[nome];g2.gain.value=0;g2.gain.setTargetAtTime(1,t,.35);
      s.connect(g2);g2.connect(m.no,0,1);s.start(0,.15);m.fAtual={s:s,g:g2};
    },function(e){m.fNome='';throw e;});
  }
  function aberto(){return F&&F.m||G&&G.m||null;}
  function fundo(nome,devagar){ajuste.fundo=nome;var m=aberto();return m?poeFundo(m,devagar):Promise.resolve();}
  var VOL={baixo:.18,medio:.35,alto:.55}; /* durante a fala: uns 19, 13 e 9 dB abaixo da voz */
  function volume(v){ajuste.vol=VOL[v]?v:'medio';var m=aberto();if(m)m.no.port.postMessage({vol:VOL[ajuste.vol]});}
  /* fone: volume próprio, baixo de fábrica. Alto demais, o som vaza do fone para dentro do microfone e cobre a voz (aconteceu em 29/12/2026) */
  function foneGanho(){return ajuste.fone?ajuste.foneVol:0;}
  function foneMuda(){var m=aberto();if(m&&m.pausa!=='sim'&&m.pausa!=='vai')m.fone.gain.value=foneGanho();}
  function fone(sim){ajuste.fone=sim;foneMuda();}
  function foneVol(v){ajuste.foneVol=Math.max(0,Math.min(1,v));foneMuda();}
  /* devocional: o fundo sobe pouco nas pausas, e a voz e o fundo também ficam guardados em separado */
  function separa(sim){var m=aberto();if(m){if(sim)abreSep(m);m.no.port.postMessage({sep:!!(sim||m.sepre),subida:sim?1.5:3.57});}}
  function abreSep(m){
    if(m.sep){if(m.sep.vai)return;m.sep.w.forEach(function(w){w.terminate();});}
    var p=m.sep={vai:true,ini:-1,seco:[],fundo:[],w:[]};
    ['seco','fundo'].forEach(function(q,i){var w=p.w[i]=new Worker('radio-mp3-worker.js?v=3');w.postMessage({inicio:1,canais:1,taxa:m.ctx.sampleRate,kbps:i?64:96,vivo:1});w.onmessage=function(e){if(e.data.mp3)p[q].push(e.data.mp3);};});
  }
  function partes(m){var p=m.sep;return p&&p.ini>=0?{ini:p.ini,seco:new Blob(p.seco,{type:'audio/mpeg'}),fundo:new Blob(p.fundo,{type:'audio/mpeg'})}:null;}

  /* ---------- louvor, vinheta ou hora certa no meio do programa ----------
     Entra na própria transmissão: quem ouve não troca de som. cb({pos,dur}) enquanto toca; cb({fim,erro}) quando acaba.
     No painel só sai no fone (a mesma caixa do fundo). comFundo: o fundo musical continua, baixinho, por baixo (mensagens do devocional). */
  var T=null;
  function toca(url,cb,comFundo){
    var m=aberto();if(!m)return false;
    paraDeTocar();
    var a=new Audio(),x=T={a:a,cb:cb};a.crossOrigin='anonymous';a.src=url;
    m.ctx.createMediaElementSource(a).connect(x.g=m.ctx.createGain());x.g.connect(m.no,0,2);m.no.port.postMessage(comFundo?{baixo:true}:{toca:true});
    function fim(erro){if(T!==x)return;paraDeTocar();cb({fim:true,erro:erro});}
    a.onended=function(){fim();};a.onerror=function(){fim('não abriu');};
    x.bat=setInterval(function(){cb({pos:a.currentTime,dur:a.duration||0});},300);
    a.play().catch(function(e){if(e&&e.name!=='AbortError')fim('não abriu');});
    return true;
  }
  /* para com uma descida curta, sem avisar o cb */
  function paraDeTocar(devagar){
    var x=T;if(!x)return;T=null;clearInterval(x.bat);var m=aberto();
    if(!m){x.a.pause();return;}
    m.no.port.postMessage({toca:false,baixo:false});x.g.gain.setTargetAtTime(0,m.ctx.currentTime,devagar?.6:.12);setTimeout(function(){x.a.pause();x.a.removeAttribute('src');try{x.g.disconnect();}catch(e){}},devagar?2500:700);
  }
  /* efeito curto (sino, palmas): soa junto, sem fechar o microfone */
  var _efeito={};
  function efeito(nome){
    var m=aberto();if(!m)return Promise.reject(new Error('o microfone está fechado'));
    return (_efeito[nome]||(_efeito[nome]=fetch('radio-musicas/efeito-'+nome+'.mp3').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();}).then(function(b){return m.ctx.decodeAudioData(b);}))).then(function(b){
      if(!m.vivo)return;
      var ja=m.efS,t=m.ctx.currentTime;if(ja&&ja.ef===nome&&b.duration>8&&t<ja.ate){m.efS=null;ja.v.gain.setTargetAtTime(0,t,.3);try{ja.stop(t+1.5);}catch(e){}return;} /* os compridos param, sumindo, no segundo clique */
      if(ja)try{ja.stop();}catch(e){}
      var s=m.efS=m.ctx.createBufferSource(),v=m.ctx.createGain();s.ef=nome;s.v=v;s.ate=t+b.duration;s.buffer=b;v.gain.value=1.6;s.connect(v);v.connect(m.no,0,2);s.start();
    },function(){_efeito[nome]=null;throw new Error('o efeito não abriu');});
  }
  /* fecha e abre o microfone sem sair do ar. devagar: o som vai sumindo, em uns 3 s (culto ao vivo) */
  function mudo(sim,devagar){var m=aberto();if(m){m.mudo=!!sim;m.no.port.postMessage({mudo:!!sim,mvel:devagar?1.4:25});}}

  /* limpador de ruído (radio-estudio.js): 0 desligado, .7 pouco, .95 normal. No culto fica sempre desligado: ele comeria o louvor. Se o arquivo não abrir, segue sem ele */
  var _limpa=null;
  function limpa_(){return ajuste.filtro==='culto'?Promise.resolve(null):_limpa||(_limpa=fetch('radio-ruido.wasm?v=1').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();}).catch(function(){_limpa=null;return null;}));}
  function ruido(v){ajuste.ruido=v;var m=aberto();if(m)m.no.port.postMessage({ruido:v});}
  /* liga o microfone e devolve a voz em MP3: cb.mp3(bytes, amostras), cb.caiu() */
  async function microfone(ctx,kbps,cb,sepre){ /* sepre: guarda também a voz e o fundo em separado, do começo ao fim */
    var m={ctx:ctx,fNome:'',nivel:0,vivo:true,taxa:ctx.sampleRate};
    m.para=function(){m.vivo=false;try{m.mic.getTracks().forEach(function(t){t.onended=null;t.stop();});}catch(e){}try{m.w.terminate();}catch(e){}if(m.sep)m.sep.w.forEach(function(w){w.terminate();});fechaSom(ctx);};
    try{
      var lp=ajuste.ruido===null?null:limpa_(); /* só o painel da rádio liga (ruido 0, .7 ou .95) */
      m.mic=await abreMic();
      await ctx.audioWorklet.addModule('radio-estudio.js?v=9'); /* voz de radialista */
      m.w=new Worker('radio-mp3-worker.js?v=3');
      m.w.postMessage({inicio:1,canais:1,taxa:ctx.sampleRate,kbps:kbps,vivo:1});
      m.w.onmessage=function(e){if(e.data.mp3)cb.mp3(e.data.mp3);};
      var lb=lp?await lp:null;
      var no=new AudioWorkletNode(ctx,'voz',{numberOfInputs:3,processorOptions:{filtro:ajuste.filtro,vol:VOL[ajuste.vol],mudo:ajuste.mudo,sep:sepre,limpa:lb,ruido:ajuste.ruido}});if(sepre){m.sepre=true;abreSep(m);}m.mudo=ajuste.mudo;
      no.port.onmessage=function(e){var i;if(e.data.semLimpa){console.warn('rádio: sem limpador',e.data.semLimpa);return;}if(!m.vivo||m.pausa==='sim')return;var x=e.data.som,p=0,k=x.length,S=m.sep&&e.data.seco,L=S?[x,S,e.data.fundo]:[x];
        if(m.pausa==='vai'){L.forEach(function(x){for(i=0;i<k;i++)x[i]*=1-i/k;});m.pausa='sim';}else if(m.pausa==='volta'){L.forEach(function(x){for(i=0;i<k;i++)x[i]*=i/k;});m.pausa='';}
        if(S){if(m.sep.ini<0)m.sep.ini=m.picos?m.picos.length:0;m.sep.w[0].postMessage({e:S});m.sep.w[1].postMessage({e:e.data.fundo});}else if(m.sep&&m.sep.ini>=0)m.sep.vai=false;
        if(m.med)m.med.push([e.data.forca,e.data.bruto,e.data.teto]);
        for(i=0;i<k;i+=8)p=Math.max(p,Math.abs(x[i]));m.nivel=p;if(m.picos)m.picos.push(p);m.agora=Math.max(e.data.bruto,(m.agora||0)*.9);m.bruto=Math.max(m.bruto||0,e.data.bruto);m.ganho=e.data.ganho;m.cheio=((m.cheio||0)<<1|(e.data.teto>3?1:0))&1023;m.amostras=(m.amostras||0)+x.length;m.w.postMessage({e:x});};
      ctx.createMediaStreamSource(m.mic).connect(no);
      var fx=m.mic.getAudioTracks()[0],fi=fx.getSettings?fx.getSettings().deviceId:'';m.nome=fx.label;m.trocou=!!(ajuste.mic&&fi&&fi!==ajuste.mic);m.no=no;m.fone=ctx.createGain();m.fone.gain.value=foneGanho();no.connect(m.fone);m.fone.connect(ctx.destination);
      poeFundo(m).catch(function(e){if(cb.fundo)cb.fundo(e);});
      m.mic.getAudioTracks()[0].onended=cb.caiu;
      return m;
    }catch(e){m.para();throw e;}
  }
  /* o som já chegou estourado do computador em 2 ou mais dos últimos 10 pedaços (1 s): um P mais forte sozinho não conta */
  function alto(m){var c=m.cheio||0,n=0;while(c){n+=c&1;c>>=1;}return n>1;}
  function fechaSom(c){if(c.state!=='closed')c.close().catch(function(){});}
  function contexto(){
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!navigator.mediaDevices||!AC||!window.AudioWorkletNode)throw new Error('este aparelho não consegue gravar');
    var ctx=new AC();if([44100,48000].indexOf(ctx.sampleRate)<0){ctx.close();ctx=new AC({sampleRate:44100});}
    ctx.resume();return ctx; /* logo no toque, senão o iPhone não libera */
  }
  /* tela acesa enquanto usa o microfone; devolve como desfazer */
  function acesa(ctx){
    var trava=null,fim=false;
    function pede(){try{navigator.wakeLock.request('screen').then(function(l){if(fim)l.release();else trava=l;},function(){});}catch(e){}}
    function vis(){if(!document.hidden){pede();ctx.resume();}}
    pede();document.addEventListener('visibilitychange',vis);
    return function(){fim=true;document.removeEventListener('visibilitychange',vis);try{trava.release();}catch(e){}};
  }

  /* ---------- gravar sem entrar no ar ---------- */
  var G=null;
  async function gravar(avisa,mesa){ /* mesa: gravação da mesa de estúdio (louvor, vinheta e efeito entram nela); sem mesa, só o teste do microfone */
    if(G||F)return;
    var ctx=contexto(),g0=G={partes:[],mesa:!!mesa};
    try{
      g0.m=await microfone(ctx,96,{mp3:function(b){g0.partes.push(b);},caiu:function(){pararGravacao();},fundo:function(e){avisa({semFundo:e.message});}},g0.mesa);
      g0.m.picos=[];if(!mesa)g0.m.med=[];g0.solta=acesa(ctx);g0.avisa=avisa;
      g0.bat=setInterval(function(){avisa({seg:Math.floor((g0.m.amostras||0)/g0.m.taxa),nivel:g0.m.nivel,mic:g0.m.nome,bruto:g0.m.bruto,ganho:g0.m.ganho,agora:g0.m.agora,trocou:g0.m.trocou,alto:alto(g0.m),med:g0.m.med,pausada:!!g0.m.pausa&&g0.m.pausa!=='volta'});},300);
    }catch(e){fechaSom(ctx);G=null;throw e;}
  }
  function pararGravacao(){
    var g0=G;if(!g0||!g0.m)return;if(g0.mesa)calaTudo();G=null;clearInterval(g0.bat);g0.solta();
    setTimeout(function(){var sp=partes(g0.m);g0.m.para();g0.avisa({fim:true,sep:sp,blob:new Blob(g0.partes,{type:'audio/mpeg'}),picos:g0.m.picos,taxa:g0.m.taxa});},400); /* o último pedacinho ainda está virando MP3 */
    if(g0.m.pausa!=='sim')g0.m.pausa='vai';
  }
  function calaTudo(){var x=T;if(x){T=null;clearInterval(x.bat);x.a.pause();}}
  /* pausa a gravação: o que tocar ou for falado na pausa não entra */
  function pausar(sim){
    var m=G&&G.mesa&&G.m;if(!m)return;
    m.pausa=sim?'vai':'volta';m.fone.gain.value=sim?0:foneGanho();
    if(T){if(sim)T.a.pause();else T.a.play().catch(function(){});}
  }

  /* o que já foi gravado até agora, no ar ou na mesa: {blob, picos, taxa} */
  function gravado(){var x=F||G;return x&&x.m?{blob:new Blob(F?x.tudo:x.partes,{type:'audio/mpeg'}),picos:x.m.picos.slice(),taxa:x.m.taxa,sep:partes(x.m)}:null;}

  /* ---------- quem fala ----------
     F = a transmissão deste painel, do clique até sair. Sair desliga na hora, mesmo com o microfone ainda abrindo
     (há microfone USB que leva vários segundos): depois de cada espera confere se F ainda é ela. */
  var F=null,fio=Promise.resolve();
  function grava(o){return fetch(URLB+'.json',{method:'PATCH',body:JSON.stringify(o)}).then(function(r){if(!r.ok)throw 0;});}
  /* um aviso ao banco por vez, na ordem dos cliques; se a internet falhar, insiste enquanto ainda valer */
  function insiste(o,vale){
    return fio=fio.then(async function(){for(var i=0;i<40&&vale();i++){try{return await grava(o);}catch(e){await new Promise(function(ok){setTimeout(ok,1500);});}}});
  }
  async function falar(avisa){
    if(F||G)return;
    var ctx=contexto(),f=F={id:'v'+Date.now(),n:0,fila:[],bytes:[],tudo:[],desde:0,avisa:avisa,vivo:true,ini:Date.now(),ctl:new AbortController()};
    f.solta=acesa(ctx);
    insiste({dono:f.id},function(){return f.vivo;}).then(function(){if(f.vivo){limpa(f.id);vigia(f);}});
    try{
      var m=await microfone(ctx,KBPS,{mp3:function(b){if(!f.vivo)return;f.bytes.push(b);f.tudo.push(b);corta(f);},caiu:function(){parar('O microfone foi desligado.');},fundo:function(e){if(f.vivo)avisa({semFundo:e.message});}});
      if(!f.vivo)return m.para(); /* mandaram sair enquanto o microfone abria */
      f.m=m;m.picos=[];f.ini=Date.now();
      f.bat=setInterval(function(){avisa({ar:f.n>0,seg:Math.round((Date.now()-f.ini)/1000),nivel:m.nivel,agora:m.agora,mic:m.nome,trocou:m.trocou,alto:alto(m),mudo:!!m.mudo,bruto:m.bruto,atraso:f.fila.length});},300);
    }catch(e){fechaSom(ctx);if(!f.vivo)return;fecha(f);insiste({dono:'fora'},function(){return !F;});throw e;}
  }
  /* vale o último painel em que clicaram: se o dono mudou, este se desliga */
  function vigia(f){
    if(!f.vivo)return;
    ler('dono').then(function(d){if(f.vivo&&d&&d!==f.id){f.trocou=true;parar();}},function(){}).then(function(){setTimeout(function(){vigia(f);},1500);});
  }
  /* sobras de transmissões que caíram sem apagar */
  function limpa(id){fetch(URLB+'/a.json?shallow=true').then(function(r){return r.json();}).then(function(l){for(var k in l||{})if(k!==id)fetch(URLB+'/a/'+k+'.json',{method:'DELETE'}).catch(function(){});}).catch(function(){});}
  function corta(f){
    var ja=(f.m&&f.m.amostras)||0;if(!f.m||ja-f.desde<SEG*f.m.taxa)return;
    f.desde=ja;var t=0;f.bytes.forEach(function(b){t+=b.length;});
    var u=new Uint8Array(t),p=0;f.bytes.forEach(function(b){u.set(b,p);p+=b.length;});f.bytes=[];
    f.fila.push(b64(u));envia(f);
  }
  async function envia(f){
    if(f.enviando)return;f.enviando=true;
    while(f.vivo&&f.fila.length){
      var n=f.n+1,o={info:{id:f.id,n:n,t:{'.sv':'timestamp'}}};
      o['a/'+f.id+'/'+n]=f.fila[0];o['a/'+f.id+'/i']={n:n,t:{'.sv':'timestamp'}};if(n>GUARDA)o['a/'+f.id+'/'+(n-GUARDA)]=null;
      try{
        f.ctl=new AbortController();var t=setTimeout(function(){f.ctl.abort();},15000);
        var r=await fetch(URLB+'.json',{method:'PATCH',body:JSON.stringify(o),signal:f.ctl.signal});clearTimeout(t);
        if(!f.vivo)break;
        if(r.status===401||r.status===403){parar('O banco não deixou transmitir.');break;}
        if(!r.ok)throw 0;
        f.n=n;f.fila.shift();if(n===1)f.avisa({comecou:f.id});
      }catch(e){if(f.vivo)await new Promise(function(ok){setTimeout(ok,1500);});}
    }
    f.enviando=false;
  }
  function fecha(f){f.vivo=false;if(F===f)calaTudo();clearInterval(f.bat);f.solta();if(f.m)f.m.para();f.ctl.abort();if(F===f)F=null;}
  function acabou(f){var o={dono:'fora','info/fim':true};o['a/'+f.id]=null;return o;}
  /* fechou a aba: avisa quem ouve na mesma hora (a página já está saindo, por isso keepalive) */
  g.addEventListener('pagehide',function(){var f=F;if(!f)return;fecha(f);try{fetch(URLB+'.json',{method:'PATCH',body:JSON.stringify(acabou(f)),keepalive:true});}catch(e){}});
  function parar(motivo){
    var f=F;if(!f)return;
    fecha(f);
    f.avisa({fim:true,id:f.trocou?'':f.id,motivo:motivo||'',blob:f.tudo.length?new Blob(f.tudo,{type:'audio/mpeg'}):null});
    if(!f.trocou)insiste(acabou(f),function(){return !F;});
  }
  /* o FORA DO AR vale para qualquer painel */
  function sairTodos(){if(F)parar();else insiste({dono:'fora'},function(){return !F;});}

  /* ---------- quem ouve ---------- */
  /* cb.entra() quando começa o ao vivo; cb.sai() quando acaba */
  function Ouvinte(a,cb){
    var o={ligado:false,vivo:false},morto='',ouvido={}, /* até que pedaço já foi buscado: nada toca duas vezes */
      visto=null,t=null,S=null;
    function volta(ms){clearTimeout(t);if(o.ligado)t=setTimeout(olha,ms);}
    function olha(){
      (o.vivo?deId(S.id).then(function(i){return i||estado();}):estado()).then(function(i){
        if(!o.ligado)return;
        if(o.vivo){segue(i);return volta(1000);}
        if(i&&i.id===morto)i=null; /* já mandaram sair deste */
        if(i&&!i.fim&&visto&&visto.id===i.id&&i.n>visto.n){entra(i);visto=null;return volta(500);}
        var novo=i&&!i.fim&&(!visto||visto.id!==i.id);
        visto=i&&!i.fim?{id:i.id,n:i.n}:null;
        volta(novo?4000:20000); /* apareceu algo novo: confere logo se está mesmo andando */
      }).catch(function(){if(o.vivo&&Date.now()-S.mexeu>12000)sai();volta(o.vivo?2500:20000);});
    }
    function entra(i){
      o.vivo=true;S={id:i.id,prox:Math.max(1,i.n-2,ouvido[i.id]||0),ult:i.n,fila:[],mexeu:Date.now()};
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
      if(i&&i.id===s.id){if(i.n>s.ult){s.ult=i.n;s.mexeu=Date.now();}if(i.fim)s.fim=true;}else if(!i||Date.now()-s.mexeu>5000)s.fim=true; /* outro painel no meio: só larga este se ele parou mesmo */
      if(!s.fim&&Date.now()-s.mexeu>12000)s.fim=true; /* quem falava caiu */
      if(s.prox<s.ult-GUARDA+4)s.prox=s.ult-2; /* ficou para trás: pula para o agora */
      busca(s);if(s.fim)acaba(s);
    }
    async function busca(s){
      if(s.busca)return;s.busca=true;
      while(S===s&&s.prox<=s.ult){
        try{var x=await ler('a/'+s.id+'/'+s.prox);if(S!==s)return;s.prox++;ouvido[s.id]=s.prox;if(x){s.fila.push(bytes(x));poe();}}catch(e){break;}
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
    /* o painel mandou sair: corta já, sem tocar o que ficou guardado */
    o.corta=function(id){morto=id;if(!o.vivo||!S)return;var s=S;function fora(){if(S!==s)return;a.pause();sai();volta(5000);}if(s.id===id)fora();else ler('dono').then(function(d){if(d&&d!==s.id)fora();},function(){});};
    /* o painel avisou que começou: entra sem esperar */
    o.ja=function(id){if(!o.ligado||o.vivo&&S.id===id)return;clearTimeout(t);estado().then(function(i){if(!o.ligado)return;if(o.vivo&&i&&i.id===id){a.pause();sai();} /* outro painel assumiu */
      if(!o.vivo&&i&&!i.fim&&i.id===id&&OBPCRadio.hora()-i.t<12000)entra(i);volta(500);},function(){volta(500);});};
    o.liga=function(){if(o.ligado)return;o.ligado=true;visto=null;olha();};
    o.desliga=function(){o.ligado=false;clearTimeout(t);solta();};
    return o;
  }
  g.OBPCAoVivo={fundos:FUNDOS,gravado:gravado,toca:toca,paraDeTocar:paraDeTocar,mudo:mudo,efeito:efeito,pausar:pausar,aberto:function(){return !!(F?F.m:G&&G.mesa&&G.m);},gravandoMesa:function(){return !!(G&&G.mesa);},ajuste:ajuste,fundo:fundo,ruido:ruido,fone:fone,foneVol:foneVol,separa:separa,volume:volume,falar:falar,parar:parar,sairTodos:sairTodos,estado:estado,falando:function(){return !!F;},qual:function(){return F?F.id:'';},gravar:gravar,pararGravacao:pararGravacao,gravando:function(){return !!G;},Ouvinte:Ouvinte};
})(window);
