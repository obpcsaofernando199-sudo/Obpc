/* Aba "Rádio da igreja" do painel: envia, grava, organiza e apaga o que toca na rádio própria.
   Usa do painel.html: DB, showToast, mappApagaCloud, _dbEnvios. Regras da programação: radio-propria.js. */
var RAD_TIPOS={musica:'Louvor',pregacao:'Palavra ou sermão',vinheta:'Vinheta',anuncio:'Anúncio',gravacao:'Gravação'};
var RAD_MAX=100; /* MB por arquivo: limite do plano gratuito da nuvem */
function radLista(){OBPCRadio.festa(DB.g('aniversariantes'));return OBPCRadio.lista(DB.g('radio_lista'));}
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
  if(dur>lim||!dur&&f.size>40*1048576||!window.Worker||!window.WebAssembly)return null;
  var AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!AC)return null;
  var taxa=fala?24000:44100,buf=await new AC(1,1,taxa).decodeAudioData(await f.arrayBuffer());
  if(buf.duration>lim)return null;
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
  if(await OBPCNuvem.pronta())return OBPCNuvem.envia(blob,{pasta:'obpc_midia/radio',nome:nome,prog:function(p){prog(Math.round(p*100));}});
  if(OBPCRadio.semNuvem())throw new Error('a nuvem está desligada');
  for(var n=1;;n++){
    try{return await radEnviaUma(blob,nome,prog);}
    catch(e){if(!e.denovo||n>3)throw e;prog(0);await new Promise(function(ok){setTimeout(ok,n*3000);});}
  }
}
var RAD_AUDIO=/\.(mp3|m4a|aac|wav|ogg|opus|flac|wma|mp4|webm|3gp)$/i;
/* a pasta onde o arquivo está vira a playlist (igual na rádio paga) */
function radLimpa(t){return t.replace(/_+/g,' ').replace(/\s+/g,' ').trim();}
function radPasta(f){if(f._pasta!==undefined)return f._pasta;var p=(f.webkitRelativePath||'').split('/');p=p.length>1?radLimpa(p[p.length-2]):'';return /^(music|m[uú]sicas?|minhas m[uú]sicas)$/i.test(p)?'':p;}
function radNomeDe(f){return radLimpa(f.name.replace(/\.[^.]+$/,''));}
function radChave(lst,nome){return (lst||'')+'/'+nome;}
function radTem(){var t={};radLista().forEach(function(x){if(!OBPCRadio.muda(x)||x.off)t[radChave(x.lista,x.nome0||x.nome)]=1;});return t;}
/* já é leve? Então sobe direto, sem converter */
function radPrecisaLeve(f,tipo,dur){
  if(/^video\//.test(f.type)||!/\.(mp3|m4a|aac)$/i.test(f.name))return true;
  var fala=tipo==='pregacao'||tipo==='gravacao';
  return !dur||f.size*8/dur/1000>(fala?72:140);
}
/* formato que nem todo celular toca (ogg, wma, vídeo...): a nuvem entrega em MP3 */
function radUrl(u){return OBPCNuvem.minha(u)||/\.(mp3|m4a|aac)$/i.test(u)?u:u.replace(/\.[a-z0-9]+$/i,'')+'.mp3';}
/* no máximo n trabalhos ao mesmo tempo; os outros esperam a vez */
function radFila(n){var uso=0,esp=[];return async function(fn){
  if(uso>=n)await new Promise(function(ok){esp.push(ok);});else uso++;
  try{return await fn();}finally{if(esp.length)esp.shift()();else uso--;}
};}

/* ---- escolher ou arrastar ---- */
function radEscolheu(inp){var fs=[].slice.call(inp.files||[]);inp.value='';if(_radPara){fs.forEach(function(f){f._pasta=_radPara;f._para=1;});_radPara='';}if(fs.length)radRevisa(fs);}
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
  var x=_radRev[i],tem=radTem();x.nome=n=radLimpa(n);x.mudou=1;x.tem=0;x.mb=0;
  x.fs.forEach(function(f){f._pasta=n;if(tem[radChave(n,radNomeDe(f))])x.tem++;else x.mb+=f.size/1048576;});rndRadRev();
}
function radManda(){
  var novos=[],pastas=[];_radRev.forEach(function(x){if(!x.fora)x.fs.forEach(function(f){(x.mudou||f._para||!x.nome?novos:pastas).push({f:f,lista:x.nome,nome:radNomeDe(f),tipo:x.tipo});});});
  _radRev=null;rndRadRev();if(novos.length)radSobe(novos);if(pastas.length)radTudo(pastas);
}

/* ---- enviar tudo de uma vez: ele aponta a pasta Músicas inteira e o painel acha o lugar de cada arquivo.
   Só sobe o que falta. A mesma música em duas playlists sobe uma vez e vale nas duas; repetida na mesma playlist (ou avulsa) sai da lista. ---- */
var RAD_ULTIMAS={'missao desafio':10}; /* dessas playlists, só as mais novas, pela data no nome (pedido do Pastor, 29/12/2026) */
var RAD_MESES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
/* o nome sem o "(1)" e o "Copia" que o Windows põe nas cópias */
function radBase(n){var a;n=radSemAcento(n);do{a=n;n=n.replace(/\s*(\(\d+\)|-\s*copia)\s*$/,'');}while(a!==n);return n.replace(/[^a-z0-9]+/g,' ').trim();}
function radData(n){
  n=radSemAcento(n);var a=(n.match(/20[1-4]\d/g)||[]).pop(),m=n.match(/janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro/);
  return (+a||0)*100+(m?RAD_MESES.indexOf(m[0].slice(0,3))+1:0);
}
/* arqs = [{f,lista,nome,tipo}]; devolve o que enviar e a lista já sem as repetidas */
function radPlano(arqs){
  var corta={},l=radLista(),tirou=[],antigas=0;
  Object.keys(RAD_ULTIMAS).forEach(function(k){
    var d=arqs.filter(function(x){return radBase(x.lista)===k;});if(!d.length)return;
    var fica=d.slice().sort(function(a,b){return radData(b.nome)-radData(a.nome)||b.f.lastModified-a.f.lastModified;}).slice(0,RAD_ULTIMAS[k]);
    arqs=arqs.filter(function(x){return radBase(x.lista)!==k||fica.indexOf(x)>=0;});
    corta[k]={};fica.forEach(function(x){corta[k][x.nome]=1;});
  });
  l=l.filter(function(x){var c=corta[radBase(x.lista||'')];if(!c||c[x.nome0||x.nome]||!OBPCRadio.muda(x))return true;antigas++;return false;});
  /* a mesma música: mesmo nome e mesma duração */
  var por={},grupos=[];
  l.forEach(function(x){
    if(x.tipo!=='musica'&&x.tipo!=='pregacao')return;
    var b=radBase(x.nome0||x.nome),g=(por[b]=por[b]||[]).find(function(y){return Math.abs(y.dur-x.dur)<1;});
    if(!g){g={dur:x.dur,it:[]};por[b].push(g);grupos.push(g);}g.it.push(x);
  });
  var sai=[];
  grupos.forEach(function(g){
    var temPl=g.it.some(function(x){return x.lista&&!x.off;}),vista={},som=g.it.find(function(x){return !OBPCRadio.muda(x);});
    g.it.slice().sort(function(a,b){return (a.off?1:0)-(b.off?1:0)||OBPCRadio.muda(a)-OBPCRadio.muda(b)||a.nome.length-b.nome.length;}).forEach(function(x){
      if(vista[x.lista||'']||temPl&&!x.lista)sai.push(x);else vista[x.lista||'']=1;
    });
    g.nomes={};g.it.forEach(function(x){g.nomes[x.nome0||x.nome]=1;g.nomes[radChave(x.lista,x.nome0||x.nome)]=1;});
    g.fica=g.it.filter(function(x){return sai.indexOf(x)<0;});
    if(som)g.fica.forEach(function(x){if(OBPCRadio.muda(x))Object.assign(x,{url:som.url,dur:som.dur,mb:som.mb,ok:1});}); /* já tem som em outra playlist: usa o mesmo arquivo */
    g.falta=g.fica.filter(function(x){return OBPCRadio.muda(x)&&!x.off;}).map(function(x){return x.ts;});
  });
  l=l.filter(function(x){if(sai.indexOf(x)<0)return true;tirou.push(x);return false;});
  /* primeiro quem está na pasta certa, depois quem só tem o mesmo nome; por fim as que a rádio ainda não tem */
  var ficam=[],novas=arqs;
  [function(x){return radChave(x.lista,x.nome);},function(x){return x.nome;}].forEach(function(ch){
    novas=novas.filter(function(x){
      var k=ch(x),g=grupos.filter(function(y){return y.nomes[k];});if(!g.length)return true;
      g=g.find(function(y){return y.falta.length&&!y.dono;});if(g){g.dono=x;x.alvos=g.falta;ficam.push(x);}
      return false;
    });
  });
  novas.forEach(function(x){x.iguais=(por[radBase(x.nome)]||[]).map(function(g){return g.dur;});});
  ficam=ficam.concat(novas);ficam.forEach(function(x){x.plano=1;});
  return {envia:ficam,lista:l,tirou:tirou,antigas:antigas};
}
async function radTudo(arqs){
  if(_dbServ.radio_lista===undefined){showToast('A lista da rádio ainda está abrindo. Espere um instante e tente de novo.');return;}
  var p=radPlano(arqs),nota=[];
  if(p.tirou.length)nota.push(p.tirou.length+(p.tirou.length>1?' repetidas saíram':' repetida saiu')+' da lista');
  if(p.antigas)nota.push(p.antigas+' antigas da Missão Desafio saíram: ficam as '+RAD_ULTIMAS['missao desafio']+' mais novas');
  if(!await radGrava(p.lista)){radInfo('A internet não respondeu. Tente de novo.');return;}
  var urls=p.tirou.map(function(x){return x.url;}).filter(function(u,i,a){return OBPCNuvem.minha(u)&&a.indexOf(u)===i&&!p.lista.some(function(y){return y.url===u;});});
  if(urls.length)OBPCNuvem.apaga(urls).catch(function(e){console.warn('rádio: repetida ficou na nuvem',e);});
  _radNota=nota.length?nota.join('. ')+'. ':'';
  if(p.envia.length)radSobe(p.envia);else radInfo('Tudo já está na rádio. '+_radNota);
}
var _radNota='';
function radEscolheuTudo(inp){
  var fs=[].slice.call(inp.files||[]);inp.value='';
  var arqs=fs.filter(function(f){return f.size>=200&&(/^audio\//.test(f.type)||RAD_AUDIO.test(f.name));}),por={};
  arqs=arqs.map(function(f){var p=radPasta(f),x={f:f,lista:p,nome:radNomeDe(f)};(por[p]=por[p]||[]).push(f);return x;});
  if(!arqs.length){if(fs.length)radInfo('Não achei músicas nessa pasta. Escolha a pasta Músicas do computador.');return;}
  arqs.forEach(function(x){x.tipo=radAdivinha(x.lista,por[x.lista]);});
  radInfo('Conferindo '+arqs.length+' arquivos…');document.getElementById('rad-info').scrollIntoView({block:'center',behavior:'smooth'});
  return radTudo(arqs);
}

/* ---- enviar: vários ao mesmo tempo, e dá para acrescentar mais enquanto envia ---- */
var _rs=null,RAD_CEL=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
var _radPrep=radFila(RAD_CEL?1:Math.max(1,Math.min(4,(navigator.hardwareConcurrency||4)-1))),_radRede=radFila(RAD_CEL?2:4);
function radSobe(novos){
  var tem=radTem(),meu={};
  if(!_rs){
    _rs={it:[],novas:[],vez:{},alvos:{},salva:Promise.resolve(),ini:Date.now(),corre:0,ult:0,feitoMb:0,trava:null};
    _dbEnvios++;document.getElementById('rad-denovo').style.display='none';document.getElementById('rad-barra').style.display='block';
    radAcende();document.addEventListener('visibilitychange',radAcende); /* tela acesa: se o celular apaga a tela, o envio para */
    _rs.relogio=setInterval(radMostra,400);_rs.guarda=setInterval(radGuardaNovas,40000);
  }
  _rs.it.forEach(function(x){if(x.est!=='erro'){var k=radChave(x.lista,x.nome);tem[k]=meu[k]=1;}});
  novos.forEach(function(x){var k=radChave(x.lista,x.nome);x.p=0;x.erro='';x.est=(x.plano?meu[k]:tem[k])?'tem':'espera';tem[k]=meu[k]=1;x.i=_rs.it.length;_rs.it.push(x);}); /* se parou no meio, é só mandar tudo de novo: o que já subiu é pulado */
  var n=Math.min((RAD_CEL?3:8)-_rs.corre,Math.max(_rs.corre?0:1,_rs.it.filter(function(x){return x.est==='espera';}).length));
  while(n-->0){_rs.corre++;radCorre();}
}
function radAcende(){if(!_rs||document.hidden)return;var r=_rs;try{navigator.wakeLock.request('screen').then(function(l){if(_rs===r)r.trava=l;else l.release();},function(){});}catch(e){}}
async function radCorre(){
  for(;;){
    var x=_rs.it.find(function(y){return y.est==='espera';});if(!x)break;
    x.est='abre';
    try{x.est=await radUma(x)||'ok';_rs.feitoMb+=x.f.size/1048576;}
    catch(e){x.est='erro';x.erro=e&&e.name==='NotReadableError'?'o aparelho não deixou ler o arquivo':e&&e.message||'erro';}
    if(_rs.novas.length>=25)radGuardaNovas();
  }
  if(!--_rs.corre)radAcaba();
}
async function radUma(x){
  var f=x.f,leve=null;
  if(/\.(zip|rar|7z)$/i.test(f.name))throw new Error('é um arquivo compactado: abra, extraia e envie as músicas');
  /* com vários arquivos abrindo juntos o PC às vezes não responde a tempo: tenta de novo, e o radLeve ainda mede abrindo o som inteiro */
  var dur=await radDuracao(f)||await radDuracao(f);
  if(dur&&x.iguais&&x.iguais.some(function(d){return Math.abs(d-dur)<1.5;}))return 'tem'; /* cópia de uma que a rádio já tem */
  if(radPrecisaLeve(f,x.tipo,dur))await _radPrep(async function(){
    x.est='prep';
    try{leve=await radLeve(f,x.tipo,dur,function(p){x.p=p*.4;});}catch(e){console.warn('rádio: não deu para deixar leve',f.name,e);}
  });
  var corpo=f;if(leve&&(leve.blob.size<f.size||/^video\//.test(f.type))){corpo=leve.blob;dur=leve.dur;}
  if(leve)dur=leve.dur;
  if(!dur)throw new Error('o arquivo não abriu: pode estar estragado'); /* antes de enviar, para não deixar arquivo perdido na nuvem */
  if(corpo.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB');
  var base=x.p=leve?40:0;x.est=x.est==='prep'?'fila':x.est;
  var j=await _radRede(function(){x.est='envia';return radEnvia(corpo,corpo===f?f.name:x.nome+'.mp3',function(p){x.p=base+p*(100-base)/100;});});
  dur=+j.duration||dur;
  var item={ok:1,url:radUrl(j.secure_url),nome:x.nome,tipo:x.tipo,dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||corpo.size)/10485.76)/100,ts:_rs.ult=Math.max(Date.now(),_rs.ult+1)};
  if(x.lista)item.lista=x.lista;
  _rs.vez[item.url]=x.i;if(x.alvos)_rs.alvos[item.url]=x.alvos;_rs.novas.push(item);x.p=100;
}
/* salva de tempos em tempos, e não a cada música: com centenas de arquivos a lista fica grande */
function radGuardaNovas(){
  var r=_rs;if(!r)return Promise.resolve(true);
  return r.salva=r.salva.then(async function(){
    var nv=r.novas;if(!nv.length)return true;r.novas=[];
    /* a que estava sem som dá lugar à nova e passa para ela o nome trocado e o tipo */
    var posto={},poe=function(l){return l.map(function(e){var y=OBPCRadio.muda(e)&&nv.find(function(x){return (r.alvos[x.url]||[]).indexOf(e.ts)>=0;});if(!y)return e;posto[y.url]=1;return Object.assign({},e,{url:y.url,dur:y.dur,mb:y.mb,ok:1});});};
    var l=poe(radLista()),nomes={};nv.filter(function(x){return !posto[x.url];}).forEach(function(x){nomes[radChave(x.lista,x.nome)]=x;});
    l=l.filter(function(x){var y=OBPCRadio.muda(x)&&nomes[radChave(x.lista,x.nome0||x.nome)];if(!y)return true;if(x.nome0){y.nome0=x.nome0;y.nome=x.nome;}y.tipo=x.tipo;return false;});
    nv.forEach(function(x){if(posto[x.url])return;var i=r.vez[x.url],pos=l.length;for(var k=0;k<l.length;k++)if(r.vez[l[k].url]>i){pos=k;break;}l.splice(pos,0,x);});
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
  _radFalhas=er.map(function(x){return {f:x.f,lista:x.lista,nome:x.nome,tipo:x.tipo,alvos:x.alvos,iguais:x.iguais,plano:x.plano};});
  document.getElementById('rad-denovo').style.display=er.length?'':'none';document.getElementById('rad-barra').style.display='none';document.getElementById('rad-ativos').innerHTML='';
  radInfo((ok?ok+(ok>1?' arquivos entraram':' arquivo entrou')+' na rádio. ':'')+(tem?tem+(tem>1?' já estavam':' já estava')+' na rádio. ':'')+(er.length?'Não entrou: '+er.slice(0,8).map(function(x){return x.nome+' ('+x.erro+')';}).join('; ')+(er.length>8?' e mais '+(er.length-8):'')+'. ':'')+(salvou?'':'A internet caiu antes de salvar a lista: envie de novo os últimos.')+_radNota);_radNota='';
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
  try{await OBPCNuvem.apaga(fora.map(function(x){return x.url;}).filter(function(u){return !l.some(function(y){return y.url===u;});}));}catch(e){showToast('Saiu da rádio, mas ficou na nuvem: '+e.message+'.');return;}
  fora=fora.filter(function(x){return !OBPCNuvem.minha(x.url)&&!OBPCRadio.muda(x);});if(!fora.length){showToast('Apagada da rádio.');return;}
  var f=await mappApagaCloud(fora.map(function(x){return x.url;}).filter(function(u,i,a){return a.indexOf(u)===i&&!l.some(function(y){return y.url===u;});})); /* se está em outra playlist, fica na nuvem */showToast(f.length?'Saiu da rádio, mas '+(f.length>1?f.length+' arquivos ficaram':'o arquivo ficou')+' na nuvem.':fora.length>1?'Apagadas da rádio.':'Apagada da rádio.');
}
function radApaga(ts){
  var o=radAcha(ts);if(!o||!confirm('Tirar "'+o.x.nome+'" da rádio e apagar da nuvem?'))return;
  o.l.splice(o.i,1);radTira(o.l,o.x.url0?[o.x,{url:o.x.url0,ok:1}]:[o.x]);
}
/* tirar da rádio: para de tocar e vai para "Tiradas da rádio"; o arquivo fica na nuvem, então dá para pôr de volta quando quiser.
   Vale só naquela playlist, e "Enviar todas de uma vez" não a traz de volta (off:1) */
var _radDesT;
function radFora(ts,sim){
  var o=radAcha(ts),d=document.getElementById('rad-desfaz');if(!o)return;if(sim)o.x.off=1;else delete o.x.off;
  clearTimeout(_radDesT);d.hidden=!sim;
  if(sim){d.querySelector('span').textContent='Tirada da rádio: '+o.x.nome;d.querySelector('button').onclick=function(){radFora(ts,false);};_radDesT=setTimeout(function(){d.hidden=true;},12000);}
  else showToast('Voltou para a rádio.');
  radGrava(o.l);
}
/* quantas ainda precisam ser enviadas, sem contar repetida; da Missão Desafio, só as mais novas */
function radFalta(l){var ja={},n=0,lim={};l.forEach(function(x){if(x.off||!OBPCRadio.muda(x))return;var u=RAD_ULTIMAS[radBase(x.lista||'')],k=radBase(x.nome0||x.nome)+Math.round(x.dur);if(ja[k])return;ja[k]=1;if(u){lim[x.lista]=(lim[x.lista]||0)+1;if(lim[x.lista]>u)return;}n++;});return n;}
function radOpcao(id,v){document.getElementById(id).value=String(v);}
function radSalvaCfg(){
  function v(i){return document.getElementById(i).value;}
  return radGravaCfg({misturar:v('rad-mist')==='1',vinheta:+v('rad-cada'),anuncio:+v('rad-anuncio'),palavra:+v('rad-palavra')||4,hora:+v('rad-hora'),tempo:+v('rad-tempo'),fora:[].concat(radCfg().fora||[]),devocional:+v('dv-cada'),paga:v('rad-paga')==='1'});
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
  if(OBPCAoVivo.falando()||msGravar())return pgToca({url:x.url,nome:x.nome,tipo:x.tipo}); /* no ar: toca dentro do programa */
  if(_radNoArUrl===x.url)return radPula();
  radPoe({url:x.url,nome:x.nome,tipo:x.tipo,dur:x.dur},'"'+x.nome+'" entrou no ar na rádio.');
}
var _radNoArUrl='';
function radTocaUi(){document.querySelectorAll('.rdx-pl2').forEach(function(b){var sim=!!_radNoArUrl&&b.dataset.url.split('|').indexOf(_radNoArUrl)>=0;b.classList.toggle('on',sim);b.setAttribute('aria-pressed',sim);});
  document.querySelectorAll('.rdx-pl').forEach(function(b){var sim=!!_radNoArUrl&&b.dataset.url===_radNoArUrl;b.classList.toggle('on',sim);b.setAttribute('aria-label',sim?'Parar':'Tocar na rádio');});}
/* um som de cada vez: ao tocar um áudio, os outros param, aqui e no site aberto em outra aba */
var _radAba=null;try{_radAba=new BroadcastChannel('obpc-som');_radAba.onmessage=function(){radCala(null);};}catch(e){}
function radCala(menos){document.querySelectorAll('audio,video').forEach(function(m){if(m!==menos&&!m.paused&&!m.muted)m.pause();});}
document.addEventListener('play',function(e){if(e.target.muted)return;radCala(e.target);if(_radAba)_radAba.postMessage('painel');},true);
function rndRad(){rndRadCom(radLista());}
function radSemAcento(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
/* o que ele tirou, no fim da lista */
var _radTirAb=false;
function radTiradas(t,q){
  t=t.filter(function(x){return !q||radSemAcento(x.nome+' '+(x.lista||'')).indexOf(q)>=0;});if(!t.length)return '';
  return '<section class="rdx-lista rdx-tdas"><div class="rdx-cab"><button class="rdx-tit" aria-expanded="'+(!!q||_radTirAb)+'" onclick="_radTirAb=!_radTirAb;rndRad()"><b>Tiradas da rádio</b><small>'+t.length+(t.length>1?' arquivos que não tocam mais':' arquivo que não toca mais')+'</small></button>'+(q?'':'<button class="btn bs bsm rdx-abre" onclick="_radTirAb=!_radTirAb;rndRad()">'+(_radTirAb?'Fechar':'Abrir a pasta')+'</button>')+'</div>'+
    (q||_radTirAb?'<div class="rdx-its">'+t.map(function(x){return '<div class="rdx-it"><span class="rdx-nm">'+radEsc(x.nome)+'<small>'+radEsc(x.lista||'Músicas avulsas')+'</small></span><button class="btn bs bsm rdx-tira" onclick="radFora('+x.ts+',false)">Pôr de volta</button><button class="rdx-x" onclick="radApaga('+x.ts+')">Apagar de vez</button></div>';}).join('')+'</div>':'')+'</section>';
}
function rndRadCom(l){
  var c=document.getElementById('lista-rad');if(!c)return;
  var cfg=radCfg(),k=OBPCRadio.conf(cfg),total=0,mb=0,t=OBPCRadio.tudo(l),ja={},sabe=OBPCRadio.sabeNuvem(l),falta=sabe?radFalta(l):0;t=t.filter(function(x){return !x.off&&!OBPCRadio.muda(x);}).filter(function(x){return ja[x.url]?false:ja[x.url]=true;});t.forEach(function(x){total+=x.dur;mb+=+x.mb||0;}); /* a mesma música em duas playlists conta uma vez */
  radOpcao('rad-mist',k.mist?1:0);radOpcao('rad-cada',k.vinheta);radOpcao('rad-anuncio',k.anuncio);radOpcao('rad-palavra',k.palavra);radOpcao('rad-hora',k.hora);radOpcao('rad-tempo',k.tempo);radOpcao('dv-cada',k.devocional);radOpcao('rad-paga',cfg.paga?1:0);
  document.getElementById('rad-qual').textContent=cfg.paga?'O site está tocando a rádio paga':'';
  document.getElementById('rad-total').textContent=(!sabe?'Conferindo o som…':t.length?t.length+' com som · '+radTempo(total)+' · '+radMb(mb)+' na nuvem':'Nenhuma música ainda');
  var fe=document.getElementById('rad-falta');fe.hidden=!falta;fe.querySelector('b').textContent=falta>1?'Faltam enviar '+falta+' músicas.':'Falta enviar 1 música.';
  radNoAr(l);radGrvTela(l);if(window.dvLista)dvLista(l);l=l.filter(function(x){return !OBPCRadio.grava(x);});var foraT=l.filter(function(x){return x.off;});l=l.filter(function(x){return !x.off;});
  var at=document.activeElement;if(at&&c.contains(at)&&at.tagName==='INPUT'&&at.type!=='checkbox')return; /* está digitando um nome: não refaz a lista embaixo do cursor */
  var fora=[].concat(cfg.fora||[]),q=radSemAcento(_radBusca).trim();prontas=radProntas();_radPl=radListas(l);
  prontas.forEach(function(x){if(_radPl.indexOf(x.lista)<0)_radPl.push(x.lista);});
  radSoTela(l);radVinTela(radLista());
  var perto=[].filter.call(c.querySelectorAll('.rdx-it>[data-ts]'),function(e){var r=e.parentNode.getBoundingClientRect();return r.top>60&&r.top<innerHeight;}).slice(0,4).map(function(e){return [e.dataset.ts,e.parentNode.getBoundingClientRect().top];}); /* a tela não pula quando uma sai da lista */
  c.innerHTML=_radPl.map(function(n,i){
    var it=l.filter(function(x){return (x.lista||'')===n;}),pr=!it.length,s=0,tipos={},ach=q?it.filter(function(x){return radSemAcento(x.nome+' '+n).indexOf(q)>=0;}):it;
    if(pr){it=prontas.filter(function(x){return x.lista===n;});ach=it.filter(function(x){return !q||radSemAcento(x.nome+' '+n).indexOf(q)>=0;});}
    if(q&&!ach.length)return '';
    var som=it.filter(function(x){return !OBPCRadio.muda(x);}).length,sem=it.length-som,ult=RAD_ULTIMAS[radBase(n)];
    it.forEach(function(x){s+=x.dur;tipos[x.tipo]=1;});tipos=Object.keys(tipos);
    var ab=!!q||!!_radAberta[n]||_radPl.length===1,on=fora.indexOf(n)<0;
    return '<section class="rdx-lista'+(on?'':' off')+(on&&!som?' mudo':'')+'"><div class="rdx-cab"><label class="rdx-ch"><input type="checkbox" '+(on?'checked ':'')+'onchange="radLiga('+i+',this.checked)"><span>'+(on?som?'No ar':'Sem som':'Fora')+'</span></label>'+
      '<button class="rdx-tit" aria-expanded="'+ab+'" onclick="radAbre('+i+')"><b>'+radEsc(n||'Músicas avulsas')+'</b><small>'+it.length+(it.length>1?' arquivos':' arquivo')+' · '+radTempo(s)+'</small>'+(pr||!sabe?'':'<small class="rdx-som'+(sem?' falta':'')+'">'+(sem?(som?som+' com som · ':'')+(ult&&sem>ult?'faltam enviar as '+ult+' mais novas':sem>1?'faltam enviar '+sem:'falta enviar 1'):it.length>1?'Todas com som':'Com som')+'</small>')+'</button>'+
      (q||_radPl.length===1?'':'<button class="btn bs bsm rdx-abre" onclick="radAbre('+i+')">'+(ab?'Fechar':'Abrir a pasta')+'</button>')+
      (pr?'':'<select aria-label="O que é esta playlist" onchange="radTipoPl('+i+',this.value)">'+(tipos.length>1?'<option value="" selected disabled>Vários tipos</option>':'')+radTipos(tipos.length>1?'':tipos[0])+'</select>'+
      '<button class="btn bd bsm" onclick="radApagaPl('+i+')">Apagar playlist</button>')+'</div>'+
      (ab?'<div class="rdx-its">'+ach.map(function(x){
        if(pr)return '<div class="rdx-it"><button class="rdx-pl" data-ts="'+x.ts+'" data-url="'+radEsc(x.url)+'" aria-label="Tocar na rádio" onclick="radToca('+x.ts+')"></button><span class="rdx-nm">'+radEsc(x.nome)+'</span><span class="rdx-dur">'+radTempo(x.dur)+'</span></div>';
        return '<div class="rdx-it"><button class="rdx-pl" data-ts="'+x.ts+'" data-url="'+radEsc(x.url)+'" aria-label="Tocar na rádio" onclick="radToca('+x.ts+')"></button><input value="'+radEsc(x.nome)+'" aria-label="Nome" onchange="radNome('+x.ts+',this.value)">'+
          (OBPCRadio.muda(x)?'<b class="rdx-mudo">Falta enviar</b>':'')+'<span class="rdx-dur">'+radTempo(x.dur)+'</span><select aria-label="Tipo" onchange="radTipo('+x.ts+',this.value)">'+radTipos(x.tipo)+'</select>'+
          (k.mist?'':'<button class="rdx-mv" aria-label="Subir" onclick="radMove('+x.ts+',-1)">&#8593;</button><button class="rdx-mv" aria-label="Descer" onclick="radMove('+x.ts+',1)">&#8595;</button>')+
          '<button class="btn bd bsm rdx-tira" onclick="radFora('+x.ts+',true)">Tirar da rádio</button></div>';
      }).join('')+'</div>':'')+'</section>';
  }).join('')+radTiradas(foraT,q)||(q?'<p class="rdx-nada">Nada encontrado com esse nome.</p>':'');
  perto.some(function(x){var e=c.querySelector('.rdx-it>[data-ts="'+x[0]+'"]');if(!e)return false;scrollBy({top:e.parentNode.getBoundingClientRect().top-x[1],behavior:'instant'});return true;});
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
    novo=Object.assign({em:t,id:'m'+t.toString(36)+Math.random().toString(36).slice(2,5),t:t,fim:t},OBPCRadio.so(m,t)!=null?{so:m.so}:{},novo);
    if(novo.so===null)delete novo.so;
    var r=await DB.s('radio_mando',novo);if(r)showToast(ok);radNoAr();radSoTela(radLista());return !!r;
  }catch(e){showToast('Não deu certo: '+(e&&e.message||'veja a internet')+'.');return false;}
  finally{_radMandando=false;document.getElementById('rad-mesa').classList.remove('mandando');}
}
/* em que ponto a programação está, sem contar o que entrou por cima */
function radPonto(t,m){return OBPCRadio.ponto(m,t);}
function radJunta(m){return OBPCRadio.junta(radCfg(),m);}
/* depois do que entrou pela tecla, a música volta de onde parou. Se ali havia outra vinheta (ou o louvor já estava acabando), vai direto para o louvor seguinte: nunca duas seguidas (31/12/2026) */
function radVolta(t,m){
  var p=radPonto(t,m),c=radJunta(m),a=OBPCRadio.agora(radLista(),c,p);
  return a&&(['vinheta','anuncio','hora','aniv'].indexOf(a.item.tipo)>=0||a.item.dur-a.pos<25)?OBPCRadio.comeco(radLista(),c,p,true):p;
}
/* põe um item no ar já. Recado curto: depois a música continua de onde parou. Louvor ou palavra: depois vem o seguinte */
/* doComeco: a lista acabou de mudar, então a música de antes já não é a mesma: depois vem outra, do começo */
function radPoe(item,ok,doComeco){return radComando(function(t,m){
  var p=radPonto(t,m),curto=['hora','vinheta','anuncio','gravacao','devocional','aniv'].indexOf(item.tipo)>=0;
  return {item:item,fim:t+Math.round(item.dur*1000),volta:curto&&!doComeco?radVolta(t,m):OBPCRadio.comeco(radLista(),radJunta(m),p)};
},ok);}
async function radHoraJa(comTempo){
  if(OBPCAoVivo.falando()||msGravar()){if(!OBPCAoVivo.aberto())return pgToca({tipo:'hora'});try{var v=await OBPCVoz.monta(OBPCRadio.hora(),comTempo);pgToca({url:URL.createObjectURL(v.blob),nome:comTempo?'Hora certa e tempo':'Hora certa',tipo:'hora'});}catch(e){showToast('Não consegui montar a hora certa. Veja a internet.');}return;}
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
/* escolher uma playlist cala todas as outras: pergunta antes, para um toque sem querer não mudar a rádio (31/12/2026) */
function radSoPede(s){
  var n=_radSoNomes[+s.value];if(s.value==='-1')return radSo(null);
  if(confirm('Tocar SÓ a playlist "'+(n||'Músicas avulsas')+'"?\n\nAs outras playlists e os sermões ficam de fora até a meia-noite.'))radSo(n);else radSoTela(radLista());
}
/* teclas das vinhetas e anúncios na mesa: um toque e sai na rádio. Nome curto: "vinheta-7-endereco" vira "Endereço" */
function radVinNome(n){n=n.replace(/^vinheta[\s\-_]*\d*[\s\-_]*/i,'').replace(/[\-_]+/g,' ').replace(/\s*\(\d+\)$/,'').replace(/endereco/i,'endereço').replace(/horario/i,'horário').replace(/\bradio\b/i,'rádio').trim()||n;return n.charAt(0).toUpperCase()+n.slice(1);}
function radVinTela(l){
  var c=document.getElementById('rad-vin'),ja={};if(!c)return;
  var h=radProntas().concat(l).filter(function(x){
    if(x.tipo!=='vinheta'&&x.tipo!=='anuncio'||x.off&&!OBPCRadio.grava(x)||/^radio-musicas\/antigas\/.*campanha/.test(x.url))return false; /* as da campanha sem o endereço não têm tecla (pedido do Pastor, 31/12/2026) */
    var k=x.nome.toLowerCase().replace(/\s*\(\d+\)$/,'')+'|'+Math.round(x.dur);return ja[k]?false:ja[k]=true;
  }),pares={},nomes=[];
  /* a mesma vinheta em voz de homem e de mulher: uma tecla só, e a voz troca a cada toque (pedido do Pastor, 31/12/2026) */
  h.forEach(function(x){var n=radVinNome(x.nome).replace(/, voz de (homem|mulher)$/,'').replace(/, relâmpago$/,'');if(!pares[n]){pares[n]=[];nomes.push(n);}pares[n].push(x);});
  _radVinPar=nomes.map(function(n){return pares[n];});
  h=nomes.map(function(n,i){return '<button class="btn bs rdx-pl2" data-url="'+radEsc(pares[n].map(function(x){return x.url;}).join('|'))+'" onclick="radVinVai('+i+')">'+radEsc(n)+'</button>';}).join('');
  if(c._h!==h){c.innerHTML=h;c._h=h;}
}
var _radVinPar=[];
function radVinVai(i){
  var p=_radVinPar[i],k,n;if(!p)return;
  if(p.length<2)return radToca(p[0].ts);
  if(!OBPCAoVivo.falando()&&!msGravar()&&p.some(function(x){return x.url===_radNoArUrl;}))return radPula(); /* tocar de novo enquanto está no ar: para */
  k='vin-'+p[0].ts;n=((+radLembra(k)||0)+1)%p.length;radLembra(k,String(n));return radToca(p[n].ts);
}
var _radSoNomes=[];
function radSoTela(l){
  var s=document.getElementById('rad-so');if(!s||s===document.activeElement&&_radMandando)return;
  var m=radMando();_radSoNomes=radListas(l.filter(function(x){return x.tipo!=='vinheta'&&x.tipo!=='anuncio'&&!OBPCRadio.grava(x);})); /* sempre as mesmas: com as gravações a lista mudava de posição e o toque caía na playlist vizinha */
  var i=OBPCRadio.so(m)!=null?_radSoNomes.indexOf(m.so):-1,v=document.getElementById('rad-so-volta');v.hidden=i<0;v.style.setProperty('display',i<0?'none':'inline-flex','important');s.classList.toggle('so-um',i>=0);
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
  var ja={},q=radSemAcento(_radNvBusca).trim(),l=radLista().filter(function(x){return x.tipo!=='vinheta'&&x.tipo!=='anuncio'&&!OBPCRadio.muda(x)&&!x.off&&!OBPCRadio.grava(x)&&(ja[x.url]?false:ja[x.url]=true)&&(!q||radSemAcento(x.nome+' '+(x.lista||'')).indexOf(q)>=0);});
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
/* modo: '' parado | 'vivo' no ar */
function radMesa(modo,seg){
  var m=document.getElementById('rad-mesa');m.classList.toggle('vivo',modo==='vivo');
  
  document.getElementById('rad-cron').textContent=radCron(seg||0);if(!modo)radNivel(0);
}
function radCron(s){s=Math.floor(s);return ('0'+Math.floor(s/60)).slice(-2)+':'+('0'+s%60).slice(-2);}
/* aviso pequeno, só na hora do clique; curto = some em 3 s */
var _radStT;function radSt(t,curto){var e=document.getElementById('rad-vivo-st');e.textContent=t;clearTimeout(_radStT);if(curto)_radStT=setTimeout(function(){e.textContent='';},3000);}
function radMicErro(e,q){return e&&e.name==='NotAllowedError'?'O microfone está bloqueado. Libere o microfone para este site e tente de novo.':e&&e.name==='NotFoundError'?'Não achei microfone neste aparelho. Ligue um microfone e tente de novo.':q+(e&&e.message||'erro')+'.';}
/* comando de sair: quem ouve para na hora, sem esperar o som que já tinha chegado */
/* se ele chegou a falar, entra uma vinheta relâmpago e depois a programação volta sozinha (pedido do Pastor, 29/12/2026) */
var _radUltRel='';
function radCorta(id){
  var m=Object.assign({},radMando()),t=OBPCRadio.hora(),falou=m.vivo===id,v=falou?radProntas().filter(function(x){return x.curta&&!OBPCRadio.muda(x)&&x.url!==_radUltRel;}):[];delete m.vivo;delete m.prog;delete m.suave;
  Object.assign(m,{em:t,id:'s'+t.toString(36),corta:id},m.volta?{}:{t:t,fim:t});
  if(v.length){v=v[Math.floor(Math.random()*v.length)];_radUltRel=v.url;Object.assign(m,{volta:radVolta(t,radMando()),t:t,fim:t+Math.round(v.dur*1000),item:{url:v.url,nome:v.nome,tipo:'vinheta',dur:v.dur}});}
  return m;
}
/* fim do devocional: ninguém é cortado. Quem ouve está uns 5 s atrás: escuta a despedida até o fim, passa a vinheta e a programação volta */
function radCalmo(id){var m=radCorta(id);delete m.corta;if(m.item){m.t+=5000;m.fim+=5000;}return m;}
var _radIdAr=''; /* a transmissão deste painel; ao fechar a aba o radio-aovivo.js já esqueceu dela */
window.addEventListener('pagehide',function(){var id=_radIdAr;_radIdAr='';if(id)try{fetch(FB+'/radio_mando.json',{method:'PUT',body:JSON.stringify(radCorta(id)),keepalive:true});}catch(e){}});
/* ---- FORA DO AR (esquerda, vermelho) e NO AR (direita, verde): fica aceso o que vale agora.
   Cada botão faz sempre a mesma coisa, então clicar duas vezes não muda nada. Pedido do Pastor, 26/12/2026 ---- */
var _radFora='',_radOutro='';
function radLuzes(e){ /* 'fora' | 'liga' | 'vivo' */
  document.getElementById('rad-fora').classList.toggle('on',e==='fora');
  var v=document.getElementById('rad-vivo');v.classList.toggle('on',e==='vivo');v.classList.toggle('liga',e==='liga');
  document.getElementById('rad-vivo-t').textContent=e==='liga'?'LIGANDO':'NO AR';
}
/* outro aparelho falando também acende o NO AR; clicar em NO AR aqui assume sem perguntar */
function radConfere(){
  if(OBPCAoVivo.falando())return Promise.resolve();
  return OBPCAoVivo.estado().then(function(i){
    if(OBPCAoVivo.falando())return;
    var no=!!i&&!i.fim&&i.id!==_radFora&&OBPCRadio.hora()-i.t<9000;_radOutro=no?i.id:'';radLuzes(no?'vivo':'fora');
  },function(){});
}
(function gira(){setTimeout(function(){(document.hidden?Promise.resolve():radConfere()).then(gira,gira);},2000);})();
radConfere();
function radSai(){
  if(!OBPCAoVivo.falando()&&_radOutro){_radFora=_radOutro;DB.s('radio_mando',radCorta(_radOutro));_radOutro='';}
  OBPCAoVivo.sairTodos();radFundo('');radLuzes('fora');radSt('Fora do ar',1);
}
function radVivo(){
  if(OBPCAoVivo.falando())return;
  if(!radCfg().paga&&mcFalta(radVivo))return; /* radio-confere.js */
  if(_radTeste){radSt('Espere o teste do microfone acabar.');return;}
  if(radCfg().paga){radSt('O site está na rádio paga. Mude para a gratuita antes de falar.');return;}
  radOuvPara();if(_radGrvOuve){radGrvPara();rndRad();}
  prFundo();
  function solta(){_radIdAr='';dvSaiu();pgQuer(null);pgSaiu();msVoz();_dbEnvios--;radMesa('');radLuzes('fora');radFundo('');radMicMostra('');}
  _dbEnvios++;radLuzes('liga');radSt('Ligando o microfone');
  OBPCAoVivo.falar(function(s){
    if(s.semFundo){radFundo('');radSt('Sem fundo: '+s.semFundo+'.',1);return;}
    if(s.ar!==undefined)pgBate();
    if(s.comecou){_radIdAr=s.comecou;var m=radMando()||{},t=OBPCRadio.hora();DB.s('radio_mando',Object.assign({},m,{em:t,id:s.comecou,vivo:s.comecou,corta:null,suave:_dv?1:null,prog:pgVisor()},m.volta?{}:{t:t,fim:t}));radLuzes('vivo');radSt('No ar',1);if(!dvLigou()&&!pgQuerVai())prComecou();return;} /* avisa o site na hora */
    if(s.fim){
      if(s.id){_radFora=s.id;DB.s('radio_mando',_dvCalmo?radCalmo(s.id):radCorta(s.id));}
      var foi=_dvCalmo;solta();radSt(s.motivo||'Fora do ar',!s.motivo);
      if(s.blob&&!foi)radOuvGuarda(s.blob); /* o devocional já foi guardado inteiro */
      return;
    }
    if(s.mic)radMicMostra(s.mic);radMesa(s.ar?'vivo':'',s.seg);radNivel(s.nivel);msVoz(s.mudo?undefined:s.agora,s.alto);if(s.atraso>3)radSt('Internet fraca: a voz está atrasando.',1);else if(s.seg>5&&!s.mudo&&(s.bruto||0)<.003)radSt('Não estou ouvindo a sua voz. Confira o microfone.',1);
  }).catch(function(e){solta();radSt(radMicErro(e,'Não deu para entrar: '));});
}
/* ---- ouvir depois o que foi ao ar: as 5 últimas locuções ficam só neste aparelho (não vão para a rádio nem para a nuvem) ---- */
var _radLoc=[],RAD_LOC=5;
function radLocBanco(f){return new Promise(function(ok,erro){
  var r=indexedDB.open('obpc_locucoes',1);r.onupgradeneeded=function(){r.result.createObjectStore('l',{keyPath:'ts'});};r.onerror=function(){erro(r.error);};
  r.onsuccess=function(){var t=r.result.transaction('l','readwrite'),q=f(t.objectStore('l'));t.oncomplete=function(){r.result.close();ok(q&&q.result);};t.onerror=t.onabort=function(){r.result.close();erro(t.error);};};
});}
function radOuvGuarda(blob){
  if(blob.size<20000)return; /* menos de 2 segundos */
  var x={ts:Date.now(),blob:blob};_radLoc.unshift(x);var fora=_radLoc.splice(RAD_LOC);radOuvLista();
  radLocBanco(function(b){fora.forEach(function(y){b.delete(y.ts);});b.put(x);}).catch(function(e){console.warn('rádio: a locução fica só até fechar a página',e);});
}
function radOuvLista(){
  document.getElementById('rad-ouv').hidden=!_radLoc.length;
  document.getElementById('rad-ouv-qual').innerHTML=_radLoc.map(function(x,i){var d=new Date(x.ts);return '<option value="'+i+'">'+(i?'':'Última: ')+d.toLocaleDateString('pt-BR').slice(0,5)+' às '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' ('+radTempo(x.blob.size/10000)+')</option>';}).join(''); /* 80 kbps = 10 mil bytes por segundo */
  radOuvPara();
}
function radOuvPara(){var a=document.getElementById('rad-ouv-som');a.pause();a.hidden=true;if(a._u){URL.revokeObjectURL(a._u);a._u='';a.removeAttribute('src');}document.getElementById('rad-ouv-bt').textContent='Ouvir';var x=_radLoc[+document.getElementById('rad-ouv-qual').value],b=document.getElementById('rad-ouv-poe');if(!b.disabled)b.textContent=x&&x.foi?'Já está na pasta':'Guardar em Minhas gravações';}
/* toca só aqui no painel */
function radOuvToca(){
  var a=document.getElementById('rad-ouv-som'),x=_radLoc[+document.getElementById('rad-ouv-qual').value];if(!x)return;
  if(OBPCAoVivo.falando()){radSt('Saia do ar para ouvir.',1);return;}
  if(!a.hidden){radOuvPara();return;}
  a.src=a._u=URL.createObjectURL(x.blob);a.hidden=false;document.getElementById('rad-ouv-bt').textContent='Parar';a.play().catch(function(){});
}
radLocBanco(function(b){return b.getAll();}).then(function(l){_radLoc=_radLoc.concat((l||[]).filter(function(x){return !x.g&&!x.dv&&!x.mx;}).reverse()).slice(0,RAD_LOC);radOuvLista();}).catch(function(){});
/* ---- fundo musical da locução: um toque liga, outro desliga; FORA DO AR sempre desliga ---- */
function radFundo(nome){
  if(nome&&nome===OBPCAoVivo.ajuste.fundo)nome='';
  document.querySelectorAll('.rdx-fun button').forEach(function(b){var sim=!!nome&&b.dataset.f===nome;b.classList.toggle('on',sim);b.setAttribute('aria-pressed',sim);});var fs=document.getElementById('un-fundo');if(fs)fs.value=nome||'';
  OBPCAoVivo.fundo(nome).catch(function(e){radFundo('');radSt('Sem fundo: '+e.message+'.',1);});
}
function radFundoVol(v){radLembra('fundovol2',v);document.querySelectorAll('select[data-fvol]').forEach(function(s){s.value=v;});OBPCAoVivo.volume(v);}
(function(){var v=radLembra('fundovol2')||'medio';radFundoVol(v);OBPCAoVivo.fone(radLembra('fone')!=='0');})();
/* ---- microfone: escolher, reconhecer o que foi plugado, testar ---- */
var _radMics=null,_radMicUso='',_radMicFalta='';
/* diz com todas as letras qual microfone vale */
function radMicMostra(uso){
  if(uso!==undefined)_radMicUso=radMicNome(uso||'');
  var s=document.getElementById('rad-mic'),o=s.options[s.selectedIndex],e=document.getElementById('rad-mic-uso'),n=_radMicUso||(s.value&&o?o.text:''),outro=!!(_radMicUso&&s.value&&o&&o.text!==_radMicUso),t=outro?'Atenção: o computador abriu outro microfone. ':_radMicFalta&&_radMicFalta!==n?'O microfone "'+_radMicFalta+'" não está ligado no computador. ':'';
  t+=n?(_radMicUso?'Microfone em uso: ':'Microfone escolhido: ')+n:'Escolha o seu microfone na lista: o painel lembra dele.';
  e.classList.toggle('ruim',outro||!!_radMicFalta&&_radMicFalta!==n);if(outro&&radMicMostra.ja!==_radMicUso){radMicMostra.ja=_radMicUso;showToast('Atenção: abriu outro microfone, "'+_radMicUso+'".');}if(!_radMicUso)radMicMostra.ja='';if(e.textContent!==t)e.textContent=t;
  document.getElementById('ms-mic-n').textContent=n;
}
function radLembra(k,v){try{if(v===undefined)return localStorage.getItem('obpcrad_'+k)||'';localStorage.setItem('obpcrad_'+k,v);}catch(e){}return '';}
function radMicNome(t){return t.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i,'');}
async function radMics(){
  var s=document.getElementById('rad-mic');if(!s||!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return;
  var l=(await navigator.mediaDevices.enumerateDevices()).filter(function(d){return d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='communications'&&d.deviceId!=='default';});
  var nomes=l.length&&l[0].label,rad=nomes&&l.find(function(d){return /r[áa]dio/i.test(d.label);}),tr=radLembra('mictrava');
  if(rad&&!tr)radLembra('mictrava',tr=radMicNome(rad.label)); /* achou o MICROFONE DA RÁDIO uma vez: fica travado nele */
  if(tr&&!_radMicOutro){ /* travado: não troca por outro, nem quando pluga um novo */
    var t=l.find(function(d){return radMicNome(d.label)===tr;});if(nomes)_radMics=l.map(function(d){return d.deviceId;});
    _radMicFalta=nomes&&!t?tr:'';OBPCAoVivo.ajuste.trava=tr;radMicPoe(s,l,t?t.deviceId:nomes?'falta':'',tr);return;
  }
  OBPCAoVivo.ajuste.trava=!tr;
  if(_radMics&&l.length&&l[0].label){ /* plugou um novo com o painel aberto: passa a usar ele */
    var novo=l.find(function(d){return _radMics.indexOf(d.deviceId)<0;});
    if(novo){radLembra('mic',novo.deviceId);showToast('Microfone novo: '+radMicNome(novo.label)+'. Clique em Testar.');}
  }
  if(l.length&&l[0].label)_radMics=l.map(function(d){return d.deviceId;});
  var q=radLembra('mic'),quer=radLembra('micnome');_radMicFalta='';
  if(!l.some(function(d){return d.deviceId===q;})){var mesmo=quer&&l.find(function(d){return radMicNome(d.label)===quer;});if(!mesmo&&quer&&l.length&&l[0].label)_radMicFalta=quer;q=mesmo?mesmo.deviceId:'';if(mesmo)radLembra('mic',q);} /* o navegador trocou o código do mesmo microfone: vale o nome */
  if(!q){var pref=l.find(function(d){return /r[áa]dio/i.test(d.label);})||l.find(function(d){return /usb/i.test(d.label);});if(pref&&radLembra('mic')!=='padrao')q=pref.deviceId;} /* sem escolha feita: o "MICROFONE DA RÁDIO" ou outro de USB vem antes do embutido */
  radMicPoe(s,l,q,'');
}
function radMicPoe(s,l,q,tr){
  s.innerHTML=(tr&&q?'':'<option value="">O padrão do aparelho</option>')+(q==='falta'?'<option value="falta">'+radEsc(tr)+' (não está ligado)</option>':'')+l.filter(function(d){return d.label;}).map(function(d){return '<option value="'+radEsc(d.deviceId)+'">'+radEsc(radMicNome(d.label))+'</option>';}).join('');
  s.value=q;OBPCAoVivo.ajuste.mic=q;
  if(!_radMicUso)radMicMostra();
}
function radRuido(v){radLembra('ruido',v);OBPCAoVivo.ruido(+v);}
/* trocar o da rádio por outro só com o sim dele, e só até fechar o painel */
var _radMicOutro=false;
function radMicMuda(){
  var tr=radLembra('mictrava'),e=document.getElementById('rad-mic'),op=e.options[e.selectedIndex];
  if(tr&&op&&e.value!==OBPCAoVivo.ajuste.mic&&e.value!=='falta'){
    if(op.text===tr){_radMicOutro=false;OBPCAoVivo.ajuste.trava=tr;}
    else if(!_radMicOutro&&!confirm('Usar "'+op.text+'" no lugar do microfone da rádio, só desta vez?')){e.value=OBPCAoVivo.ajuste.mic;return;}
    else{_radMicOutro=true;OBPCAoVivo.ajuste.trava='';}
  }
  var m=document.getElementById('rad-mic').value,f=document.getElementById('rad-filtro').value;
  radLembra('mic',m||'padrao');radLembra('filtro',f);var o=document.getElementById('rad-mic');radLembra('micnome',m?o.options[o.selectedIndex].text:'');_radMicFalta='';radMicMostra('');OBPCAoVivo.ajuste.mic=m;OBPCAoVivo.ajuste.filtro=f;
}
(function(){
  var f=radLembra('filtro')||'radialista';document.getElementById('rad-filtro').value=f;OBPCAoVivo.ajuste.filtro=f;
  var r=radLembra('ruido')||'.95';document.getElementById('rad-ruido').value=r;OBPCAoVivo.ruido(+r);
  radMics().catch(function(){});try{navigator.mediaDevices.addEventListener('devicechange',function(){radMics().catch(function(){});});}catch(e){}
})();
/* grava uns segundos e toca só aqui no painel, para ele se ouvir. Nada vai para a rádio */
var _radTeste=false;
function radTesta(){
  if(OBPCAoVivo.gravando()||OBPCAoVivo.falando()||_radTeste)return;
  var a=document.getElementById('rad-teste-som'),bt=document.getElementById('rad-testa'),ult={},seg=7;a.pause();
  function solta(t){radMicMostra('');_radTeste=false;_dbEnvios--;bt.disabled=false;radMesa('');radSt(t);}
  _radTeste=true;_dbEnvios++;bt.disabled=true;radSt('Ligando o microfone. Toque em Permitir se o aparelho perguntar.');
  OBPCAoVivo.gravar(function(s){
    if(s.semFundo){radFundo('');return;}
    if(s.fim){
      var b=ult.bruto||0;
      if(b<.004){solta('Não ouvi nada. Escolha outro microfone na lista e teste de novo.');return;}
      solta(((ult.med||[]).filter(function(x){return x[2]>3;}).length>3?'O som já chega estourado do computador: abaixe o microfone no Windows. ':ult.ganho>=15.5?'Som muito baixo: fale a um palmo do microfone. ':'O microfone está bom. ')+'Ouça como fica na rádio.');
      if(a._u)URL.revokeObjectURL(a._u);a.src=a._u=URL.createObjectURL(s.blob);a.play().catch(function(){});
      return;
    }
    ult=s;if(s.mic)radMicMostra(s.mic);radNivel(s.nivel);document.getElementById('rad-cron').textContent=radCron(Math.max(0,seg-s.seg));radSt('Fale normalmente, a um palmo do microfone. Ninguém está ouvindo.');
    if(s.seg>=seg)OBPCAoVivo.pararGravacao();
  }).then(function(){return radMics();}).catch(function(e){solta(radMicErro(e,'Não deu para testar: '));});
}
/* ---- Minhas gravações: o que ele falou. Fica guardado fora da programação; cada uma tem o seu liga e desliga ---- */
var _radGrvNova=0;
function radOuvPoe(){
  var x=_radLoc[+document.getElementById('rad-ouv-qual').value],bt=document.getElementById('rad-ouv-poe');if(!x||bt.disabled)return;
  if(x.foi){radGrvVai(x.foi);return;}
  radOuvPara();return radGrvGuarda(x,bt);
}
async function radGrvGuarda(x,bt){
  var d=new Date(x.ts),feito=0,nome=x.nome||'Mensagem '+d.toLocaleDateString('pt-BR').slice(0,5)+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}).replace(':','h');
  _dbEnvios++;bt.disabled=true;
  try{
    if(x.blob.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB');
    var j=await radEnvia(x.blob,nome+'.mp3',function(p){bt.textContent='Guardando '+p+'%';});
    var dur=+j.duration||await radDuracao(x.blob);if(!dur)throw new Error('não consegui ler a duração');
    var l=radLista(),novo={ok:1,grav:1,off:1,url:j.secure_url,nome:nome,tipo:x.tipo||'gravacao',dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||x.blob.size)/10485.76)/100,ts:Date.now()};l.push(novo);
    if(!await DB.s('radio_lista',l))throw new Error('a internet não respondeu');
    x.foi=feito=novo.ts;if(!x.nome)radLocBanco(function(b){b.put(x);}).catch(function(){});
    rndRad();if(x.tipo==='devocional')dvVai();else if(x.tipo!=='vinheta')radGrvVai(novo.ts);
  }catch(e){showToast('Não guardou: '+(e&&e.message||'erro')+'. A gravação continua aqui, tente de novo.');}
  _dbEnvios--;bt.disabled=false;radOuvPara();return feito;
}
/* mostra a gravação na pasta, já com o título pronto para trocar */
function radGrvVai(ts){
  if(!_radGrvAb)radGrvAbre();
  var e=document.querySelector('#rad-grvs [data-g="'+ts+'"]');if(!e){showToast('Ela não está mais na pasta.');return;}
  e.scrollIntoView({block:'center',behavior:'smooth'});var i=e.querySelector('input');i.focus({preventScroll:true});i.select();
}
var _radGrvAb=false;
function radGrvAbre(){_radGrvAb=!_radGrvAb;if(!_radGrvAb&&_radGrvOuve)radGrvPara();radGrvTela(radLista());}
function radGrvTela(l){
  var c=document.getElementById('rad-grvs'),at=document.activeElement;if(at&&c.contains(at)&&at.tagName==='INPUT')return; /* está digitando o título */
  var g=l.filter(OBPCRadio.grava).sort(function(a,b){return b.ts-a.ts;}),som=document.getElementById('rad-grv-som');
  if(_radGrvOuve&&!g.some(function(x){return x.ts===_radGrvOuve;}))radGrvPara();
  var lig=g.filter(function(x){return !x.off;}).length;
  document.getElementById('rad-grv-qt').textContent=g.length?g.length+(g.length>1?' gravações':' gravação')+' · '+(lig?lig+' na programação':'nenhuma na programação'):'Nenhuma gravação ainda';
  c.hidden=!_radGrvAb;document.getElementById('rad-grv-tit').setAttribute('aria-expanded',_radGrvAb);document.getElementById('rad-grv-ab').textContent=_radGrvAb?'Fechar':'Abrir a pasta';
  var html=g.map(function(x){
    var d=new Date(x.ts),on=!x.off,mudo=OBPCRadio.muda(x);
    return '<div class="rdx-gv'+(on?' on':'')+'" data-g="'+x.ts+'"><label class="rdx-gt"><span>Título</span><input value="'+radEsc(x.nome)+'" maxlength="80" onchange="radGrvNome('+x.ts+',this.value)" onkeydown="if(event.key===\'Enter\')this.blur()"></label>'+
      '<small>'+d.toLocaleDateString('pt-BR')+' às '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+' · '+radTempo(x.dur)+'</small>'+
      '<div class="rdx-gb">'+(mudo?'<b class="rdx-mudo">Sem som</b>':'<button class="btn bs" data-o onclick="radGrvOuvir('+x.ts+')">'+(_radGrvOuve===x.ts?'Parar':'Ouvir')+'</button>'+
      '<button class="btn bs rdx-gl" aria-pressed="'+on+'" onclick="radGrvLiga('+x.ts+','+!on+')"><i></i>'+(on?'Na programação':'Fora da programação')+'</button><button class="btn bs" onclick="radToca('+x.ts+')">Tocar na rádio agora</button>'+(window.mxBotao?mxBotao(x):''))+
      '<select aria-label="Toca como" onchange="radTipo('+x.ts+',this.value)">'+[['gravacao','Mensagem'],['devocional','Devocional'],['anuncio','Anúncio'],['vinheta','Vinheta']].map(function(t){return '<option value="'+t[0]+'"'+(t[0]===x.tipo?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select>'+
      '<button class="rdx-x" onclick="radApaga('+x.ts+')">Excluir</button></div></div>';
  }).join('')||'<p class="rdx-nada">Ainda não há gravações. Depois de falar no ar, toque em "Guardar em Minhas gravações".</p>';
  if(c.dataset.h!==html){c.dataset.h=html;c.innerHTML=html;}
}
var _radGrvOuve=0;
function radGrvPara(){var a=document.getElementById('rad-grv-som');a.pause();a.removeAttribute('src');_radGrvOuve=0;}
/* toca só aqui no painel */
function radGrvOuvir(ts){
  var a=document.getElementById('rad-grv-som'),o=radAcha(ts),era=_radGrvOuve;radGrvPara();radOuvPara();
  if(o&&era!==ts){if(OBPCAoVivo.falando()||OBPCAoVivo.gravando())showToast(OBPCAoVivo.falando()?'Saia do ar para ouvir.':'Pare a gravação para ouvir.');else{_radGrvOuve=ts;a.src=o.x.url;a.play().catch(function(){});}}
  radGrvTela(radLista());dvLista(radLista());
}
document.getElementById('rad-grv-som').addEventListener('ended',function(){radGrvPara();radGrvTela(radLista());dvLista(radLista());});
/* título vazio não vale; o nome novo aparece no visor da rádio */
function radGrvNome(ts,n){var o=radAcha(ts);if(!o)return;n=radLimpa(n);if(!n||n===o.x.nome){setTimeout(function(){document.getElementById('rad-grvs').dataset.h=document.getElementById('dv-l').dataset.h='';radGrvTela(radLista());dvLista(radLista());},0);return;}radNome(ts,n);showToast('Título guardado.');}
async function radGrvLiga(ts,sim){
  var o=radAcha(ts);if(!o)return;o.x.off=sim?0:1;
  if(await radGrava(o.l))showToast(sim?'Entrou na programação. Toca entre os louvores.':'Saiu da programação.');
}
window.addEventListener('beforeunload',function(e){if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()||_rs){e.preventDefault();e.returnValue='';}});
/* visor: o que está tocando agora na programação */
/* a nuvem antiga parou: avisa e deixa enviar de novo */
var _radSabia=false;
function radNuvem(){OBPCRadio.confereNuvem(radLista()).then(function(mudou){var sabe=OBPCRadio.sabeNuvem(radLista());if(mudou||sabe!==_radSabia){_radSabia=sabe;rndRad();}var n=OBPCRadio.semNuvem()?radFalta(radLista()):0,e=document.getElementById('rad-nuvem');e.hidden=!n||!!_rs;
  if(n&&e.dataset.n!=n){e.dataset.n=n;e.textContent=(n>1?'Faltam enviar '+n+' músicas':'Falta enviar 1 música')+'. No computador, toque no botão e escolha a pasta Músicas. ';var b=document.createElement('button');b.className='btn bs rdx-so-pc';b.textContent='Enviar todas de uma vez';b.style.marginTop='.6rem';b.style.display='block';b.onclick=function(){document.getElementById('rad-tudo').click();};e.appendChild(b);}});}
radNuvem();setInterval(radNuvem,5000); /* a consulta de verdade é a cada 5 minutos */
function radNoAr(l){
  var n=OBPCRadio.noAr(l||radLista(),radCfg(),radMando(),OBPCRadio.hora()),e=document.getElementById('rad-noar');if(!e)return;
  var u=n&&!radCfg().paga?n.item.url:'';if(u!==_radNoArUrl){_radNoArUrl=u;radTocaUi();}
  e.textContent=radCfg().paga?'Rádio paga':n?n.item.nome:OBPCRadio.semNuvem()?'Sem músicas na nuvem':'Sem programação';
  document.getElementById('rad-prox').textContent=n&&n.prox?'A seguir: '+n.prox.nome:'';
  document.getElementById('rad-pos').style.width=n?Math.min(100,n.pos/n.item.dur*100)+'%':'0';
  document.getElementById('rad-relogio').textContent=new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
}
setInterval(function(){var a=document.getElementById('aba-rad');if(a&&a.classList.contains('on'))radNoAr();},1000);
