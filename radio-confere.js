/* CONFERÊNCIA DO MICROFONE E ACERTO DO FUNDO (mesa de estúdio). Pedido do Pastor, 29/12/2026, depois do primeiro devocional:
   a voz saiu baixa e o hino do fone entrou no microfone tão alto quanto ela.
   1) Antes de NO AR, GRAVAR ou Devocional: uns 6 segundos. Silêncio, depois o hino no fone (mede se vaza), depois "Paz do Senhor" (mede a voz).
      Vale por 4 horas para o mesmo microfone. Dá para pular. Nada vai ao ar aqui.
   2) Acertar o fundo depois: a voz e o fundo ficam em dois arquivos neste aparelho (banco obpc_locucoes, mx:1) e são misturados de novo. */
var _mc=null,MC_VALE=4*3600000,MC_FALSO=/mixagem|est[ée]reo mix|stereo mix|what u hear|wave out|loopback|virtual|cable output/i;
function mcOk(sim){if(sim){radLembra('mcok',(OBPCAoVivo.ajuste.mic||'')+'|'+Date.now());return true;}var u=radLembra('mcok').split('|');return u.length===2&&u[0]===(OBPCAoVivo.ajuste.mic||'')&&Date.now()-u[1]<MC_VALE&&Date.now()>=u[1];}
/* devolve true se vai conferir antes; quando acabar, chama ir() */
function mcFalta(ir){
  if(_mc)return true;
  if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()||_radTeste||mcOk()||!pgE('mc').showModal)return false;
  _mc={ir:ir};pgE('mc').showModal();mcTesta();return true;
}
function mcDiz(cor,t,d){pgE('mc-v').className='dv-v mc-v '+cor;pgE('mc-t').textContent=t;pgE('mc-d').textContent=d||'';}
function mcTela(fim){pgE('mc-bt').hidden=!fim;pgE('mc-lista').hidden=!fim;pgE('mc-pula').hidden=!!fim;}
async function mcTesta(){
  var c=_mc;if(!c||c.vai)return;c.vai=true;c.f='abre';c.t=0;c.de=0;clearTimeout(c.tm);radCalaTudo();
  mcTela(false);mcDiz('','ESPERE','O microfone está abrindo.');pgE('mc-n').textContent='';
  await radMics().catch(function(){});
  if(_mc!==c)return;
  var fNome=OBPCAoVivo.ajuste.fundo,filtro=OBPCAoVivo.ajuste.mudo;c.volta=function(){OBPCAoVivo.ajuste.mudo=filtro;radFundo('');if(fNome)radFundo(fNome);};
  if(fNome)radFundo('');OBPCAoVivo.ajuste.mudo=false;_radTeste=true;_dbEnvios++;
  function solta(){_radTeste=false;_dbEnvios--;c.vai=false;radMicMostra('');c.volta();}
  OBPCAoVivo.gravar(function(s){
    if(s.semFundo){c.semF=true;return;}
    if(s.fim){solta();if(_mc!==c)return;if(c.sai==='fecha'){mcFecha();return;}if(c.sai==='pula'){mcVai();return;}mcJulga(c);return;}
    if(c.f==='fim')return;
    if(s.mic){radMicMostra(s.mic);c.nome=radMicNome(s.mic);c.trocou=s.trocou;pgE('mc-n').textContent=c.nome;}
    if(c.sai){c.f='fim';OBPCAoVivo.pararGravacao();return;}
    mcAnda(c,s.med||[]);
  }).catch(function(e){solta();if(_mc!==c)return;if(c.sai){mcFecha();return;}mcTela(true);pgE('mc-assim').hidden=true;if(_radMicFalta)mcDiz('ruim','MICROFONE DESLIGADO','O "'+_radMicFalta+'" não está ligado no computador. Confira o cabo e clique em Testar de novo.');else mcDiz('ruim','NÃO ABRIU',radMicErro(e,'O microfone não abriu: '));mcListaPoe(c);});
}
function mcMeio(l){l=l.map(function(x){return x[0];}).sort(function(a,b){return a-b;});return l.length?l[l.length>>1]:0;}
/* med = [força, pico] a cada 0,1 s */
function mcAnda(c,med){
  if(c.f==='abre'){if(med.length<5)return;c.f='quieto';c.de=med.length;mcDiz('','SILÊNCIO','Só um instante, sem falar.');return;}
  var novo=med.slice(c.de),fone=OBPCAoVivo.ajuste.fone;
  if(c.f==='quieto'&&novo.length>=9){
    c.q=mcMeio(novo);c.f=fone?'fone':'fala';c.de=med.length+(fone?9:0);c.v=0;
    if(fone){OBPCAoVivo.fundo('hino').catch(function(){});mcDiz('','SILÊNCIO','Conferindo o som do seu fone.');}else mcPede(c,med);
    return;
  }
  if(c.f==='fone'&&novo.length>=16){c.v=mcMeio(novo);OBPCAoVivo.fundo('');mcPede(c,med);return;}
  if(c.f==='fala'){
    var lim=Math.max(c.q*2.5,.0006),fala=novo.filter(function(x){return x[0]>lim;}),pico=0;novo.forEach(function(x){pico=Math.max(pico,x[1]);});
    var ini=novo.findIndex(function(x){return x[0]>lim;});
    if(fala.length>=9&&novo.length-ini>=20||novo.length>=80){fala.sort(function(a,b){return b[0]-a[0];});c.p=pico;c.alto=novo.filter(function(x){return x[2]>3;}).length;c.n=fala.length;c.fv=mcMeio(fala.slice(0,Math.max(6,Math.ceil(fala.length*.5))));c.f='fim';mcDiz('','ESPERE','');OBPCAoVivo.pararGravacao();}
  }
}
function mcPede(c,med){c.f='fala';c.de=med.length+4;mcDiz('fala','FALE AGORA','Paz do Senhor, igreja!');}
function mcJulga(c){
  var vaza=Math.sqrt(Math.max(0,c.v*c.v-c.q*c.q)),bom=false,t,d,cor='ruim',troca='Escolha o microfone da rádio aqui embaixo.';
  if(MC_FALSO.test(c.nome||'')){t='MICROFONE ERRADO';d='Este aí grava o som do computador, não a sua voz. '+troca;}
  else if(c.n<4){t='NÃO OUVI A SUA VOZ';d='Pode ser o microfone errado ou desligado. '+troca;}
  else if(c.trocou){t='OUTRO MICROFONE ABRIU';d='O computador não achou o seu e abriu "'+c.nome+'". Confira o cabo do microfone da rádio.';}
  else if(c.fv<.005||c.fv<c.q*4){t='VOZ BAIXA';d='Chegue a um palmo do microfone. Se já está perto, este não é o microfone da rádio.';}
  else if(c.alto>Math.max(2,c.n*.25)){t='VOZ ALTA DEMAIS';d='O Windows está com o microfone alto. Lá embaixo, perto do relógio, clique com o botão direito no alto-falante, depois em Configurações de som. Em Entrada, abaixe o volume do microfone um pouco e teste de novo.';}
  else{bom=true;cor='bom';t='VOZ BOA';d='Pode falar assim.';}
  /* o hino do fone tem de chegar ao microfone pelo menos 26 dB abaixo da voz; se não chega, o fone abaixa sozinho */
  if(c.n>=4&&c.fv&&vaza>c.fv*.05){
    var v=OBPCAoVivo.ajuste.foneVol,n=Math.max(.03,v*.04*c.fv/vaza);c.baixou=true;
    if(n<v){OBPCAoVivo.foneVol(n);radFoneTela();}
    if(bom)d='O som do fone estava entrando no microfone. Já abaixei o fone.'+(n<=.031?' Se puder, use o fone bem encaixado no ouvido.':'');
  }
  mcDiz(cor,t,d);mcListaPoe(c);mcTela(true);pgE('mc-lista').hidden=bom;pgE('mc-assim').hidden=false;pgE('mc-assim').textContent=bom?'Começar agora':'Começar assim mesmo';
  if(bom){mcOk(true);if(!/iPhone|iPad/.test(navigator.userAgent))c.tm=setTimeout(function(){if(_mc===c)mcVai();},c.baixou?4500:2000);} /* no iPhone o som só abre com um toque */
}
/* um clique troca o microfone e confere de novo */
function mcListaPoe(c){
  var s=pgE('rad-mic'),e=pgE('mc-mics');e.textContent='';
  [].forEach.call(s.options,function(o){if(o.value==='falta'||!o.value&&s.options.length>1)return;var b=document.createElement('button');b.className='btn bs'+(o.value===s.value?' on':'');b.textContent=o.text+(o.value===s.value?' (em uso)':'');b.onclick=function(){s.value=o.value;radMicMuda();mcTesta();};e.append(b);});
}
function mcVai(){var c=_mc;if(!c)return;clearTimeout(c.tm);mcOk(true);_mc=null;pgE('mc').close();c.ir();}
function mcSai(q){var c=_mc;if(!c)return;clearTimeout(c.tm);c.sai=q;if(!c.vai){if(q==='fecha')mcFecha();else mcVai();}else mcDiz('','ESPERE','');}
function mcFecha(){var c=_mc;if(!c)return;clearTimeout(c.tm);_mc=null;pgE('mc').close();if(c.nao)c.nao();}
pgE('mc').addEventListener('cancel',function(e){e.preventDefault();mcSai('fecha');});
function radCalaTudo(){radOuvPara();if(_radGrvOuve){radGrvPara();rndRad();}gvCala();pgE('rad-teste-som').pause();}

/* ---- volumes: o mesmo controle no Devocional e no Fundo musical ---- */
var RAD_FONES=[['.06','Bem baixo'],['.22','Baixo'],['.5','Médio'],['1','Alto']];
function radFoneTela(){
  var v=OBPCAoVivo.ajuste.foneVol;radLembra('fonevol',v);
  document.querySelectorAll('select[data-fone]').forEach(function(s){
    var l=RAD_FONES.slice();if(!l.some(function(x){return Math.abs(x[0]-v)<.005;}))l.push([String(v),'Ajustado sozinho']);l.push(['0','Sem som no fone']);
    s.innerHTML=l.map(function(x){return '<option value="'+x[0]+'">'+x[1]+'</option>';}).join('');s.value=OBPCAoVivo.ajuste.fone?l.find(function(x){return Math.abs(x[0]-v)<.005;})[0]:'0';});
}
function radFoneVol(v){v=+v;OBPCAoVivo.fone(v>0);radLembra('fone',v>0?'1':'0');if(v>0)OBPCAoVivo.foneVol(v);radFoneTela();}
(function(){OBPCAoVivo.foneVol(+radLembra('fonevol')||.22);radFoneTela();})();

/* ---- acertar o fundo de uma gravação pronta ---- */
var _mx=null,_mxTem={},MX_MAX=12;
function mxCarrega(){return radLocBanco(function(b){return b.getAll();}).then(function(l){_mxTem={};(l||[]).forEach(function(x){if(x.mx)_mxTem[x.de]=x;});dvLista(radLista());radGrvTela(radLista());}).catch(function(){});}
/* guarda as duas partes neste aparelho; ficam as 12 mais novas */
function mxGuarda(de,sep,k,fd){
  if(!de||!sep||!sep.seco||!sep.seco.size)return;var x={ts:de+.5,mx:1,de:de,seco:sep.seco,fundo:sep.fundo,k:k===undefined?1:k,fd:fd||'orig'};_mxTem[de]=x;
  var velhas=Object.keys(_mxTem).map(Number).sort(function(a,b){return b-a;}).slice(MX_MAX);velhas.forEach(function(k){delete _mxTem[k];});
  radLocBanco(function(b){velhas.forEach(function(k){b.delete(k+.5);});b.put(x);}).then(mxCarrega).catch(function(){});
}
async function mxCorta(sep,a,b){ /* corta as duas partes nos mesmos pontos da gravação */
  if(!sep)return null;var i=sep.ini||0,A=Math.max(0,a-i),B=Math.max(0,b-i),n=new Array(1e7);
  async function c(x){return gvCorta({blob:x,picos:n,a:A,b:B});}
  return {ini:Math.max(0,i-a),seco:await c(sep.seco),fundo:await c(sep.fundo)};
}
/* 31/12/2026, pedido do Pastor: pôr fundo numa mensagem já gravada. fonte = {seco, fundo} (partes separadas, só no aparelho que gravou) ou {url} (a gravação original).
   op = {f: fundo escolhido ('' nenhum, 'orig' o que foi gravado), tem0: já tem fundo posto e a original guardada; fixo: não muda o tamanho} */
var MX_LONGA=1800;
function mxAbre(nome,fonte,k,ok,op){
  if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()){showToast('Saia do ar ou pare a gravação primeiro.');return;}
  radCalaTudo();op=op||{};var m=_mx={sep:!!fonte.seco,k:k===undefined?1:k,ok:ok,f:null,tem0:op.tem0,fixo:op.fixo},s=pgE('mx-f');
  pgE('mx-t').textContent=nome;mxDiz('Abrindo');mxAviso('');mxK(m.k);
  s.innerHTML=(m.sep?'<option value="orig">O fundo que foi gravado</option>':'<option value="">'+(m.tem0?'Sem fundo (voltar à original)':'Escolha o fundo')+'</option>')+[].map.call(document.querySelectorAll('.rdx-fun [data-f]'),function(b){return '<option value="'+b.dataset.f+'">'+b.textContent+'</option>';}).join('');
  s.value=op.f||(m.sep?'orig':'');if(s.selectedIndex<0)s.selectedIndex=0;s.disabled=true;pgE('mx-ouve').disabled=pgE('mx-ok').disabled=true;pgE('mx').showModal();
  var AC=window.AudioContext||window.webkitAudioContext;m.ctx=new AC({sampleRate:44100});
  var le=function(b){return b.arrayBuffer().then(function(a){return m.ctx.decodeAudioData(a);});};
  Promise.all(m.sep?[le(fonte.seco),le(fonte.fundo)]:[fetch(fonte.url).then(function(r){if(!r.ok)throw 0;return r;}).then(le)]).then(function(b){
    if(_mx!==m)return;
    if(!m.sep&&b[0].duration>MX_LONGA){mxDiz('Esta gravação passa de 30 minutos: é comprida demais para pôr fundo aqui.');return;}
    m.v0=mxMono(m.ctx,b[0]);m.f0=b[1]||null;s.disabled=false;
    if(!m.sep){m.med=mxMede(m.v0);if(m.med.musica)mxAviso('Parece que esta gravação já tem música. O fundo novo fica por cima dela.');}
    return mxFundo(s.value);
  }).catch(function(){if(_mx===m)mxDiz('Não deu para abrir esta gravação. Veja a internet.');});
}
function mxDiz(t){pgE('mx-st').textContent=t;}
function mxAviso(t){pgE('mx-av').textContent=t;pgE('mx-av').hidden=!t;}
function mxMono(ctx,b){
  if(b.numberOfChannels<2)return b;
  var o=ctx.createBuffer(1,b.length,b.sampleRate),x=o.getChannelData(0),e=b.getChannelData(0),d=b.getChannelData(1);for(var i=0;i<x.length;i++)x[i]=(e[i]+d[i])/2;return o;
}
/* altura da voz em pedaços de 50 ms. musica: nem nas pausas fica silêncio */
function mxMede(b){
  var x=b.getChannelData(0),P=Math.round(b.sampleRate*.05),n=Math.max(1,Math.floor(x.length/P)),r=new Float32Array(n),i,j,s;
  for(i=0;i<n;i++){s=0;for(j=0;j<P;j++){var v=x[i*P+j]||0;s+=v*v;}r[i]=Math.sqrt(s/P);}
  var o=Array.from(r).filter(function(v){return v>1e-5;}).sort(function(a,b){return a-b;}),q=function(p){return o.length?o[Math.floor((o.length-1)*p)]:0;},forte=q(.9),fala=o.filter(function(v){return v>forte*.18;}),e=0;
  fala.forEach(function(v){e+=v*v;});
  return {P:P,r:r,corte:forte*.12,voz:Math.sqrt(e/Math.max(1,fala.length)),musica:o.length>40&&o.length>n*.9&&q(.08)>forte*.045};
}
/* troca o fundo: começa um pouco antes da voz, fica baixinho enquanto ele fala, sobe nas pausas e some devagar no fim */
async function mxFundo(f){
  var m=_mx;if(!m||!m.v0)return;mxPara();m.f=f;pgE('mx-ouve').disabled=pgE('mx-ok').disabled=true;
  pgE('mx-ks').hidden=!f;
  if(!f){m.b=[m.v0];pgE('mx-ouve').disabled=false;pgE('mx-ok').disabled=!m.tem0;mxDiz(m.tem0?'Assim volta a gravação original.':'Escolha um fundo na lista e clique em Ouvir.');return;}
  if(f==='orig'){m.b=[m.v0,m.f0];mxPronto();return;}
  mxDiz('Preparando o fundo');
  try{
    var r=await fetch('radio-musicas/fundo-'+f+'.mp3');if(!r.ok)throw 0;var a=await m.ctx.decodeAudioData(await r.arrayBuffer());if(_mx!==m||m.f!==f)return;
    m.b=mxPoe(m,a,OBPCAoVivo.fundos[f]);mxPronto();
  }catch(e){if(_mx===m&&m.f===f)mxDiz('O fundo não abriu. Veja a internet e escolha de novo.');}
}
function mxPronto(){mxDiz('Clique em Ouvir. Pode trocar o fundo e o volume.');pgE('mx-ouve').disabled=pgE('mx-ok').disabled=false;}
function mxPoe(m,a,volta){
  var T=m.ctx.sampleRate,med=m.med||(m.med=mxMede(m.v0)),A=m.fixo?0:Math.round(T*1.5),Z=m.fixo?0:Math.round(T*5), /* na mesa o tamanho não muda: o corte e o desenho continuam valendo */
    v=m.v0.getChannelData(0),n=A+v.length+Z,bv=m.ctx.createBuffer(1,n,T),bf=m.ctx.createBuffer(1,n,T),x=bf.getChannelData(0),
    s=a.getChannelData(0),i0=Math.round(.15*T),L=Math.round(volta*T),e=0,i;
  bv.getChannelData(0).set(v,A);
  for(i=0;i<L;i+=7)e+=s[i0+i]*s[i0+i];
  var base=med.voz?Math.min(1.2,med.voz*.2/(Math.sqrt(e/(L/7))||1)):.35,g=base*1.8,calado=9,passo=1/T; /* .2: uns 14 dB abaixo da voz, como no ao vivo */
  for(i=0;i<n;i++){
    if(i%med.P===0){var q=Math.floor((i-A)/med.P)+3,fala=q>=0&&q<med.r.length&&med.r[q]>med.corte;calado=fala?0:calado+med.P/T;} /* olha 0,15 s à frente: o fundo já desceu quando a voz entra */
    var alvo=calado<.9?base:base*1.8;g+=(alvo-g)*passo*(alvo<g?7:1.6);
    x[i]=(s[i0+i%L]||0)*g*Math.min(1,i/(T*.6))*Math.min(1,(n-i)/(T*4));
  }
  return [bv,bf];
}
function mxK(k){var m=_mx;m.k=k;document.querySelectorAll('#mx-ks button').forEach(function(b){var s=+b.dataset.k===k;b.classList.toggle('on',s);b.setAttribute('aria-pressed',s);});if(m.g)m.g.gain.setTargetAtTime(k,m.ctx.currentTime,.05);}
function mxPara(){var m=_mx;if(m&&m.s){m.s.forEach(function(s){s.onended=null;try{s.stop();}catch(e){}});m.s=m.g=null;}pgE('mx-ouve').textContent='Ouvir';}
/* começa onde a voz já está falando: assim ele ouve logo a diferença. Mudar o fundo vale na hora */
function mxOuve(){
  var m=_mx;if(m.s){mxPara();return;}m.ctx.resume();var lim=m.ctx.createDynamicsCompressor();lim.threshold.value=-2;lim.ratio.value=20;lim.connect(m.ctx.destination);
  m.g=m.ctx.createGain();m.g.gain.value=m.k;m.g.connect(lim);
  m.s=m.b.map(function(b,i){var s=m.ctx.createBufferSource();s.buffer=b;s.connect(i?m.g:lim);s.start(m.ctx.currentTime+.05,0);return s;});m.s[0].onended=mxPara;pgE('mx-ouve').textContent='Parar';
}
/* soma voz e fundo, segura os picos (o mesmo limitador do estúdio) e faz o MP3 */
async function mxMistura(m,prog){
  var a=m.b[0].getChannelData(0),b=m.b[1]?m.b[1].getChannelData(0):[],n=Math.max(a.length,b.length),T=m.b[0].sampleRate,x=new Float32Array(n),i,L=Math.round(T*.004),g=1,volta=1-Math.exp(-1/(T*.08)),s=1;
  for(i=0;i<n;i++)x[i]=(a[i]||0)+(b[i]||0)*m.k;
  var y=new Float32Array(n);for(i=0;i<n+L;i++){var v=i<n?Math.abs(x[i]):0,q=v>.84?.84/v:1;g=q<g?q:g+(1-g)*volta;s=s+(g-s)*(g<s?5/L:1);if(i>=L)y[i-L]=Math.max(-.89,Math.min(.89,x[i-L]*s));}
  var w=new Worker('radio-mp3-worker.js?v=3');
  try{return await new Promise(function(ok,erro){
    var P=T*8,p=0;function manda(){if(p>=n){w.postMessage({fim:1});return;}w.postMessage({e:y.slice(p,p+=P)});prog(Math.min(100,Math.round(p/n*100)));}
    w.onmessage=function(e){if(e.data.erro)erro(new Error(e.data.erro));else if(e.data.pronto)ok(e.data.pronto);else manda();};w.onerror=function(){erro(new Error('o conversor não abriu'));};
    w.postMessage({inicio:1,canais:1,taxa:T,kbps:96});manda();
  });}finally{w.terminate();}
}
async function mxOk(){
  var m=_mx,b=pgE('mx-ok');if(!m||b.disabled)return;mxPara();b.disabled=pgE('mx-f').disabled=true;_dbEnvios++;
  try{var x=m.f?await mxMistura(m,function(p){mxDiz('Preparando '+p+'%');}):null;await m.ok(x,m.k,mxDiz,m.f);_dbEnvios--;mxFecha();}
  catch(e){_dbEnvios--;b.disabled=pgE('mx-f').disabled=false;pgE('mx-st').textContent='Não guardou: '+(e&&e.message||'veja a internet')+'. Tente de novo.';}
}
function mxFecha(){var m=_mx;if(!m)return;mxPara();_mx=null;try{m.ctx.close();}catch(e){}pgE('mx').close();}
pgE('mx').addEventListener('cancel',function(e){e.preventDefault();if(!_dbEnvios||!pgE('mx-ok').disabled)mxFecha();});
/* gravação que já está na pasta: troca o som, mantém título, tipo e se está na programação */
function mxLista(ts){
  var o=radAcha(ts),p=_mxTem[ts];if(!o)return;var x=o.x;
  mxAbre(x.nome,p||{url:x.url0||x.url},p?p.k:x.fk,async function(blob,k,diz,f){
    var j=blob&&await radEnvia(blob,x.nome+'.mp3',function(n){diz('Guardando '+n+'%');}),y=radAcha(ts);if(!y)throw new Error('ela não está mais na pasta');
    var e=y.x,velha=e.url;
    if(!e.url0){e.url0=e.url;e.dur0=e.dur;e.mb0=e.mb;} /* a original fica guardada: dá para voltar atrás */
    if(!blob){e.url=e.url0;e.dur=e.dur0;e.mb=e.mb0;['url0','dur0','mb0','fd','fk'].forEach(function(c){delete e[c];});}
    else{e.url=j.secure_url;e.mb=Math.round((j.bytes||blob.size)/10485.76)/100;var d=await radDuracao(blob);if(d)e.dur=Math.round(d*100)/100;e.fd=f;e.fk=k;}
    if(!await DB.s('radio_lista',y.l))throw new Error('a internet não respondeu');
    if(p){p.k=k;p.fd=f;radLocBanco(function(b){b.put(p);}).catch(function(){});}
    if(velha!==e.url&&OBPCNuvem.minha(velha)&&!y.l.some(function(z){return z.url===velha||z.url0===velha;}))Promise.resolve(OBPCNuvem.apaga([velha])).catch(function(){});
    rndRad();dvLista(radLista());showToast(blob?'Pronto. Ouça como ficou.':'Voltou a gravação original.');
  },{f:p?p.fd||'orig':x.url0?x.fd:'',tem0:!!x.url0});
}
/* gravação que ainda está na mesa, antes de guardar */
async function mxMesa(){
  var g=_gv;if(!g||!g.sep)return;gvCala();
  mxAbre(g.nome,{seco:g.sep.seco,fundo:g.sep.fundo},g.k,async function(blob,k,diz,f){if(_gv!==g)return;g.blob=blob;g.k=k;g.fd=f;gvSalvaAqui();gvTela();showToast('Pronto. Ouça como ficou.');},{f:g.fd||'orig',fixo:true});
}
function mxBotao(x){return '<button class="btn bs" onclick="mxLista('+x.ts+')">'+(_mxTem[x.ts]?'Acertar o fundo':x.url0?'Trocar o fundo':'Pôr fundo musical')+'</button>';}
mxCarrega();
