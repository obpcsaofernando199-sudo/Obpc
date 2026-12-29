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
function mxGuarda(de,sep,k){
  if(!de||!sep||!sep.seco||!sep.seco.size)return;var x={ts:de+.5,mx:1,de:de,seco:sep.seco,fundo:sep.fundo,k:k===undefined?1:k};_mxTem[de]=x;
  var velhas=Object.keys(_mxTem).map(Number).sort(function(a,b){return b-a;}).slice(MX_MAX);velhas.forEach(function(k){delete _mxTem[k];});
  radLocBanco(function(b){velhas.forEach(function(k){b.delete(k+.5);});b.put(x);}).then(mxCarrega).catch(function(){});
}
async function mxCorta(sep,a,b){ /* corta as duas partes nos mesmos pontos da gravação */
  if(!sep)return null;var i=sep.ini||0,A=Math.max(0,a-i),B=Math.max(0,b-i),n=new Array(1e7);
  async function c(x){return gvCorta({blob:x,picos:n,a:A,b:B});}
  return {ini:Math.max(0,i-a),seco:await c(sep.seco),fundo:await c(sep.fundo)};
}
function mxAbre(nome,sep,k,ok){
  if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()){showToast('Saia do ar ou pare a gravação primeiro.');return;}
  radCalaTudo();var m=_mx={sep:sep,k:k===undefined?1:k,ok:ok};pgE('mx-t').textContent=nome;pgE('mx-st').textContent='Abrindo';mxK(m.k);pgE('mx').showModal();
  var AC=window.AudioContext||window.webkitAudioContext;m.ctx=new AC({sampleRate:44100});
  Promise.all([sep.seco,sep.fundo].map(function(b){return b.arrayBuffer().then(function(a){return m.ctx.decodeAudioData(a);});})).then(function(b){if(_mx!==m)return;m.b=b;pgE('mx-st').textContent='Clique em Ouvir e escolha como fica melhor.';pgE('mx-ouve').disabled=pgE('mx-ok').disabled=false;},function(){if(_mx===m)pgE('mx-st').textContent='Não deu para abrir esta gravação.';});
  pgE('mx-ouve').disabled=pgE('mx-ok').disabled=true;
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
  var a=m.b[0].getChannelData(0),b=m.b[1].getChannelData(0),n=Math.max(a.length,b.length),T=m.b[0].sampleRate,x=new Float32Array(n),i,L=Math.round(T*.004),g=1,volta=1-Math.exp(-1/(T*.08)),s=1;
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
  var m=_mx,b=pgE('mx-ok');if(!m||b.disabled)return;mxPara();b.disabled=true;_dbEnvios++;
  try{var x=await mxMistura(m,function(p){pgE('mx-st').textContent='Preparando '+p+'%';});await m.ok(x,m.k,function(t){pgE('mx-st').textContent=t;});_dbEnvios--;mxFecha();}
  catch(e){_dbEnvios--;b.disabled=false;pgE('mx-st').textContent='Não guardou: '+(e&&e.message||'veja a internet')+'. Tente de novo.';}
}
function mxFecha(){var m=_mx;if(!m)return;mxPara();_mx=null;try{m.ctx.close();}catch(e){}pgE('mx').close();}
pgE('mx').addEventListener('cancel',function(e){e.preventDefault();if(!_dbEnvios||!pgE('mx-ok').disabled)mxFecha();});
/* gravação que já está na pasta: troca o som, mantém título, tipo e se está na programação */
function mxLista(ts){
  var o=radAcha(ts),p=_mxTem[ts];if(!o||!p)return;
  mxAbre(o.x.nome,p,p.k,async function(blob,k,diz){
    var j=await radEnvia(blob,o.x.nome+'.mp3',function(n){diz('Guardando '+n+'%');}),y=radAcha(ts);if(!y)throw new Error('ela não está mais na pasta');
    var velha=y.x.url;y.x.url=j.secure_url;y.x.mb=Math.round((j.bytes||blob.size)/10485.76)/100;var d=await radDuracao(blob);if(d)y.x.dur=Math.round(d*100)/100;
    if(!await DB.s('radio_lista',y.l))throw new Error('a internet não respondeu');
    p.k=k;radLocBanco(function(b){b.put(p);}).catch(function(){});
    if(OBPCNuvem.minha(velha)&&!y.l.some(function(x){return x.url===velha;}))Promise.resolve(OBPCNuvem.apaga([velha])).catch(function(){});
    rndRad();dvLista(radLista());showToast('Pronto. Ouça como ficou.');
  });
}
/* gravação que ainda está na mesa, antes de guardar */
async function mxMesa(){
  var g=_gv;if(!g||!g.sep)return;gvCala();
  mxAbre(g.nome,{seco:g.sep.seco,fundo:g.sep.fundo},g.k,async function(blob,k){if(_gv!==g)return;g.blob=blob;g.k=k;gvSalvaAqui();gvTela();showToast('Pronto. Ouça como ficou.');});
}
function mxBotao(ts){return _mxTem[ts]?'<button class="btn bs" onclick="mxLista('+ts+')">Acertar o fundo</button>':'';}
mxCarrega();
