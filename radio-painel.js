/* Aba "Rádio da igreja" do painel: envia, grava, organiza e apaga o que toca na rádio própria.
   Usa do painel.html: DB, showToast, mappApagaCloud, _dbEnvios. Regras da programação: radio-propria.js. */
var RAD_TIPOS={musica:'Louvor',pregacao:'Pregação',vinheta:'Vinheta',gravacao:'Gravação'};
var RAD_MAX=100; /* MB por arquivo: limite do plano gratuito da nuvem */
var _radOcup=false;
function radLista(){return OBPCRadio.lista(DB.g('radio_lista'));}
function radCfg(){return DB.g('radio_cfg')||{};}
function radEsc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';';});}
function radTempo(s){s=Math.round(s||0);var h=Math.floor(s/3600),m=Math.floor(s/60)%60;return h?h+' h '+m+' min':m+':'+('0'+s%60).slice(-2);}
function radInfo(t){document.getElementById('rad-info').textContent=t;}

/* ---- deixar o arquivo leve: gasta menos da nuvem gratuita e da internet de quem ouve ---- */
function radDuracao(f){return new Promise(function(ok){var a=document.createElement('audio'),u=URL.createObjectURL(f),t;function fim(d){clearTimeout(t);URL.revokeObjectURL(u);a.removeAttribute('src');ok(isFinite(d)&&d>0?d:0);}t=setTimeout(function(){fim(0);},15000);a.preload='metadata';a.onloadedmetadata=function(){fim(a.duration);};a.onerror=function(){fim(0);};a.src=u;});}
/* volume médio de um áudio já aberto (uma amostra a cada 16) */
function radVolume(b){var c=b.getChannelData(0),s=0,n=0;for(var i=0;i<c.length;i+=16){s+=c[i]*c[i];n++;}return n?Math.sqrt(s/n):0;}
async function radLeve(f,tipo,dur,prog){
  var fala=tipo==='pregacao'||tipo==='gravacao',lim=fala?45*60:15*60; /* arquivo muito comprido não cabe na memória do aparelho */
  if(!dur||dur>lim||!window.Worker)return null;
  var AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!AC)return null;
  var taxa=fala?24000:44100,buf=await new AC(1,1,taxa).decodeAudioData(await f.arrayBuffer());
  var est=!fala&&buf.numberOfChannels>1,L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):null;
  var w=new Worker('radio-mp3-worker.js?v=2');
  try{
    var blob=await new Promise(function(ok,erro){
      var P=1152*200,i=0;
      function manda(){
        if(i>=L.length){w.postMessage({fim:1});return;}
        var e=L.slice(i,i+P),d=null;
        if(est)d=R.slice(i,i+P);else if(R)for(var k=0;k<e.length;k++)e[k]=(e[k]+R[i+k])/2;
        i+=P;w.postMessage({e:e,d:d});prog(Math.min(100,Math.round(i/L.length*100)));
      }
      w.onmessage=function(m){if(m.data.pronto)ok(m.data.pronto);else manda();};
      w.onerror=function(e){erro(e);};
      w.postMessage({inicio:1,canais:est?2:1,taxa:taxa,kbps:fala?48:112});manda();
    });
    /* confere o som: se a versão leve saiu muda ou muito mais baixa, vai o arquivo original */
    var volta=await new AC(1,1,8000).decodeAudioData(await blob.arrayBuffer());
    if(radVolume(volta)<radVolume(buf)*.4)throw new Error('a versão leve saiu sem som');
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
function radPasta(f){var p=(f.webkitRelativePath||'').split('/');return p.length>1?p[p.length-2].replace(/_+/g,' ').trim():'';}
/* já é leve? Então sobe direto, sem converter: é a parte mais demorada no celular */
function radPrecisaLeve(f,tipo,dur){
  if(/^video\//.test(f.type)||!/\.(mp3|m4a|aac)$/i.test(f.name))return true;
  var fala=tipo==='pregacao'||tipo==='gravacao';
  return dur>0&&f.size*8/dur/1000>(fala?80:200);
}
/* formato que nem todo celular toca (ogg, wma, vídeo...): a nuvem entrega em MP3 */
function radUrl(u){return /\.(mp3|m4a|aac)$/i.test(u)?u:u.replace(/\.[a-z0-9]+$/i,'')+'.mp3';}
/* no máximo n trabalhos ao mesmo tempo; os outros esperam a vez */
function radFila(n){var uso=0,esp=[];return async function(fn){
  if(uso>=n)await new Promise(function(ok){esp.push(ok);});else uso++;
  try{return await fn();}finally{if(esp.length)esp.shift()();else uso--;}
};}
var _radFalhas=[]; /* o que não entrou, para o botão "Tentar de novo" */
function radDeNovo(){var f=_radFalhas;_radFalhas=[];radSobe(f);}
function radEscolheu(inp,pasta){
  var fs=[].slice.call(inp.files||[]);inp.value='';
  if(pasta)fs=fs.filter(function(f){return RAD_AUDIO.test(f.name);}).sort(function(a,b){return a.webkitRelativePath.localeCompare(b.webkitRelativePath,'pt-BR',{numeric:true});});
  if(!fs.length){if(pasta)radInfo('Não achei músicas nessa pasta.');return;}
  return radSobe(fs);
}
async function radSobe(fs){
  if(!fs.length)return;
  if(_radOcup){showToast('Espere terminar o envio atual.');return;}
  var tipo=document.getElementById('rad-tipo').value,bt=document.getElementById('rad-bt'),barra=document.getElementById('rad-barra'),dn=document.getElementById('rad-denovo');
  var falhas=[],certo=0,repetidas=0,pct=fs.map(function(){return 0;}),faz={},vez={},ultima=0,salva=Promise.resolve(),visto={};
  _radOcup=true;_radFalhas=[];_dbEnvios++;bt.disabled=true;dn.style.display='none';barra.style.display='block';
  /* tela acesa: se o celular apaga a tela, o envio para */
  var trava=null,fim=false;
  function acende(){if(!document.hidden&&!fim)try{navigator.wakeLock.request('screen').then(function(l){if(fim)l.release();else trava=l;},function(){});}catch(e){}}
  acende();document.addEventListener('visibilitychange',acende);
  function mostra(){
    var s=0;pct.forEach(function(p){s+=p;});barra.firstChild.style.width=Math.round(s/fs.length)+'%';
    var a=Object.keys(faz).map(function(i){return faz[i];});
    radInfo((certo+repetidas+falhas.length)+' de '+fs.length+' prontas. '+(a.length?a.join(' · ')+'. ':'')+'Não feche esta página.');
  }
  /* dois envios ao mesmo tempo no celular e três no computador; converte um por vez (celular) ou dois */
  var cel=/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent),filaPrep=radFila(cel?1:2),filaEnvio=radFila(cel?2:3),filaTudo=radFila(cel?3:5);
  function guarda(i,item){ /* uma por vez e na ordem escolhida; se a internet cair no meio, o que já subiu fica */
    var p=salva.then(async function(){
      var l=radLista().filter(function(x){return !(OBPCRadio.muda(x)&&x.nome0===item.nome0);}),pos=l.length; /* a que estava sem som sai */
      for(var k=0;k<l.length;k++)if(vez[l[k].url]>i){pos=k;break;}
      item.ts=ultima=Math.max(Date.now(),ultima+1);vez[item.url]=i;l.splice(pos,0,item);
      if(!await DB.s('radio_lista',l)){
        await new Promise(function(ok){setTimeout(ok,4000);});
        if(!await DB.s('radio_lista',radLista()))throw new Error('subiu, mas não salvou na lista');
      }
    });
    salva=p.catch(function(){});return p;
  }
  async function uma(f,i){
    var nome=f.name.replace(/\.[^.]+$/,'').replace(/_+/g,' ').trim(),curto=nome.length>32?nome.slice(0,30)+'…':nome,lst=radPasta(f),chave=lst+'/'+nome;
    /* se parou no meio, é só escolher tudo de novo: o que já subiu é pulado */
    if(visto[chave]||radLista().some(function(x){return x.nome0===nome&&(x.lista||'')===lst&&!OBPCRadio.muda(x);})){repetidas++;pct[i]=100;mostra();return;}
    visto[chave]=1;
    try{
      if(/\.(zip|rar|7z)$/i.test(f.name))throw new Error('é um arquivo compactado: abra ele nos Downloads, toque em Extrair e envie as músicas');
      if(!/^audio\//.test(f.type)&&!RAD_AUDIO.test(f.name))throw new Error('não é música');
      if(!f.size)throw new Error('arquivo vazio: o download não terminou, baixe de novo');
      var dur=await radDuracao(f),leve=null;
      if(radPrecisaLeve(f,tipo,dur))await filaPrep(async function(){
        faz[i]='Preparando '+curto;mostra();
        try{leve=await radLeve(f,tipo,dur,function(p){pct[i]=p*.4;faz[i]='Preparando '+curto+' '+p+'%';mostra();});}catch(e){console.warn('rádio: não deu para deixar leve',e);}
        delete faz[i];
      });
      var corpo=f;if(leve&&(leve.blob.size<f.size||/^video\//.test(f.type))){corpo=leve.blob;dur=leve.dur;}
      if(corpo.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB');
      var base=pct[i],j=await filaEnvio(function(){
        faz[i]='Enviando '+curto;mostra();
        return radEnvia(corpo,corpo===f?f.name:nome+'.mp3',function(p){pct[i]=base+p*(100-base)/100*.98;faz[i]=p>=100?'Guardando '+curto:'Enviando '+curto+' '+p+'%';mostra();});
      });
      dur=+j.duration||dur;if(!dur)throw new Error('não consegui ler a duração');
      await guarda(i,{ok:1,url:radUrl(j.secure_url),nome:nome,nome0:nome,lista:lst,tipo:tipo,dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||corpo.size)/10485.76)/100});
      certo++;delete faz[i];pct[i]=100;mostra();rndRad();
    }catch(e){delete visto[chave];falhas.push({f:f,t:nome+' ('+(e&&e.name==='NotReadableError'?'o aparelho não deixou ler o arquivo':e&&e.message||'erro')+')'});delete faz[i];pct[i]=100;mostra();}
  }
  mostra();
  await Promise.all(fs.map(function(f,i){return filaTudo(function(){return uma(f,i);});}));
  fim=true;document.removeEventListener('visibilitychange',acende);try{trava.release();}catch(e){}
  _radOcup=false;_dbEnvios--;bt.disabled=false;barra.style.display='none';
  _radFalhas=falhas.map(function(x){return x.f;});dn.style.display=falhas.length?'':'none';
  radInfo((certo?certo+(certo>1?' arquivos entraram':' arquivo entrou')+' na rádio. ':'')+(repetidas?repetidas+(repetidas>1?' já estavam':' já estava')+' na rádio. ':'')+(falhas.length?'Não entrou: '+falhas.map(function(x){return x.t;}).join('; ')+'.':''));
  rndRad();
}
function radAcha(ts){var l=radLista();for(var i=0;i<l.length;i++)if(l[i].ts===ts)return {l:l,i:i,x:l[i]};return null;}
async function radGrava(l){rndRadCom(l);var r=await DB.s('radio_lista',l);rndRad();return r;}
function radTipo(ts,t){var o=radAcha(ts);if(!o)return;o.x.tipo=t;radGrava(o.l);}
function radNome(ts,n){var o=radAcha(ts);n=n.trim();if(!o||!n||n===o.x.nome)return;o.x.nome=n;radGrava(o.l);}
function radMove(ts,d){var o=radAcha(ts);if(!o)return;var j=o.i+d;if(j<0||j>=o.l.length)return;o.l[o.i]=o.l[j];o.l[j]=o.x;radGrava(o.l);}
async function radApaga(ts){
  var o=radAcha(ts);if(!o||!confirm('Tirar "'+o.x.nome+'" da rádio e apagar da nuvem?'))return;
  o.l.splice(o.i,1);
  if(await radGrava(o.l)){var f=await mappApagaCloud([o.x.url]);showToast(f.length?'Saiu da rádio, mas o arquivo ficou na nuvem.':'Apagada da rádio.');}
}
async function radSalvaCfg(){
  var c={misturar:document.getElementById('rad-mist').value==='1',cada:+document.getElementById('rad-cada').value||3,fora:[].concat(radCfg().fora||[]),paga:document.getElementById('rad-paga').value==='1'};
  return radGravaCfg(c);
}
async function radGravaCfg(c){
  if(await DB.s('radio_cfg',c))showToast('Programação salva.');rndRad();
}
function radListas(l){var n=[];l.forEach(function(x){var k=x.lista||'';if(n.indexOf(k)<0)n.push(k);});return n;}
function radLiga(i,sim){
  var nome=radListas(OBPCRadio.tudo(radLista()))[i],c=Object.assign({},radCfg()),f=[].concat(c.fora||[]).filter(function(x){return x!==nome;});
  if(!sim)f.push(nome);c.fora=f;radGravaCfg(c);
}
function rndRad(){rndRadCom(radLista());}
function rndRadCom(l){
  var c=document.getElementById('lista-rad');if(!c)return;
  var cfg=radCfg(),mist=cfg.misturar!==false,total=0,mb=0,t=OBPCRadio.tudo(l);t.forEach(function(x){total+=x.dur;mb+=+x.mb||0;});
  document.getElementById('rad-mist').value=mist?'1':'0';document.getElementById('rad-cada').value=String(cfg.cada||3);document.getElementById('rad-paga').value=cfg.paga?'1':'0';document.getElementById('rad-qual').textContent=cfg.paga?'O site está tocando a rádio paga.':'O site está tocando esta rádio.';
  document.getElementById('rad-total').textContent=t.length?t.length+(t.length>1?' arquivos':' arquivo')+' · '+radTempo(total)+' de programação · '+Math.round(mb)+' MB na nuvem':'Nenhuma música ainda.';
  var ls=radListas(t),fora=[].concat(cfg.fora||[]);
  document.getElementById('rad-listas').innerHTML=ls.length<2&&!ls[0]?'':ls.map(function(n,i){
    var it=t.filter(function(x){return (x.lista||'')===n;}),s=0;it.forEach(function(x){s+=x.dur;});
    return '<label class="rad-pl"><input type="checkbox" '+(fora.indexOf(n)<0?'checked ':'')+'onchange="radLiga('+i+',this.checked)"> <b>'+radEsc(n||'Músicas avulsas')+'</b> <span>'+it.length+' · '+radTempo(s)+'</span></label>';
  }).join('');
  radNoAr(l);
  c.innerHTML=l.map(function(x,i){
    return '<div class="card rad-item"><input value="'+radEsc(x.nome)+'" aria-label="Nome" onchange="radNome('+x.ts+',this.value)"><div class="rad-lin"><select aria-label="Tipo" onchange="radTipo('+x.ts+',this.value)">'+
      Object.keys(RAD_TIPOS).map(function(t){return '<option value="'+t+'"'+(t===x.tipo?' selected':'')+'>'+RAD_TIPOS[t]+'</option>';}).join('')+'</select><span>'+radTempo(x.dur)+(x.lista?' · '+radEsc(x.lista):'')+(OBPCRadio.muda(x)?' · <b>Sem som. Envie este arquivo de novo.</b>':'')+'</span>'+
      '<a class="btn bs bsm" href="'+radEsc(x.url)+'" target="_blank" rel="noopener">Ouvir</a>'+
      (mist?'':'<button class="btn bsm rad-mv" '+(i?'':'disabled ')+'onclick="radMove('+x.ts+',-1)">Subir</button><button class="btn bsm rad-mv" '+(i<l.length-1?'':'disabled ')+'onclick="radMove('+x.ts+',1)">Descer</button>')+
      '<button class="btn bd bsm" onclick="radApaga('+x.ts+')">Excluir</button></div></div>';
  }).join('');
}
/* ---- falar ao vivo (radio-aovivo.js) ---- */
function radVivo(){
  var bt=document.getElementById('rad-vivo'),st=document.getElementById('rad-vivo-st'),nv=document.getElementById('rad-nivel');
  if(OBPCAoVivo.falando()){if(confirm('Encerrar o ao vivo?'))OBPCAoVivo.parar();return;}
  function solta(t){_dbEnvios--;bt.textContent='Falar ao vivo';bt.classList.remove('bd');bt.classList.add('bs');nv.style.display='none';st.textContent=t;}
  if(!confirm('Entrar ao vivo na rádio agora? Quem estiver ouvindo vai escutar a sua voz.'))return;
  if(radCfg().paga){showToast('O site está na rádio paga. Mude para a gratuita antes de falar.');return;}
  if(!radLargaGravacao())return;
  _dbEnvios++;st.textContent='Ligando o microfone. Toque em Permitir se o aparelho perguntar.';
  OBPCAoVivo.falar(function(s){
    if(s.fim){solta((s.motivo?s.motivo+' ':'')+'Ao vivo encerrado. As músicas voltam sozinhas.');if(s.blob)radOuve(s.blob,'Ao vivo');return;}
    nv.firstChild.style.width=Math.min(100,Math.round(s.nivel*140))+'%';
    st.textContent=!s.ar?'Entrando no ar…':s.atraso>3?'Internet fraca: a voz está atrasando.':'NO AR há '+radTempo(s.seg)+'. Deixe esta tela aberta e acesa.';
  }).then(function(){bt.textContent='Encerrar o ao vivo';bt.classList.remove('bs');bt.classList.add('bd');nv.style.display='block';},function(e){
    solta(e&&e.name==='NotAllowedError'?'O microfone está bloqueado. Libere o microfone para este site e tente de novo.':'Não deu para entrar ao vivo: '+(e&&e.message||'erro')+'.');
  });
}
/* ---- gravar a voz e guardar ---- */
var _radGrv=null;
function radLargaGravacao(){if(!_radGrv)return true;if(!confirm('A última gravação ainda não foi guardada. Jogar fora?'))return false;radDescarta();return true;}
function radGravar(){
  var bt=document.getElementById('rad-grv'),st=document.getElementById('rad-vivo-st'),nv=document.getElementById('rad-nivel');
  if(OBPCAoVivo.gravando()){OBPCAoVivo.pararGravacao();return;}
  if(OBPCAoVivo.falando()){showToast('Encerre o ao vivo primeiro.');return;}
  if(!radLargaGravacao())return;
  function solta(t){_dbEnvios--;bt.textContent='Gravar mensagem';bt.classList.remove('bd');bt.classList.add('bs');nv.style.display='none';st.textContent=t;}
  _dbEnvios++;st.textContent='Ligando o microfone. Toque em Permitir se o aparelho perguntar.';
  OBPCAoVivo.gravar(function(s){
    if(s.fim){solta('Ouça, dê um nome e guarde.');radOuve(s.blob,'Mensagem');return;}
    nv.firstChild.style.width=Math.min(100,Math.round(s.nivel*140))+'%';st.textContent='Gravando: '+radTempo(s.seg)+'. Deixe esta tela aberta.';
  }).then(function(){bt.textContent='Parar a gravação';bt.classList.remove('bs');bt.classList.add('bd');nv.style.display='block';},function(e){
    solta(e&&e.name==='NotAllowedError'?'O microfone está bloqueado. Libere o microfone para este site e tente de novo.':'Não deu para gravar: '+(e&&e.message||'erro')+'.');
  });
}
function radOuve(blob,nome){
  var u=URL.createObjectURL(blob),d=new Date();_radGrv={blob:blob,url:u};
  document.getElementById('rad-grv-nome').value=nome+' '+d.toLocaleDateString('pt-BR').slice(0,5)+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}).replace(':','h');
  document.getElementById('rad-grv-som').src=u;var b=document.getElementById('rad-grv-baixa');b.href=u;b.download=document.getElementById('rad-grv-nome').value.replace(/[\/]/g,'-')+'.mp3';
  document.getElementById('rad-grv-cx').style.display='block';
}
function radDescarta(){if(!_radGrv)return;var a=document.getElementById('rad-grv-som');a.pause();a.removeAttribute('src');URL.revokeObjectURL(_radGrv.url);_radGrv=null;document.getElementById('rad-grv-cx').style.display='none';}
async function radGuarda(){
  if(!_radGrv||_radOcup)return;
  var nome=document.getElementById('rad-grv-nome').value.trim()||'Gravação',tipo=document.getElementById('rad-grv-tipo').value,bt=document.getElementById('rad-grv-ok'),st=document.getElementById('rad-vivo-st');
  _radOcup=true;_dbEnvios++;bt.disabled=true;
  try{
    if(_radGrv.blob.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB; toque em Baixar para não perder');
    var j=await radEnvia(_radGrv.blob,nome+'.mp3',function(p){st.textContent='Guardando '+p+'% (não feche esta página)';});
    var dur=+j.duration||await radDuracao(_radGrv.blob);if(!dur)throw new Error('não consegui ler a duração');
    var l=radLista();l.push({url:j.secure_url,nome:nome,nome0:nome,lista:'',tipo:tipo,dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||_radGrv.blob.size)/10485.76)/100,ts:Date.now()});
    if(!await DB.s('radio_lista',l))throw new Error('não salvou na lista');
    radDescarta();st.textContent='Guardada. Já faz parte da programação da rádio.';
  }catch(e){st.textContent='Não guardou: '+(e&&e.message||'erro')+'. A gravação continua aqui, tente de novo.';}
  _radOcup=false;_dbEnvios--;bt.disabled=false;rndRad();
}
window.addEventListener('beforeunload',function(e){if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()||_radGrv){e.preventDefault();e.returnValue='';}});
function radNoAr(l){var e=document.getElementById('rad-noar'),n=OBPCRadio.agora(l||radLista(),radCfg(),Date.now());if(e)e.textContent=n?'Tocando agora: '+n.item.nome:'';}
setInterval(function(){var a=document.getElementById('aba-rad');if(a&&a.classList.contains('on'))radNoAr();},5000);
