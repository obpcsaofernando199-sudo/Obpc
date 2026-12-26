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
/* pasta obpc_midia: é a que o apagador da nuvem pode limpar */
function radEnvia(blob,nome,prog){return new Promise(function(ok,erro){
  var x=new XMLHttpRequest(),fd=new FormData();
  fd.append('file',blob,nome);fd.append('upload_preset','obpc_media');fd.append('folder','obpc_midia/radio');
  x.open('POST','https://api.cloudinary.com/v1_1/dm0egn0ks/video/upload');x.timeout=1800000;
  x.upload.onprogress=function(e){if(e.lengthComputable)prog(Math.round(e.loaded/e.total*100));};
  x.onload=function(){var j={};try{j=JSON.parse(x.responseText);}catch(e){}if(j.secure_url)ok(j);else erro(new Error((j.error&&j.error.message)||'erro '+x.status));};
  x.onerror=function(){erro(new Error('sem internet'));};x.ontimeout=function(){erro(new Error('demorou demais'));};
  x.send(fd);
});}
var RAD_AUDIO=/\.(mp3|m4a|aac|wav|ogg|opus|flac|wma)$/i;
/* a pasta onde o arquivo está vira a playlist (igual na rádio paga) */
function radPasta(f){var p=(f.webkitRelativePath||'').split('/');return p.length>1?p[p.length-2].replace(/_+/g,' ').trim():'';}
async function radEscolheu(inp,pasta){
  var fs=[].slice.call(inp.files||[]);inp.value='';
  if(pasta)fs=fs.filter(function(f){return RAD_AUDIO.test(f.name);}).sort(function(a,b){return a.webkitRelativePath.localeCompare(b.webkitRelativePath,'pt-BR',{numeric:true});});
  if(!fs.length){if(pasta)radInfo('Não achei músicas nessa pasta.');return;}
  if(_radOcup){showToast('Espere terminar o envio atual.');return;}
  var tipo=document.getElementById('rad-tipo').value,bt=document.getElementById('rad-bt'),barra=document.getElementById('rad-barra'),falhas=[],certo=0,repetidas=0;
  _radOcup=true;_dbEnvios++;bt.disabled=true;barra.style.display='block';
  function anda(p){barra.firstChild.style.width=p+'%';}
  for(var i=0;i<fs.length;i++){
    var f=fs[i],nome=f.name.replace(/\.[^.]+$/,'').replace(/_+/g,' ').trim(),pre=(i+1)+' de '+fs.length+': '+nome,lst=radPasta(f);
    /* se parou no meio, é só escolher a mesma pasta: o que já subiu é pulado */
    if(lst&&radLista().some(function(x){return x.nome0===nome&&x.lista===lst&&!OBPCRadio.muda(x);})){repetidas++;continue;}
    try{
      if(!/^audio\//.test(f.type)&&!RAD_AUDIO.test(f.name))throw new Error('não é áudio');
      radInfo('Preparando '+pre+' (não feche esta página)');anda(0);
      var dur=await radDuracao(f),leve=null;
      try{leve=await radLeve(f,tipo,dur,anda);}catch(e){console.warn('rádio: não deu para deixar leve',e);}
      var corpo=f;if(leve&&leve.blob.size<f.size){corpo=leve.blob;dur=leve.dur;}
      if(corpo.size>RAD_MAX*1048576)throw new Error('passa de '+RAD_MAX+' MB');
      radInfo('Enviando '+pre+' (não feche esta página)');anda(0);
      var j=await radEnvia(corpo,corpo===f?f.name:nome+'.mp3',anda);
      dur=+j.duration||dur;if(!dur)throw new Error('não consegui ler a duração');
      var l=radLista().filter(function(x){return !(OBPCRadio.muda(x)&&x.nome0===nome);}); /* a que estava sem som sai */
      l.push({ok:1,url:j.secure_url,nome:nome,nome0:nome,lista:lst,tipo:tipo,dur:Math.round(dur*100)/100,mb:Math.round((j.bytes||corpo.size)/10485.76)/100,ts:Date.now()});
      /* salva uma por uma: se a internet cair no meio, o que já subiu fica */
      if(!await DB.s('radio_lista',l))throw new Error('não salvou na lista');
      certo++;rndRad();
    }catch(e){falhas.push(nome+' ('+(e&&e.message||'erro')+')');}
  }
  _radOcup=false;_dbEnvios--;bt.disabled=false;barra.style.display='none';
  radInfo((certo?certo+(certo>1?' arquivos entraram':' arquivo entrou')+' na rádio. ':'')+(repetidas?repetidas+' já estavam na rádio. ':'')+(falhas.length?'Não entrou: '+falhas.join('; ')+'.':''));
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
