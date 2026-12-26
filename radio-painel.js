/* Aba "Rádio da igreja" do painel: envia, grava, organiza e apaga o que toca na rádio própria.
   Usa do painel.html: DB, showToast, mappApagaCloud, _dbEnvios. Regras da programação: radio-propria.js. */
var RAD_TIPOS={musica:'Louvor',pregacao:'Palavra ou sermão',vinheta:'Vinheta',anuncio:'Anúncio',gravacao:'Gravação'};
var RAD_MAX=100; /* MB por arquivo: limite do plano gratuito da nuvem */
function radLista(){return OBPCRadio.lista(DB.g('radio_lista'));}
function radProntas(){return OBPCRadio.lista(OBPC_RADIO_BASE);} /* vinhetas que já vêm com a rádio: dá para ouvir e desligar, não para apagar */
function radCfg(){return DB.g('radio_cfg')||{};}
function radMando(){return DB.g('radio_mando');}
OBPCRadio.acertaHora();
function radEsc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';';});}
function radTempo(s){s=Math.round(s||0);var h=Math.floor(s/3600),m=Math.floor(s/60)%60;return h?h+' h '+m+' min':m+':'+('0'+s%60).slice(-2);}
function radInfo(t){document.getElementById('rad-info').textContent=t;}

/* ---- deixar o arquivo leve: gasta menos da nuvem gratuita e da internet de quem ouve ---- */
function radDuracao(f){return new Promise(function(ok){var a=document.createElement('audio'),u=URL.createObjectURL(f),t;function fim(d){clearTimeout(t);URL.revokeObjectURL(u);a.removeAttribute('src');ok(isFinite(d)&&d>0?d:0);}t=setTimeout(function(){fim(0);},15000);a.preload='metadata';a.onloadedmetadata=function(){fim(a.duration);};a.onerror=function(){fim(0);};a.src=u;});}
/* volume médio de um áudio já aberto (uma amostra a cada 16); seg = só o começo */
function radVolume(b,seg){var c=b.getChannelData(0),s=0,n=0,m=seg?Math.min(c.length,seg*b.sampleRate):c.length;for(var i=0;i<m;i+=16){s+=c[i]*c[i];n++;}return n?Math.sqrt(s/n):0;}
async function radLeve(f,tipo,dur,prog){
  var fala=tipo==='pregacao'||tipo==='gravacao',lim=fala?45*60:20*60; /* arquivo muito comprido não cabe na memória do aparelho */
  if(!dur||dur>lim||!window.Worker||!window.WebAssembly)return null;
  var AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!AC)return null;
  var taxa=fala?24000:44100,buf=await new AC(1,1,taxa).decodeAudioData(await f.arrayBuffer());
  var est=!fala&&buf.numberOfChannels>1,L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):null;
  var w=new Worker('radio-mp3-worker.js?v=3');
  try{
    var blob=await new Promise(function(ok,erro){
      var P=taxa*8,i=0;
      function manda(){
        if(i>=L.length){w.postMessage({fim:1});return;}
        var e=L.slice(i,i+P),d=null;
        if(est)d=R.slice(i,i+P);else if(R)for(var k=0;k<e.length;k++)e[k]=(e[k]+R[i+k])/2;
        i+=P;w.postMessage({e:e,d:d},d?[e.buffer,d.buffer]:[e.buffer]);prog(Math.min(100,Math.round(i/L.length*100)));
      }
      w.onmessage=function(m){if(m.data.erro)erro(new Error(m.data.erro));else if(m.data.pronto)ok(m.data.pronto);else manda();};
      w.onerror=function(e){erro(e);};
      w.postMessage({inicio:1,canais:est?2:1,taxa:taxa,kbps:fala?48:96});manda();manda(); /* dois pedaços adiantados: o conversor nunca fica parado */
    });
    /* confere o som do primeiro minuto: se a versão leve saiu muda ou muito mais baixa, vai o arquivo original */
    var seg=Math.min(60,buf.duration),volta=await new AC(1,1,8000).decodeAudioData(await blob.slice(0,Math.ceil(seg*(fala?6000:12000))).arrayBuffer());
    if(radVolume(volta)<radVolume(buf,seg)*.4)throw new Error('a versão leve saiu sem som');
    return {blob:blob,dur:buf.duration};
  }finally{w.terminate();}
}
/* pasta obpc_midia: é a que o apagador da nuvem pode limpar.
   Se a internet travar (75 s sem andar) ou cair, tenta de novo sozinho, até 4 vezes. */
function radEnviaUma(blob,nome,prog){return new Promise(function(ok,erro){
  var x=new XMLHttpRequest(),fd=new FormData(),t=null;
  function sai(e,denovo){clearTimeout(t);e=new Error(e);e.denovo=denovo;erro(e);}
  function vigia(s){clearTimeout(t);t=setTimeout(function(){x.abort();sai('a internet parou',true);},s*1000);}
  fd.append('file',blob,nome);fd.append('upload_preset','obpc_media');fd.append('folder','obpc_midia/radio');
  x.open('POST','https://api.cloudinary.com/v1_1/dm0egn0ks/video/upload');
  x.upload.onprogress=function(e){vigia(75);if(e.lengthComputable)prog(Math.round(e.loaded/e.total*100));};
  x.upload.onload=function(){vigia(180);}; /* já subiu tudo: agora a nuvem está guardando */
  x.onload=function(){var j={};try{j=JSON.parse(x.responseText);}catch(e){}if(j.secure_url){clearTimeout(t);ok(j);}else sai((j.error&&j.error.message)||'erro '+x.status,x.status>=500||x.status===420||x.status===429||x.status===408);};
  x.onerror=function(){sai('sem internet',true);};
  vigia(75);x.send(fd);
});}
async function radEnvia(blob,nome,prog){
  for(var n=1;;n++){
    try{return await radEnviaUma(blob,nome,prog);}
    catch(e){if(!e.denovo||n>3)throw e;prog(0);await new Promise(function(ok){setTimeout(ok,n*3000);});}
  }
}
var RAD_AUDIO=/\.(mp3|m4a|aac|wav|ogg|opus|flac|wma|mp4|webm|3gp)$/i;
/* a pasta onde o arquivo está vira a playlist (igual na rádio paga) */
function radLimpa(t){return t.replace(/_+/g,' ').replace(/\s+/g,' ').trim();}
function radPasta(f){if(f._pasta!==undefined)return f._pasta;var p=(f.webkitRelativePath||'').split('/');return p.length>1?radLimpa(p[p.length-2]):'';}
function radNomeDe(f){return radLimpa(f.name.replace(/\.[^.]+$/,''));}
function radChave(lst,nome){return (lst||'')+'/'+nome;}
function radTem(){var t={};radLista().forEach(function(x){if(!OBPCRadio.muda(x))t[radChave(x.lista,x.nome0||x.nome)]=1;});return t;}
/* já é leve? Então sobe direto, sem converter */
function radPrecisaLeve(f,tipo,dur){
  if(/^video\//.test(f.type)||!/\.(mp3|m4a|aac)$/i.test(f.name))return true;
  var fala=tipo==='pregacao'||tipo==='gravacao';
  return dur>0&&f.size*8/dur/1000>(fala?72:140);
}
/* formato que nem todo celular toca (ogg, wma, vídeo...): a nuvem entrega em MP3 */
function radUrl(u){return /\.(mp3|m4a|aac)$/i.test(u)?u:u.replace(/\.[a-z0-9]+$/i,'')+'.mp3';}
/* no máximo n trabalhos ao mesmo tempo; os outros esperam a vez */
function radFila(n){var uso=0,esp=[];return async function(fn){
  if(uso>=n)await new Promise(function(ok){esp.push(ok);});else uso++;
  try{return await fn();}finally{if(esp.length)esp.shift()();else uso--;}
};}

/* ---- escolher ou arrastar ---- */
function radEscolheu(inp){var fs=[].slice.call(inp.files||[]);inp.value='';if(_radPara){fs.forEach(function(f){f._pasta=_radPara;});_radPara='';}if(fs.length)radRevisa(fs);}
/* pastas soltas na página: lê tudo o que tem dentro, também as pastas dentro de pastas */
async function radSoltou(dt){
  var es=[].map.call(dt.items||[],function(i){return i.kind==='file'&&i.webkitGetAsEntry?i.webkitGetAsEntry():null;}).filter(Boolean),soltos=[].slice.call(dt.files||[]),out=[];
  if(!es.length)return soltos;
  function arquivo(e,pasta){return new Promise(function(ok){e.file(function(f){f._pasta=pasta;out.push(f);ok();},ok);});}
  async function anda(e,pasta){
    if(e.isFile)return arquivo(e,pasta);
    var r=e.createReader(),nome=radLimpa(e.name);
    for(;;){var l=await new Promise(function(ok){r.readEntries(ok,function(){ok([]);});});if(!l.length)break;for(var i=0;i<l.length;i++)await anda(l[i],nome);} /* o navegador entrega de 100 em 100 */
  }
  for(var i=0;i<es.length;i++)await anda(es[i],'');
  return out;
}
(function(){
  var cx=document.getElementById('aba-rad');if(!cx)return;
  function temArquivo(e){return e.dataTransfer&&[].indexOf.call(e.dataTransfer.types||[],'Files')>=0;}
  function aqui(){return cx.classList.contains('on');}
  var alvo=document.getElementById('rad-solte'),t=null;
  /* vale soltar em qualquer lugar da tela da rádio */
  document.addEventListener('dragover',function(e){if(!aqui()||!temArquivo(e))return;e.preventDefault();alvo.classList.add('em');clearTimeout(t);t=setTimeout(function(){alvo.classList.remove('em');},250);});
  document.addEventListener('drop',function(e){if(!aqui()||!temArquivo(e))return;e.preventDefault();alvo.classList.remove('em');radInfo('Lendo as pastas…');radSoltou(e.dataTransfer).then(function(fs){radInfo('');radRevisa(fs);});});
})();

/* ---- conferir antes de enviar: uma linha por pasta ---- */
var _radRev=null;
function radAdivinha(nome,fs){
  if(/vinheta|chamada/i.test(nome)||fs.length&&fs.every(function(f){return /^(vinheta|chamada)/i.test(f.name);}))return 'vinheta';
  if(/an[uú]ncio|propaganda|comercia[li]|patroc/i.test(nome))return 'anuncio';
  return /serm[aãoõ]|prega|palavra|mensage|miss[aãoõ]|conselho|estudo|devocional/i.test(nome)?'pregacao':'musica';
}
function radRevisa(fs){
  var g={},ordem=[],tem=radTem();
  fs.forEach(function(f){
    if(/^(\.|desktop\.ini|thumbs\.db)/i.test(f.name)||/\.(jpe?g|png|gif|bmp|webp|txt|ini|db|m3u8?|pls|nfo|url|lnk|cue|pdf|docx?)$/i.test(f.name))return;
    var p=radPasta(f),x=g[p];if(!x){x=g[p]={nome:p,fs:[],vazios:0,tem:0,estranhos:0,mb:0};ordem.push(x);}
    if(!/^audio\//.test(f.type)&&!RAD_AUDIO.test(f.name)&&!/\.(zip|rar|7z)$/i.test(f.name)){x.estranhos++;return;}
    if(f.size<200){x.vazios++;return;}
    x.fs.push(f);if(tem[radChave(p,radNomeDe(f))])x.tem++;else x.mb+=f.size/1048576;
  });
  ordem=ordem.filter(function(x){return x.fs.length||x.vazios;});
  if(!ordem.length){radInfo('Não achei músicas aí. Vale MP3, M4A, WAV e outros arquivos de som.');return;}
  ordem.sort(function(a,b){return a.nome.localeCompare(b.nome,'pt-BR',{numeric:true});});
  ordem.forEach(function(x){x.fs.sort(function(a,b){return a.name.localeCompare(b.name,'pt-BR',{numeric:true});});x.tipo=radAdivinha(x.nome,x.fs);});
  _radRev=(_radRev||[]).concat(ordem);rndRadRev();
  document.getElementById('rad-rev').scrollIntoView({block:'nearest',behavior:'smooth'});
}
function radMb(m){return m>=1000?(m/1024).toFixed(1).replace('.',',')+' GB':Math.max(1,Math.round(m))+' MB';}
function rndRadRev(){
  var c=document.getElementById('rad-rev');if(!_radRev){c.innerHTML='';return;}
  var n=0,mb=0;_radRev.forEach(function(x){if(x.fora)return;n+=x.fs.length-x.tem;mb+=x.mb;});
  c.innerHTML='<div class="rdx-rev"><b class="rdx-rt">Confira e toque em Enviar</b>'+_radRev.map(function(x,i){
    var novas=x.fs.length-x.tem,d=[novas+(novas===1?' nova':' novas')];if(x.mb)d.push(radMb(x.mb));if(x.tem)d.push(x.tem+' já na rádio');if(x.vazios)d.push(x.vazios+(x.vazios>1?' vazios, ficam de fora':' vazio, fica de fora'));if(x.estranhos)d.push(x.estranhos+' que não é som');
    return '<div class="rdx-rl'+(x.fora?' fora':'')+'"><input type="checkbox" aria-label="Enviar '+radEsc(x.nome||'arquivos soltos')+'" '+(x.fora?'':'checked ')+'onchange="_radRev['+i+'].fora=!this.checked;rndRadRev()"><span class="rdx-rn"><input value="'+radEsc(x.nome)+'" placeholder="Sem playlist (músicas avulsas)" aria-label="Nome da playlist" onchange="radRevNome('+i+',this.value)"><small>'+d.join(' · ')+'</small></span><select aria-label="O que é" onchange="_radRev['+i+'].tipo=this.value">'+radTipos(x.tipo)+'</select></div>';
  }).join('')+'<div class="rad-bts"><button class="btn bs" onclick="radManda()" '+(n?'':'disabled')+'>Enviar '+n+(n===1?' arquivo':' arquivos')+(mb?' ('+radMb(mb)+')':'')+'</button><button class="btn bd" onclick="_radRev=null;rndRadRev()">Cancelar</button></div></div>';
}
function radTipos(v){return Object.keys(RAD_TIPOS).map(function(t){return '<option value="'+t+'"'+(t===v?' selected':'')+'>'+RAD_TIPOS[t]+'</option>';}).join('');}
function radRevNome(i,n){
  var x=_radRev[i],tem=radTem();x.nome=n=radLimpa(n);x.tem=0;x.mb=0;
  x.fs.forEach(function(f){f._pasta=n;if(tem[radChave(n,radNomeDe(f))])x.tem++;else x.mb+=f.size/1048576;});rndRadRev();
}
function radManda(){
  var novos=[];_radRev.forEach(function(x){if(!x.fora)x.fs.forEach(function(f){novos.push({f:f,lista:x.nome,nome:radNomeDe(f),tipo:x.tipo});});});
  _radRev=null;rndRadRev();radSobe(novos);
}

/* ---- enviar: vários ao mesmo tempo, e dá para acrescentar mais enquanto envia ---- */
var _rs=null,RAD_CEL=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
var _radPrep=radFila(RAD_CEL?1:Math.max(1,Math.min(4,(navigator.hardwareConcurrency||4)-1))),_radRede=radFila(RAD_CEL?2:4);
function radSobe(novos){
  var tem=radTem();
  if(!_rs){
    _rs={it:[],novas:[],vez:{},salva:Promise.resolve(),ini:Date.now(),corre:0,ult:0,feitoMb:0,trava:null};
    _dbEnvios++;document.getElementById('rad-denovo').style.display='none';document.getElementById('rad-barra').style.display='block';
    radAcende();document.addEventListener('visibilitychange',radAcende); /* tela acesa: se o celular apaga a tela, o envio para */
    _rs.relogio=setInterval(radMostra,400);_rs.guarda=setInterval(radGuardaNovas,40000);
  }
  _rs.it.forEach(function(x){if(x.est!=='erro')tem[radChave(x.lista,x.nome)]=1;});
  novos.forEach(function(x){var k=radChave(x.lista,x.nome);x.p=0;x.erro='';x.est=tem[k]?'tem':'espera';tem[k]=1;x.i=_rs.it.length;_rs.it.push(x);}); /* se parou no meio, é só mandar tudo de novo: o que já subiu é pulado */
  var n=Math.min((RAD_CEL?3:8)-_rs.corre,Math.max(_rs.corre?0:1,_rs.it.filter(function(x){return x.est==='espera';}).length));
  while(n-->0){_rs.corre++;radCorre();}
}
function radAcende(){if(!_rs||document.hidden)return;var r=_rs;try{navigator.wakeLock.request('screen').then(function(l){if(_rs===r)r.trava=l;else l.release();},function(){});}catch(e){}}
async function radCorre(){
  for(;;){
    var x=_rs.it.find(function(y){return y.est==='espera';});if(!x)break;
    x.est='abre';
    try{await radUma(x);x.est='ok';_rs.feitoMb+=x.f.size/1048576;}
    catch(e){x.est='erro';x.erro=e&&e.name==='NotReadableError'?'o aparelho não deixou ler o arquivo':e&&e.message||'erro';}
    if(_rs.novas.length>=25)radGuardaNovas();
  }
  if(!--_rs.corre)radAcaba();
}
async function radUma(x){
  var f=x.f,leve=null;
  if(/\.(zip|rar|7z)$/i.test(f.name))throw new Error('é um arquivo compactado: abra, extraia e envie as músicas');
  var dur=await radDuracao(f);
  if(radPrecisaLeve(f,x.tipo,dur))await _radPrep(async function(){
    x.est='prep';
    try{leve=await radLeve(f,x.tipo,dur,function(p){x.p=p*.4;});}catch(e){console.warn('rádio: não deu para deixar leve',f.name,e);}
  });
  var corpo=f;if(leve&&(leve.blob.size<f.size||/^video\//.test(f.type))){corpo=leve.blob;dur=leve.dur;}
  if(corpo.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB');
  var base=x.p=leve?40:0;x.est=x.est==='prep'?'fila':x.est;
  var j=await _radRede(function(){x.est='envia';return radEnvia(corpo,corpo===f?f.name:x.nome+'.mp3',function(p){x.p=base+p*(100-base)/100;});});
  dur=+j.duration||dur;if(!dur)throw new Error('não consegui ler a duração');
  var item={ok:1,url:radUrl(j.secure_url),nome:x.nome,tipo:x.tipo,dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||corpo.size)/10485.76)/100,ts:_rs.ult=Math.max(Date.now(),_rs.ult+1)};
  if(x.lista)item.lista=x.lista;
  _rs.vez[item.url]=x.i;_rs.novas.push(item);x.p=100;
}
/* salva de tempos em tempos, e não a cada música: com centenas de arquivos a lista fica grande */
function radGuardaNovas(){
  var r=_rs;if(!r)return Promise.resolve(true);
  return r.salva=r.salva.then(async function(){
    var nv=r.novas;if(!nv.length)return true;r.novas=[];
    var nomes={};nv.forEach(function(x){nomes[x.nome]=1;});
    var l=radLista().filter(function(x){return !(OBPCRadio.muda(x)&&nomes[x.nome0||x.nome]);}); /* a que estava sem som sai */
    nv.forEach(function(x){var i=r.vez[x.url],pos=l.length;for(var k=0;k<l.length;k++)if(r.vez[l[k].url]>i){pos=k;break;}l.splice(pos,0,x);});
    for(var n=0;n<3;n++){if(await DB.s('radio_lista',l)){rndRad();return true;}await new Promise(function(ok){setTimeout(ok,4000);});l=radLista();}
    r.novas=nv.filter(function(x){return !radLista().some(function(y){return y.url===x.url;});}).concat(r.novas);return false;
  });
}
function radMostra(){
  var r=_rs;if(!r)return;
  var n={},s=0,falta=0,at=[];r.it.forEach(function(x){n[x.est]=(n[x.est]||0)+1;var fim=x.est==='ok'||x.est==='tem'||x.est==='erro';s+=fim?100:x.p;if(!fim){falta+=x.f.size/1048576*(1-x.p/100);if(x.est!=='espera')at.push(x);}});
  var fim=(n.ok||0)+(n.tem||0)+(n.erro||0),andou=r.feitoMb,seg=(Date.now()-r.ini)/1000;at.forEach(function(x){andou+=x.f.size/1048576*x.p/100;});
  document.getElementById('rad-barra').firstChild.style.width=s/r.it.length+'%';
  var resta=seg>15&&andou>5?falta/(andou/seg):0;
  radInfo(fim+' de '+r.it.length+' prontos'+(n.erro?', '+n.erro+' não entraram':'')+(resta?'. Falta cerca de '+(resta<90?'1 minuto':resta<5400?Math.round(resta/60)+' minutos':(resta/3600).toFixed(1).replace('.',',')+' horas'):'')+'. Não feche esta página.');
  document.getElementById('rad-ativos').innerHTML=at.map(function(x){return '<div class="rdx-at"><span>'+radEsc(x.nome)+'</span><small>'+({abre:'Abrindo',prep:'Preparando',fila:'Na fila',envia:x.p>=100?'Guardando':'Enviando'}[x.est]||'')+'</small><i style="width:'+Math.round(x.p)+'%"></i></div>';}).join('');
}
async function radAcaba(){
  var r=_rs,salvou=await radGuardaNovas();
  if(r.corre||r!==_rs)return; /* entraram mais arquivos enquanto salvava */
  clearInterval(r.relogio);clearInterval(r.guarda);_rs=null;_dbEnvios--;
  document.removeEventListener('visibilitychange',radAcende);try{r.trava.release();}catch(e){}
  var c=function(e){return r.it.filter(function(x){return x.est===e;});},ok=c('ok').length,tem=c('tem').length,er=c('erro');
  _radFalhas=er.map(function(x){return {f:x.f,lista:x.lista,nome:x.nome,tipo:x.tipo};});
  document.getElementById('rad-denovo').style.display=er.length?'':'none';document.getElementById('rad-barra').style.display='none';document.getElementById('rad-ativos').innerHTML='';
  radInfo((ok?ok+(ok>1?' arquivos entraram':' arquivo entrou')+' na rádio. ':'')+(tem?tem+(tem>1?' já estavam':' já estava')+' na rádio. ':'')+(er.length?'Não entrou: '+er.slice(0,8).map(function(x){return x.nome+' ('+x.erro+')';}).join('; ')+(er.length>8?' e mais '+(er.length-8):'')+'. ':'')+(salvou?'':'A internet caiu antes de salvar a lista: envie de novo os últimos.'));
  rndRad();
}
var _radFalhas=[]; /* o que não entrou, para o botão "Tentar de novo" */
function radDeNovo(){var f=_radFalhas;_radFalhas=[];if(f.length)radSobe(f);}

/* ---- a lista ---- */
function radAcha(ts){var l=radLista();for(var i=0;i<l.length;i++)if(l[i].ts===ts)return {l:l,i:i,x:l[i]};return null;}
async function radGrava(l){rndRadCom(l);var r=await DB.s('radio_lista',l);rndRad();return r;}
function radTipo(ts,t){var o=radAcha(ts);if(!o)return;o.x.tipo=t;radGrava(o.l);}
function radNome(ts,n){var o=radAcha(ts);n=n.trim();if(!o||!n||n===o.x.nome)return;if(!o.x.nome0)o.x.nome0=o.x.nome;o.x.nome=n;radGrava(o.l);}
function radMove(ts,d){
  var o=radAcha(ts);if(!o)return;var j=o.i+d;while(o.l[j]&&(o.l[j].lista||'')!==(o.x.lista||''))j+=d; /* troca com a vizinha da mesma playlist */
  if(!o.l[j])return;o.l[o.i]=o.l[j];o.l[j]=o.x;radGrava(o.l);
}
async function radTira(l,fora){
  if(!await radGrava(l))return;
  var f=await mappApagaCloud(fora.map(function(x){return x.url;}).filter(function(u,i,a){return a.indexOf(u)===i&&!l.some(function(y){return y.url===u;});})); /* se está em outra playlist, fica na nuvem */showToast(f.length?'Saiu da rádio, mas '+(f.length>1?f.length+' arquivos ficaram':'o arquivo ficou')+' na nuvem.':fora.length>1?'Apagadas da rádio.':'Apagada da rádio.');
}
function radApaga(ts){
  var o=radAcha(ts);if(!o||!confirm('Tirar "'+o.x.nome+'" da rádio e apagar da nuvem?'))return;
  o.l.splice(o.i,1);radTira(o.l,[o.x]);
}
function radOpcao(id,v){document.getElementById(id).value=String(v);}
function radSalvaCfg(){
  function v(i){return document.getElementById(i).value;}
  return radGravaCfg({misturar:v('rad-mist')==='1',vinheta:+v('rad-cada'),anuncio:+v('rad-anuncio'),palavra:+v('rad-palavra')||4,hora:+v('rad-hora'),tempo:+v('rad-tempo'),fora:[].concat(radCfg().fora||[]),paga:v('rad-paga')==='1'});
}
async function radGravaCfg(c){if(await DB.s('radio_cfg',c))showToast('Programação salva.');rndRad();}
function radListas(l){var n=[];l.forEach(function(x){var k=x.lista||'';if(n.indexOf(k)<0)n.push(k);});return n.sort(function(a,b){return !a?-1:!b?1:a.localeCompare(b,'pt-BR',{numeric:true});});}
/* as playlists são chamadas pela posição (os nomes podem ter aspas) */
var _radPl=[],_radAberta={},_radBusca='';
function radLiga(i,sim){
  var nome=_radPl[i],c=Object.assign({},radCfg()),f=[].concat(c.fora||[]).filter(function(x){return x!==nome;});
  if(!sim)f.push(nome);c.fora=f;radGravaCfg(c);
}
function radAbre(i){_radAberta[_radPl[i]]=!_radAberta[_radPl[i]];rndRad();}
function radTipoPl(i,t){var l=radLista();l.forEach(function(x){if((x.lista||'')===_radPl[i])x.tipo=t;});radGrava(l);}
function radApagaPl(i){
  var n=_radPl[i],l=radLista(),fora=l.filter(function(x){return (x.lista||'')===n;});
  if(!fora.length||!confirm('Apagar a playlist "'+(n||'Músicas avulsas')+'" inteira, com '+fora.length+' arquivos? Não dá para desfazer.'))return;
  radTira(l.filter(function(x){return (x.lista||'')!==n;}),fora);
}
function radProcura(v){_radBusca=v;rndRad();}
/* o play da lista toca na rádio do site, para quem está ouvindo. O painel não faz som (pedido do Pastor, 26/12/2026). Tocar de novo: para */
function radToca(ts){
  var x=radProntas().concat(radLista()).find(function(y){return y.ts===ts;});if(!x)return;
  if(_radNoArUrl===x.url)return radPula();
  radPoe({url:x.url,nome:x.nome,tipo:x.tipo,dur:x.dur},'"'+x.nome+'" entrou no ar na rádio.');
}
var _radNoArUrl='';
function radTocaUi(){document.querySelectorAll('.rdx-pl2').forEach(function(b){var sim=!!_radNoArUrl&&b.dataset.url===_radNoArUrl;b.classList.toggle('on',sim);b.setAttribute('aria-pressed',sim);});
  document.querySelectorAll('.rdx-pl').forEach(function(b){var sim=!!_radNoArUrl&&b.dataset.url===_radNoArUrl;b.classList.toggle('on',sim);b.setAttribute('aria-label',sim?'Parar':'Tocar na rádio');});}
/* um som de cada vez: ao tocar um áudio, os outros param, aqui e no site aberto em outra aba */
var _radAba=null;try{_radAba=new BroadcastChannel('obpc-som');_radAba.onmessage=function(){radCala(null);};}catch(e){}
function radCala(menos){document.querySelectorAll('audio,video').forEach(function(m){if(m!==menos&&!m.paused&&!m.muted)m.pause();});}
document.addEventListener('play',function(e){if(e.target.muted)return;radCala(e.target);if(_radAba)_radAba.postMessage('painel');},true);
function rndRad(){rndRadCom(radLista());}
function radSemAcento(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function rndRadCom(l){
  var c=document.getElementById('lista-rad');if(!c)return;
  var cfg=radCfg(),k=OBPCRadio.conf(cfg),total=0,mb=0,t=OBPCRadio.tudo(l);ja={};t=t.filter(function(x){return ja[x.url]?false:ja[x.url]=true;});t.forEach(function(x){total+=x.dur;mb+=+x.mb||0;}); /* a mesma música em duas playlists conta uma vez */
  radOpcao('rad-mist',k.mist?1:0);radOpcao('rad-cada',k.vinheta);radOpcao('rad-anuncio',k.anuncio);radOpcao('rad-palavra',k.palavra);radOpcao('rad-hora',k.hora);radOpcao('rad-tempo',k.tempo);radOpcao('rad-paga',cfg.paga?1:0);
  document.getElementById('rad-qual').textContent=cfg.paga?'O site está tocando a rádio paga':'';
  document.getElementById('rad-total').textContent=t.length?t.length+(t.length>1?' arquivos':' arquivo')+' · '+radTempo(total)+' · '+radMb(mb)+' na nuvem':'Nenhuma música ainda';
  radNoAr(l);
  var at=document.activeElement;if(at&&c.contains(at)&&at.tagName==='INPUT'&&at.type!=='checkbox')return; /* está digitando um nome: não refaz a lista embaixo do cursor */
  var fora=[].concat(cfg.fora||[]),q=radSemAcento(_radBusca).trim();prontas=radProntas();_radPl=radListas(l);
  prontas.forEach(function(x){if(_radPl.indexOf(x.lista)<0)_radPl.push(x.lista);});
  radSoTela(l);radVinTela(l);
  c.innerHTML=_radPl.map(function(n,i){
    var it=l.filter(function(x){return (x.lista||'')===n;}),pr=!it.length,s=0,tipos={},ach=q?it.filter(function(x){return radSemAcento(x.nome+' '+n).indexOf(q)>=0;}):it;
    if(pr){it=prontas.filter(function(x){return x.lista===n;});ach=it.filter(function(x){return !q||radSemAcento(x.nome+' '+n).indexOf(q)>=0;});}
    if(q&&!ach.length)return '';
    it.forEach(function(x){s+=x.dur;tipos[x.tipo]=1;});tipos=Object.keys(tipos);
    var ab=!!q||!!_radAberta[n]||_radPl.length===1,on=fora.indexOf(n)<0;
    return '<section class="rdx-lista'+(on?'':' off')+'"><div class="rdx-cab"><label class="rdx-ch"><input type="checkbox" '+(on?'checked ':'')+'onchange="radLiga('+i+',this.checked)"><span>'+(on?'No ar':'Fora')+'</span></label>'+
      '<button class="rdx-tit" aria-expanded="'+ab+'" onclick="radAbre('+i+')"><b>'+radEsc(n||'Músicas avulsas')+'</b><small>'+it.length+(it.length>1?' arquivos':' arquivo')+' · '+radTempo(s)+'</small></button>'+
      (pr?'':'<select aria-label="O que é esta playlist" onchange="radTipoPl('+i+',this.value)">'+(tipos.length>1?'<option value="" selected disabled>Vários tipos</option>':'')+radTipos(tipos.length>1?'':tipos[0])+'</select>'+
      '<button class="btn bd bsm" onclick="radApagaPl('+i+')">Apagar playlist</button>')+'</div>'+
      (ab?'<div class="rdx-its">'+ach.map(function(x){
        if(pr)return '<div class="rdx-it"><button class="rdx-pl" data-ts="'+x.ts+'" data-url="'+radEsc(x.url)+'" aria-label="Tocar na rádio" onclick="radToca('+x.ts+')"></button><span class="rdx-nm">'+radEsc(x.nome)+'</span><span class="rdx-dur">'+radTempo(x.dur)+'</span></div>';
        return '<div class="rdx-it"><button class="rdx-pl" data-ts="'+x.ts+'" data-url="'+radEsc(x.url)+'" aria-label="Tocar na rádio" onclick="radToca('+x.ts+')"></button><input value="'+radEsc(x.nome)+'" aria-label="Nome" onchange="radNome('+x.ts+',this.value)">'+
          (OBPCRadio.muda(x)?'<b class="rdx-mudo">Sem som, envie de novo</b>':'')+'<span class="rdx-dur">'+radTempo(x.dur)+'</span><select aria-label="Tipo" onchange="radTipo('+x.ts+',this.value)">'+radTipos(x.tipo)+'</select>'+
          (k.mist?'':'<button class="rdx-mv" aria-label="Subir" onclick="radMove('+x.ts+',-1)">&#8593;</button><button class="rdx-mv" aria-label="Descer" onclick="radMove('+x.ts+',1)">&#8595;</button>')+
          '<button class="rdx-x" onclick="radApaga('+x.ts+')">Excluir</button></div>';
      }).join('')+'</div>':'')+'</section>';
  }).join('')||(q?'<p class="rdx-nada">Nada encontrado com esse nome.</p>':'');
  radTocaUi();
}
/* ---- comandos: valem na hora para quem está ouvindo no site (radio_mando, regras em radio-propria.js) ---- */
var _radMandando=false;
/* faz(agora, comando atual) devolve o que muda; o resto continua igual */
async function radComando(faz,ok){
  if(_radMandando)return false;
  if(OBPCAoVivo.falando()){showToast('Encerre o ao vivo primeiro.');return false;}
  if(radCfg().paga){showToast('O site está na rádio paga. Mude para a gratuita primeiro.');return false;}
  _radMandando=true;document.getElementById('rad-mesa').classList.add('mandando');
  try{
    var t=OBPCRadio.hora(),m=radMando(),novo=await faz(t,m);
    if(!novo)return false;
    novo=Object.assign({em:t,id:'m'+t.toString(36)+Math.random().toString(36).slice(2,5),t:t,fim:t},m&&m.so!=null?{so:m.so}:{},novo);
    if(novo.so===null)delete novo.so;
    var r=await DB.s('radio_mando',novo);if(r)showToast(ok);radNoAr();radSoTela(radLista());return !!r;
  }catch(e){showToast('Não deu certo: '+(e&&e.message||'veja a internet')+'.');return false;}
  finally{_radMandando=false;document.getElementById('rad-mesa').classList.remove('mandando');}
}
/* em que ponto a programação está, sem contar o que entrou por cima */
function radPonto(t,m){return OBPCRadio.ponto(m,t);}
function radJunta(m){return OBPCRadio.junta(radCfg(),m);}
/* põe um item no ar já. Recado curto: depois a música continua de onde parou. Louvor ou palavra: depois vem o seguinte */
/* doComeco: a lista acabou de mudar, então a música de antes já não é a mesma: depois vem outra, do começo */
function radPoe(item,ok,doComeco){return radComando(function(t,m){
  var p=radPonto(t,m),curto=['hora','vinheta','anuncio','gravacao'].indexOf(item.tipo)>=0;
  return {item:item,fim:t+Math.round(item.dur*1000),volta:curto&&!doComeco?p:OBPCRadio.comeco(radLista(),radJunta(m),p)};
},ok);}
async function radHoraJa(comTempo){
  var d=15;try{d=(await OBPCVoz.monta(OBPCRadio.hora(),comTempo)).blob.size/6000;}catch(e){showToast('Não consegui montar a hora certa. Veja a internet.');return;} /* as gravações têm 48 kbps */
  radPoe({url:'hora',tipo:'hora',clima:comTempo,nome:comTempo?'Hora certa e tempo':'Hora certa',dur:Math.round((d+.5)*10)/10},comTempo?'Hora certa e tempo no ar na rádio.':'Hora certa no ar na rádio.');
}
function radPula(){radComando(function(t,m){
  if(m&&m.item&&m.fim-t>1500)return {volta:radPonto(m.fim,m)}; /* pula o que entrou por cima */
  return {volta:OBPCRadio.comeco(radLista(),radJunta(m),radPonto(t,m))};
},'Pulou para a próxima.');}
/* so = nome da playlist, ou null para todas */
async function radSo(so){
  await radComando(function(t,m){
    var l=radLista(),c=Object.assign({},radCfg(),{so:so});
    if(so!=null&&!l.some(function(x){return (x.lista||'')===so&&x.tipo!=='vinheta'&&x.tipo!=='anuncio';})){showToast('Esta playlist só tem vinhetas ou anúncios.');return null;}
    return {so:so,volta:OBPCRadio.comeco(l,c,radPonto(t,m),true)};
  },so==null?'Tocando todas as playlists.':'Tocando a playlist "'+(so||'Músicas avulsas')+'".');
  radSoTela(radLista());rndRad();
}
/* teclas das vinhetas e anúncios na mesa: um toque e sai na rádio. Nome curto: "vinheta-7-endereco" vira "Endereço" */
function radVinNome(n){n=n.replace(/^vinheta[\s\-_]*\d*[\s\-_]*/i,'').replace(/[\-_]+/g,' ').replace(/\s*\(\d+\)$/,'').replace(/endereco/i,'endereço').replace(/horario/i,'horário').replace(/\bradio\b/i,'rádio').trim()||n;return n.charAt(0).toUpperCase()+n.slice(1);}
function radVinTela(l){
  var c=document.getElementById('rad-vin'),ja={};if(!c)return;
  var h=radProntas().concat(l).filter(function(x){
    if(x.tipo!=='vinheta'&&x.tipo!=='anuncio')return false;
    var k=x.nome.toLowerCase().replace(/\s*\(\d+\)$/,'')+'|'+Math.round(x.dur);return ja[k]?false:ja[k]=true;
  }).map(function(x){return '<button class="btn bs rdx-pl2" data-url="'+radEsc(x.url)+'" onclick="radToca('+x.ts+')">'+radEsc(radVinNome(x.nome))+'</button>';}).join('');
  if(c._h!==h){c.innerHTML=h;c._h=h;}
}
var _radSoNomes=[];
function radSoTela(l){
  var s=document.getElementById('rad-so');if(!s||s===document.activeElement&&_radMandando)return;
  var m=radMando();_radSoNomes=radListas(l.filter(function(x){return x.tipo!=='vinheta'&&x.tipo!=='anuncio';}));
  var i=m&&m.so!=null?_radSoNomes.indexOf(m.so):-1;
  var h='<option value="-1">Todas as playlists</option>'+_radSoNomes.map(function(n,k){return '<option value="'+k+'">'+radEsc(n||'Músicas avulsas')+'</option>';}).join('');
  if(s._h!==h){s.innerHTML=h;s._h=h;}
  s.value=String(i);
}
/* ---- playlist nova: com músicas que já estão na rádio ou do computador ---- */
var _radPara='',_radNvMarca={},_radNvBusca='';
document.getElementById('rad-arq').addEventListener('cancel',function(){_radPara='';});
function radNova(abre){
  _radNvMarca={};_radNvBusca='';document.getElementById('rad-nv').style.display=abre?'block':'none';
  document.getElementById('rad-nv-nome').value='';document.getElementById('rad-nv-busca').value='';
  if(abre){radNvTela();document.getElementById('rad-nv-nome').focus();}
}
function radNvTela(){
  var ja={},q=radSemAcento(_radNvBusca).trim(),l=radLista().filter(function(x){return x.tipo!=='vinheta'&&x.tipo!=='anuncio'&&!OBPCRadio.muda(x)&&(ja[x.url]?false:ja[x.url]=true)&&(!q||radSemAcento(x.nome+' '+(x.lista||'')).indexOf(q)>=0);});
  document.getElementById('rad-nv-lista').innerHTML=l.map(function(x){return '<label><input type="checkbox" '+(_radNvMarca[x.ts]?'checked ':'')+'onchange="radNvMarca('+x.ts+',this.checked)"><span>'+radEsc(x.nome)+(x.lista?'<small>'+radEsc(x.lista)+'</small>':'')+'</span></label>';}).join('')||'<p class="rdx-nada">'+(q?'Nada encontrado com esse nome.':'Ainda não há músicas na rádio. Escolha do computador.')+'</p>';
  radNvConta();
}
function radNvMarca(ts,sim){if(sim)_radNvMarca[ts]=1;else delete _radNvMarca[ts];radNvConta();}
function radNvConta(){var n=Object.keys(_radNvMarca).length,b=document.getElementById('rad-nv-ok');b.disabled=!n;b.textContent=n?'Criar com '+n+(n>1?' músicas':' música'):'Criar playlist';}
function radNvNome(){var i=document.getElementById('rad-nv-nome'),n=radLimpa(i.value);if(!n){showToast('Escreva o nome da playlist.');i.focus();}return n;}
async function radNvCria(){
  var n=radNvNome();if(!n)return;
  var l=radLista(),tem={},ts=Date.now(),c=0;l.forEach(function(x){if((x.lista||'')===n)tem[x.url]=1;});
  l.slice().forEach(function(x){if(_radNvMarca[x.ts]&&!tem[x.url]){var y=Object.assign({},x);y.lista=n;y.ts=ts+c++;l.push(y);}});
  if(!c){showToast('Essas músicas já estão nessa playlist.');return;}
  _radAberta[n]=true;radNova(false);if(await radGrava(l))showToast('Playlist "'+n+'" pronta, com '+c+(c>1?' músicas.':' música.'));
}
function radNvDoPc(){var n=radNvNome();if(!n)return;_radPara=n;radNova(false);document.getElementById('rad-arq').click();}
/* ---- mesa de estúdio: ao vivo e gravação (radio-aovivo.js) ---- */
var RAD_LEDS=24;
document.getElementById('rad-nivel').innerHTML=new Array(RAD_LEDS+1).join('<i></i>');
function radNivel(v){var n=Math.round(Math.min(1,Math.sqrt(v)*1.15)*RAD_LEDS);[].forEach.call(document.getElementById('rad-nivel').children,function(e,i){e.className=i<n?'on':'';});}
/* modo: '' parado | 'vivo' no ar | 'grava' gravando */
function radMesa(modo,seg){
  var m=document.getElementById('rad-mesa');m.classList.toggle('vivo',modo==='vivo');m.classList.toggle('grava',modo==='grava');
  document.getElementById('rad-grv-t').textContent=modo==='grava'?'Parar':'Gravar mensagem';
  document.getElementById('rad-cron').textContent=radCron(seg||0);if(!modo)radNivel(0);
}
function radCron(s){s=Math.floor(s);return ('0'+Math.floor(s/60)).slice(-2)+':'+('0'+s%60).slice(-2);}
function radSt(t){document.getElementById('rad-vivo-st').textContent=t;}
function radMicErro(e,q){return e&&e.name==='NotAllowedError'?'O microfone está bloqueado. Libere o microfone para este site e tente de novo.':e&&e.name==='NotFoundError'?'Não achei microfone neste aparelho. Ligue um microfone e tente de novo.':q+(e&&e.message||'erro')+'.';}
/* comando de sair: quem ouve para na hora, sem esperar o som que já tinha chegado */
function radCorta(id){var m=Object.assign({},radMando()),t=OBPCRadio.hora();delete m.vivo;return Object.assign(m,{em:t,id:'s'+t.toString(36),corta:id},m.volta?{}:{t:t,fim:t});}
window.addEventListener('pagehide',function(){var id=OBPCAoVivo.qual();if(id)try{fetch(FB+'/radio_mando.json',{method:'PUT',body:JSON.stringify(radCorta(id)),keepalive:true});}catch(e){}});
/* ---- letreiro: verde NO AR, vermelho FORA DO AR. Olha a transmissão de verdade no banco, também a de outro painel ---- */
var _radLetra='',_radFora='',_radSaiu=0,_radOutro='';
function radLetreiro(e,seg){
  var L={fora:['FORA DO AR','O microfone está desligado. A rádio toca as músicas.'],entra:['ENTRANDO NO AR','Espere um instante para falar.'],vivo:['NO AR','A sua voz está na rádio'+(seg!=null?' há '+radCron(seg):'')+'.'],
    outro:['NO AR',Date.now()-_radSaiu<60000&&Date.now()-_radSaiu>9000?'Ainda há outro painel aberto transmitindo. Feche as outras abas do painel e os outros aparelhos.':'Outro painel está transmitindo. O botão vermelho desliga todos.'],semnet:['SEM CONEXÃO','Não consigo conferir. Veja a internet deste aparelho.']}[e];
  var x=document.getElementById('rad-letra'),no=e==='vivo'||e==='outro';
  if(_radLetra!==e){_radLetra=e;x.className='rdx-letra '+(no?'no':e);x.firstChild.textContent=L[0];document.getElementById('rad-vivo').classList.toggle('no',no);
    document.getElementById('rad-vivo-t').textContent=no?'NO AR':e==='entra'?'ENTRANDO':'ENTRAR AO VIVO';document.getElementById('rad-sair').hidden=!(no||e==='entra');}
  if(x.lastChild.textContent!==L[1])x.lastChild.textContent=L[1];
  document.getElementById('rad-sair-t').textContent=e==='vivo'?'No ar há '+radCron(seg||0):e==='outro'?'Desliga todos os painéis':'';
}
function radConfere(){
  if(OBPCAoVivo.falando())return Promise.resolve(); /* este painel fala: quem atualiza é o próprio ao vivo */
  return OBPCAoVivo.info().then(function(i){
    if(OBPCAoVivo.falando())return;
    var no=!!i&&!i.fim&&i.id!==_radFora&&OBPCRadio.hora()-i.t<9000;_radOutro=no?i.id:'';radLetreiro(no?'outro':'fora');
  },function(){if(!OBPCAoVivo.falando())radLetreiro('semnet');});
}
(function gira(){setTimeout(function(){(document.hidden?Promise.resolve():radConfere()).then(gira,gira);},2000);})();
radConfere();
function radTopo(){var h=document.querySelector('header');if(h)document.documentElement.style.setProperty('--rad-topo',h.offsetHeight+6+'px');}
radTopo();window.addEventListener('resize',radTopo);window.addEventListener('load',radTopo);
function radSai(){
  var o=_radOutro;_radSaiu=Date.now();
  if(o)DB.s('radio_mando',radCorta(o));
  OBPCAoVivo.sairTodos().catch(function(){showToast('A internet falhou. O seu microfone já está desligado.');});
}
function radVivo(){
  if(OBPCAoVivo.falando()||_radLetra==='outro'){radSai();return;} /* sem pergunta: sair tem de ser fácil */
  if(OBPCAoVivo.gravando()){showToast('Pare a gravação primeiro.');return;}
  if(radCfg().paga){showToast('O site está na rádio paga. Mude para a gratuita antes de falar.');return;}
  if(!confirm('Entrar ao vivo na rádio agora? Antes, tire o som do celular ou da caixa que toca a rádio perto do microfone. Senão o som se repete.'))return;
  if(!radLargaGravacao())return;
  function solta(t){_dbEnvios--;radMesa('');radSt(t);radLetreiro('fora');}
  _dbEnvios++;radSt('Ligando o microfone. Toque em Permitir se o aparelho perguntar.');
  OBPCAoVivo.falar(function(s){
    if(s.comecou){var m=radMando()||{},t=OBPCRadio.hora();DB.s('radio_mando',Object.assign({},m,{em:t,id:s.comecou,vivo:s.comecou,corta:null},m.volta?{}:{t:t,fim:t}));return;} /* avisa o site na hora */
    if(s.fim){if(s.id)_radFora=s.id;if(s.id)DB.s('radio_mando',radCorta(s.id));solta((s.motivo?s.motivo+' ':'')+'Ao vivo encerrado. As músicas voltam sozinhas.');showToast('O senhor saiu do ao vivo.');if(s.blob)radOuve(s.blob,'Ao vivo');return;}
    radMesa(s.ar?'vivo':'',s.seg);radNivel(s.nivel);
    radLetreiro(s.ar?'vivo':'entra',s.seg);
    radSt(!s.ar?'Entrando no ar…':s.atraso>3?'Internet fraca: a voz está atrasando.':'O senhor está no ar. Deixe sem som o celular que toca a rádio, senão o som se repete.');
  }).catch(function(e){solta(radMicErro(e,'Não deu para entrar ao vivo: '));});
}
/* ---- microfone: escolher, reconhecer o que foi plugado, testar ---- */
var _radMics=null;
function radLembra(k,v){try{if(v===undefined)return localStorage.getItem('obpcrad_'+k)||'';localStorage.setItem('obpcrad_'+k,v);}catch(e){}return '';}
function radMicNome(t){return t.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i,'');}
async function radMics(){
  var s=document.getElementById('rad-mic');if(!s||!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return;
  var l=(await navigator.mediaDevices.enumerateDevices()).filter(function(d){return d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='communications'&&d.deviceId!=='default';});
  if(_radMics&&l.length&&l[0].label){ /* plugou um novo com o painel aberto: passa a usar ele */
    var novo=l.find(function(d){return _radMics.indexOf(d.deviceId)<0;});
    if(novo){radLembra('mic',novo.deviceId);showToast('Microfone novo: '+radMicNome(novo.label)+'. Clique em Testar.');}
  }
  if(l.length&&l[0].label)_radMics=l.map(function(d){return d.deviceId;});
  var q=radLembra('mic');if(!l.some(function(d){return d.deviceId===q;}))q='';
  if(!q){var pref=l.find(function(d){return /r[áa]dio/i.test(d.label);})||l.find(function(d){return /usb/i.test(d.label);});if(pref&&radLembra('mic')!=='padrao')q=pref.deviceId;} /* sem escolha feita: o "MICROFONE DA RÁDIO" ou outro de USB vem antes do embutido */
  s.innerHTML='<option value="">O padrão do aparelho</option>'+l.filter(function(d){return d.label;}).map(function(d){return '<option value="'+radEsc(d.deviceId)+'">'+radEsc(radMicNome(d.label))+'</option>';}).join('');
  s.value=q;OBPCAoVivo.ajuste.mic=q;
}
function radMicMuda(){
  var m=document.getElementById('rad-mic').value,f=document.getElementById('rad-filtro').value;
  radLembra('mic',m||'padrao');radLembra('filtro',f);OBPCAoVivo.ajuste.mic=m;OBPCAoVivo.ajuste.filtro=f;
}
(function(){
  var f=radLembra('filtro')||'radialista';document.getElementById('rad-filtro').value=f;OBPCAoVivo.ajuste.filtro=f;
  radMics().catch(function(){});try{navigator.mediaDevices.addEventListener('devicechange',function(){radMics().catch(function(){});});}catch(e){}
})();
/* grava uns segundos e toca só aqui no painel, para ele se ouvir. Nada vai para a rádio */
var _radTeste=false;
function radTesta(){
  if(OBPCAoVivo.gravando()||OBPCAoVivo.falando()||_radTeste)return;
  if(!radLargaGravacao())return;
  var a=document.getElementById('rad-teste-som'),bt=document.getElementById('rad-testa'),ult={},seg=7;a.pause();
  function solta(t){_radTeste=false;_dbEnvios--;bt.disabled=false;radMesa('');radSt(t);}
  _radTeste=true;_dbEnvios++;bt.disabled=true;radSt('Ligando o microfone. Toque em Permitir se o aparelho perguntar.');
  OBPCAoVivo.gravar(function(s){
    if(s.fim){
      var b=ult.bruto||0;
      if(b<.004){solta('Não ouvi nada. Escolha outro microfone na lista e teste de novo.');return;}
      solta((b>.98?'Som alto demais: afaste um pouco o microfone. ':ult.ganho>=15.5?'Som muito baixo: fale a um palmo do microfone. ':'O microfone está bom. ')+'Ouça como fica na rádio.');
      if(a._u)URL.revokeObjectURL(a._u);a.src=a._u=URL.createObjectURL(s.blob);a.play().catch(function(){});
      return;
    }
    ult=s;radNivel(s.nivel);document.getElementById('rad-cron').textContent=radCron(Math.max(0,seg-s.seg));radSt('Fale normalmente, a um palmo do microfone. Ninguém está ouvindo.');
    if(s.seg>=seg)OBPCAoVivo.pararGravacao();
  }).then(function(){return radMics();}).catch(function(e){solta(radMicErro(e,'Não deu para testar: '));});
}
/* ---- gravar a voz e guardar ---- */
var _radGrv=null,_radGuardando=false;
function radLargaGravacao(){if(!_radGrv)return true;if(!confirm('A última gravação ainda não foi guardada. Jogar fora?'))return false;radDescarta();return true;}
function radGravar(){
  if(OBPCAoVivo.gravando()){OBPCAoVivo.pararGravacao();return;}
  if(OBPCAoVivo.falando()){showToast('Encerre o ao vivo primeiro.');return;}
  if(!radLargaGravacao())return;
  function solta(t){_dbEnvios--;radMesa('');radSt(t);}
  _dbEnvios++;radSt('Ligando o microfone. Toque em Permitir se o aparelho perguntar.');
  OBPCAoVivo.gravar(function(s){
    if(s.fim){solta('Pronto. Toque em Tocar no site agora, ou só guarde.');radOuve(s.blob,'Mensagem');return;}
    radMesa('grava',s.seg);radNivel(s.nivel);radSt('Gravando. Ninguém está ouvindo. Toque em Parar quando terminar.');
  }).catch(function(e){solta(radMicErro(e,'Não deu para gravar: '));});
}
function radOuve(blob,nome){
  var u=URL.createObjectURL(blob),d=new Date();_radGrv={blob:blob,url:u};
  document.getElementById('rad-grv-nome').value=nome+' '+d.toLocaleDateString('pt-BR').slice(0,5)+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}).replace(':','h');
  document.getElementById('rad-grv-som').src=u;var b=document.getElementById('rad-grv-baixa');b.href=u;b.download=document.getElementById('rad-grv-nome').value.replace(/[\/]/g,'-')+'.mp3';
  document.getElementById('rad-grv-cx').style.display='block';
}
function radDescarta(){if(!_radGrv)return;var a=document.getElementById('rad-grv-som');a.pause();a.removeAttribute('src');URL.revokeObjectURL(_radGrv.url);_radGrv=null;document.getElementById('rad-grv-cx').style.display='none';}
async function radGuarda(ja){
  if(!_radGrv||_radGuardando)return;
  var nome=document.getElementById('rad-grv-nome').value.trim()||'Gravação',tipo=document.getElementById('rad-grv-tipo').value,bt=document.getElementById('rad-grv-ok'),bt2=document.getElementById('rad-grv-ja'),st=document.getElementById('rad-vivo-st');
  _radGuardando=true;_dbEnvios++;bt.disabled=bt2.disabled=true;
  try{
    if(_radGrv.blob.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB; toque em Baixar para não perder');
    var j=await radEnvia(_radGrv.blob,nome+'.mp3',function(p){st.textContent='Guardando '+p+'% (não feche esta página)';});
    var dur=+j.duration||await radDuracao(_radGrv.blob);if(!dur)throw new Error('não consegui ler a duração');
    var l=radLista(),novo={ok:1,url:j.secure_url,nome:nome,tipo:tipo,dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||_radGrv.blob.size)/10485.76)/100,ts:Date.now()};l.push(novo);
    if(!await DB.s('radio_lista',l))throw new Error('não salvou na lista');
    radDescarta();st.textContent='Guardada. Já faz parte da programação da rádio.';
    if(ja===true&&await radPoe({url:novo.url,nome:nome,tipo:tipo,dur:novo.dur},'No ar agora.',true))st.textContent='No ar agora no site. Também ficou guardada na rádio.';
  }catch(e){st.textContent='Não guardou: '+(e&&e.message||'erro')+'. A gravação continua aqui, tente de novo.';}
  _radGuardando=false;_dbEnvios--;bt.disabled=bt2.disabled=false;rndRad();
}
window.addEventListener('beforeunload',function(e){if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()||_radGrv||_rs){e.preventDefault();e.returnValue='';}});
/* visor: o que está tocando agora na programação */
function radNoAr(l){
  var n=OBPCRadio.noAr(l||radLista(),radCfg(),radMando(),OBPCRadio.hora()),e=document.getElementById('rad-noar');if(!e)return;
  var u=n&&!radCfg().paga?n.item.url:'';if(u!==_radNoArUrl){_radNoArUrl=u;radTocaUi();}
  e.textContent=radCfg().paga?'Rádio paga':n?n.item.nome:'Sem programação';
  document.getElementById('rad-prox').textContent=n&&n.prox?'A seguir: '+n.prox.nome:'';
  document.getElementById('rad-pos').style.width=n?Math.min(100,n.pos/n.item.dur*100)+'%':'0';
  document.getElementById('rad-relogio').textContent=new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
}
setInterval(function(){var a=document.getElementById('aba-rad');if(a&&a.classList.contains('on'))radNoAr();},1000);
