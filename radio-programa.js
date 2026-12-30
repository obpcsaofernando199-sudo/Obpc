/* PROGRAMA AO VIVO: a mesa do apresentador (painel, Rádio da igreja). Pedido do Pastor, 29/12/2026.
   Nome do programa, pedidos dos ouvintes, próximos louvores e anotações, junto com o NO AR e o FORA DO AR.
   O louvor toca dentro da transmissão (OBPCAoVivo.toca): o microfone fecha sozinho e abre quando ele acaba.
   O nome que o ouvinte lê vai em radio_mando.prog = {p: programa, a: apresentador, m: o que está tocando}. */
var _pg={fila:[],fav:[],nome:'',quem:'',notas:'',seguida:false},_pgJa=null,_pgBusca='',_pgAchou=[];
try{Object.assign(_pg,JSON.parse(localStorage.getItem('obpcrad_programa')||'{}'));}catch(e){}
function pgGuarda(){try{localStorage.setItem('obpcrad_programa',JSON.stringify(_pg));}catch(e){}}
function pgE(id){return document.getElementById(id);}
function pgAbre(sim){
  if(!sim&&(_gvEst||OBPCAoVivo.gravando())){showToast('Pare a gravação primeiro.');return;}
  gvCala();rtRola(false);msPartes(sim);pgE('aba-rad').classList.toggle('prog',sim);pgE('pg-abre').textContent=sim?'Voltar ao painel da rádio':'Abrir a mesa de estúdio';pgE('rad-mesa').scrollIntoView({block:'start'});_pgPedT=0;pgTela();msTela();prTela();}

/* ---- o que o ouvinte lê ---- */
var _pgResto=null; /* vídeo que acabou aqui: o ouvinte está uns segundos atrás e ainda vê o fim */
function pgVisor(){return _dv?{p:'Devocional',a:'Pastor Sérgio Costa',m:'',yt:null}:{p:_pg.nome,a:_pg.quem,m:_pgJa&&_pgJa.visor||'',yt:_pgJa&&_pgJa.yt||(_pgResto&&Date.now()<_pgResto.ate?_pgResto.yt:null)};}
var _pgFio=Promise.resolve();
function pgAvisa(){
  _pgFio=_pgFio.then(function(){
    var m=radMando();if(!OBPCAoVivo.falando()||!m||m.vivo!==OBPCAoVivo.qual())return;
    var t=OBPCRadio.hora();return DB.s('radio_mando',Object.assign({},m,{em:t,id:'p'+t.toString(36),prog:pgVisor()}));
  }).catch(function(){});
}
function pgMuda(){
  _pg.nome=pgE('pg-nome').value.trim();_pg.quem=pgE('pg-quem').value.trim();_pg.notas=pgE('pg-notas').value;_pg.seguida=pgE('pg-seguida').checked;pgGuarda();
}
function pgMudaNome(){pgMuda();pgAvisa();}
function pgLimpo(n){return String(n||'').replace(/(\s*\(\d+\)|\s*-\s*c[oó]pia)+\s*$/i,'').trim();}

/* ---- tocar no meio do programa ---- */
/* pediu para tocar com o microfone fechado: em vez de botão apagado, um cartão com o NO AR ali mesmo. depois() roda quando toca */
var _pgQuer=null;
function pgQuer(x,depois){
  _pgQuer=x?{x:x,depois:depois}:null;var c=pgE('pg-quer');c.hidden=!x;if(!x)return;var g=msGravar();
  pgE('pg-quer-t').textContent=g?'Clique em GRAVAR primeiro':'Clique em NO AR primeiro';
  pgE('pg-quer-d').textContent=(g?'O louvor entra dentro da gravação: ':'Para os ouvintes ouvirem este louvor, a rádio precisa estar no ar com você: ')+pgLimpo(x.nome)+'.';
  pgE('pg-quer-s').textContent=g?'':'O som sai na página da rádio, no celular de quem ouve. Este painel não é o som da rádio.';
  pgE('pg-quer-ok').textContent=g?'GRAVAR e tocar':'NO AR e tocar';pgE('pg-quer-ok').disabled=false;pgE('pg-quer-ok').focus();
}
function pgQuerSim(){if(mcFalta(pgQuerSim))return;pgE('pg-quer-ok').disabled=true;pgE('pg-quer-ok').textContent='Ligando o microfone…';if(msGravar())gvGrava();else radVivo();setTimeout(function(){if(_pgQuer&&!OBPCAoVivo.falando()&&_gvEst!=='liga'&&!OBPCAoVivo.gravando())pgQuer(null);},1500);}
function pgQuerVai(){var q=_pgQuer;if(!q)return false;pgQuer(null);if(!pgToca(q.x))return false;if(q.depois)q.depois();return true;}
function pgToca(x,depois){
  if(_dv&&_dv.passo!=='fala'){showToast('Espere o devocional.');return false;}
  if(!OBPCAoVivo.aberto()&&!OBPCAoVivo.falando()&&!_gvEst&&x.url&&!(x.tipo==='youtube'&&msGravar())){pgQuer(x,depois);return false;}
  if(!OBPCAoVivo.aberto()){showToast(OBPCAoVivo.falando()||_gvEst==='liga'?'Espere o microfone abrir.':msGravar()?'Clique em GRAVAR primeiro.':'Clique em NO AR primeiro.');return false;}
  if(_gvEst==='pausa'){showToast('A gravação está em pausa.');return false;}
  if(x.tipo==='youtube'&&OBPCAoVivo.gravandoMesa()){showToast('O YouTube só toca ao vivo. Não pode ser gravado.');return false;}
  if(_pgJa&&_pgJa.x.tipo!=='youtube'&&x.tipo==='youtube')OBPCAoVivo.paraDeTocar();
  pgSolta();var nome=pgLimpo(x.nome)||'Louvor',curto=x.tipo==='vinheta'||x.tipo==='hora'||x.tipo==='anuncio',ja=_pgJa={x:x,nome:nome,curto:curto,visor:curto?'':nome+(x.de?' (pedido de '+x.de+')':''),pos:0,dur:0};
  OBPCAoVivo.mudo(true);
  if(x.tipo==='youtube'){pgYtToca(ja);pgTela();return true;} /* o aviso ao ouvinte vai quando o vídeo começar */
  OBPCAoVivo.toca(x.url,function(s){
    if(_pgJa!==ja)return;
    if(!s.fim){ja.pos=s.pos;ja.dur=s.dur;return;}
    if(s.erro)showToast('"'+nome+'" não abriu.');
    pgFim(!s.erro&&!curto);
  });
  pgTela();pgAvisa();return true;
}
/* esquece o que estava tocando (sem mexer no microfone) */
function pgSolta(){var j=_pgJa;_pgJa=null;if(j&&j.x.tipo==='youtube')pgYtFim();if(j&&/^blob:/.test(j.x.url))setTimeout(function(){URL.revokeObjectURL(j.x.url);},1500);}
function pgFim(segue){
  pgSolta();
  if(segue&&_pg.seguida&&_pg.fila.length&&pgProximo())return;
  OBPCAoVivo.mudo(false);pgTela();pgAvisa();
}
function pgPara(){_pgResto=null;OBPCAoVivo.paraDeTocar();pgFim(false);}
function pgSaiu(){_pgResto=null;pgSolta();pgTela();}
function pgMic(){
  if(_dv&&_dv.passo!=='fala')return;
  if(_pgJa&&_pgJa.x.tipo==='youtube')return pgPara(); /* no vídeo não dá para falar por cima: volta para a voz */
  OBPCAoVivo.mudo(!_pgMudo);pgBate();}

/* ---- louvor do YouTube: toca no tocador oficial, aqui e no aparelho de cada ouvinte (radio-youtube.js) ---- */
var _pgV=null,_pgVid='',_pgVOk=false,_pgFundo=null;
function pgYtSt(t,ruim){var e=pgE('pg-yt-st');e.textContent=t;e.classList.toggle('ruim',!!ruim);}
/* o tocador do painel: um só, serve para conferir o vídeo e para tocar */
function pgYtTocador(id){
  if(_pgV)return _pgV;
  pgE('pg-yt-v').innerHTML='<div></div>';
  return _pgV=OBPCYt.tocador(pgE('pg-yt-v').firstChild,id,{
    estado:function(n,p){
      var j=_pgJa&&_pgJa.x.tipo==='youtube'?_pgJa:null;
      if(!j){if(n===1){p.pauseVideo();pgYtPronto(p);}return;}
      if(n===1&&!j.yt){j.dur=p.getDuration()||0;j.yt={id:j.x.vid,t:Math.round(OBPCRadio.hora()-(p.getCurrentTime()||0)*1000),dur:Math.round(j.dur)};pgFavPoe(j.x);pgAvisa();}
      if(n===0&&j.yt){_pgResto={yt:j.yt,ate:Date.now()+(OBPCYt.ATRASO+4)*1000};setTimeout(pgAvisa,(OBPCYt.ATRASO+5)*1000);pgFim(true);}
    },
    erro:function(t){
      var j=_pgJa&&_pgJa.x.tipo==='youtube';_pgVOk=false;pgYtSt(t,1);pgE('pg-yt-ok').hidden=true;
      if(j){showToast(t);pgFim(false);}
    },
    preso:function(){pgYtSt('Clique no vídeo para ele tocar.',1);}
  }).catch(function(e){_pgV=null;pgE('pg-yt').hidden=true;pgYtSt(e.message,1);throw e;});
}
/* som do vídeo aqui no painel: cheio, porque o microfone está fechado e nada vaza. Lê a escolha guardada: durante o vídeo o fone do fundo fica desligado de propósito */
function pgYtSom(p){if(radLembra('fone')!=='0'){p.unMute();p.setVolume(100);}else p.mute();}
function pgYtLink(v){
  var id=OBPCYt.id(v);pgE('pg-yt-ok').hidden=true;
  if(!v.trim()){pgYtSt('');return;}
  if(!id){pgE('pg-yt').hidden=true;pgYtSt('Isto não é um link do YouTube. No vídeo, clique em Compartilhar e depois em Copiar.',1);return;}
  if(_pgJa&&_pgJa.x.tipo==='youtube'){pgYtSt('Espere o vídeo que está no ar acabar.',1);return;}
  pgE('pg-yt').hidden=false;pgYtSt('Conferindo o vídeo…');_pgVid=id;_pgVOk=false;
  pgYtTocador(id).then(function(p){if(_pgVid!==id||_pgJa&&_pgJa.x.tipo==='youtube')return;p.mute();p.loadVideoById(id);setTimeout(function(){if(_pgVid===id&&!_pgVOk&&!pgE('pg-yt-st').classList.contains('ruim'))pgYtPronto(p,1);},12000);},function(){}); /* toca um instante, mudo, só para saber se o YouTube deixa */
}
function pgYtPronto(p,duvida){
  if(_pgVOk||!_pgVid)return;_pgVOk=true;var t='';try{t=p.getVideoData().title||'';}catch(e){}
  pgE('pg-yt-nome').value=t;pgYtSt(duvida?'Não consegui conferir se este vídeo toca na rádio. Pode tentar.':t?'Este vídeo pode tocar na rádio.':'Pode tocar na rádio. Escreva o nome do louvor.',duvida);pgE('pg-yt-ok').hidden=false;pgTela();
}
function pgYtPoe(ja){
  var y={tipo:'youtube',url:'youtube:'+_pgVid,vid:_pgVid,nome:pgE('pg-yt-nome').value.trim()||'Louvor do YouTube',de:pgE('pg-yt-de').value.trim(),dur:0};_pgDe='';
  if(ja)return pgToca(y);
  _pg.fila.push(y);pgGuarda();pgFila();pgE('pg-yt-link').value='';pgE('pg-yt-de').value='';pgE('pg-yt-ok').hidden=true;pgYtSt('');showToast('Está nos próximos.');
}
function pgYtToca(ja){
  msVe('louvores');pgE('pg-yt').hidden=false;pgE('pg-yt-ok').hidden=true;pgYtSt('No ar. O som sai na página da rádio, uns 6 segundos depois.');
  /* quem não consegue ver o vídeo (celular com a tela apagada) ouve o fundo musical em vez de silêncio */
  _pgFundo=OBPCAoVivo.ajuste.fundo;OBPCAoVivo.fone(false);OBPCAoVivo.fundo(_pgFundo||'mensagem').catch(function(){});
  pgYtTocador(ja.x.vid).then(function(p){if(_pgJa!==ja)return;pgYtSom(p);p.loadVideoById(ja.x.vid);ja.p=p;setTimeout(function(){if(_pgJa===ja&&!ja.yt){showToast('O vídeo não começou.');pgFim(false);}},25000);},function(){if(_pgJa===ja)pgFim(false);});
}
function pgYtFim(){
  if(_pgV)_pgV.then(function(p){if(!_pgJa||_pgJa.x.tipo!=='youtube')p.stopVideo();},function(){});
  pgE('pg-yt').hidden=true;pgYtSt('');_pgVid='';
  if(_pgFundo!==null){OBPCAoVivo.fundo(_pgFundo).catch(function(){});_pgFundo=null;OBPCAoVivo.fone(radLembra('fone')!=='0');}
}
/* procurar: com a chave gratuita do Google (guardada só neste navegador) os vídeos aparecem aqui; sem ela, abre o YouTube já com o nome */
var _pgYtR=[];
async function pgYtBusca(){
  var q=pgE('pg-yt-busca').value.trim(),ch=radLembra('ytchave'),c=pgE('pg-yt-achou');
  if(!q){pgYtSt('Escreva o nome do louvor e clique de novo.',1);pgE('pg-yt-busca').focus();return;}
  if(!ch){window.open('https://www.youtube.com/results?search_query='+encodeURIComponent(q),'_blank','noopener');pgYtSt('No vídeo escolhido: Compartilhar, depois Copiar. Volte aqui e clique em Colar o link.');return;}
  pgYtSt('Procurando…');c.innerHTML='';
  try{
    var A='https://www.googleapis.com/youtube/v3/',pede=async function(u){var r=await fetch(A+u+'&key='+encodeURIComponent(ch)),j=await r.json().catch(function(){return {};});if(!r.ok){var m=(((j.error||{}).errors||[])[0]||{}).reason||'';throw new Error(/quota|rateLimit/i.test(m)?'As buscas de hoje acabaram. Cole o link do vídeo.':r.status===400||r.status===403?'O Google não aceitou a chave da busca.':'O YouTube não respondeu.');}return j;};
    var j=await pede('search?part=snippet&type=video&videoEmbeddable=true&videoSyndicated=true&safeSearch=strict&regionCode=BR&relevanceLanguage=pt&maxResults=8&q='+encodeURIComponent(q));
    var ids=(j.items||[]).map(function(x){return x.id.videoId;}),d={};
    if(ids.length)((await pede('videos?part=contentDetails,snippet&id='+ids.join(','))).items||[]).forEach(function(x){var m=x.contentDetails.duration.match(/(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);d[x.id]={dur:(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0),s:x.snippet};});
    _pgYtR=ids.filter(function(i){return d[i];}).map(function(i){return {vid:i,nome:d[i].s.title,canal:d[i].s.channelTitle,dur:d[i].dur};});
    pgYtSt(_pgYtR.length?'':'O YouTube não achou nada com esse nome.',1);pgYtLista();
  }catch(e){pgYtSt(e.message,1);}
}
function pgYtItem(x,i,de){
  return '<div class="pg-yi"><img src="https://i.ytimg.com/vi/'+radEsc(x.vid)+'/mqdefault.jpg" alt="" width="128" height="72" loading="lazy"><span>'+radEsc(x.nome)+'<small>'+radEsc([x.canal,x.dur?radTempo(x.dur):''].filter(Boolean).join(' · '))+'</small></span><div class="pg-bt"><button class="btn bs" '+'onclick="pgYtVai('+de+','+i+',true)">Tocar agora</button><button class="btn bs" onclick="pgYtVai('+de+','+i+')">Pôr nos próximos</button>'+(de?'<button class="rdx-x" onclick="pgFavTira('+i+')">Tirar</button>':'')+'</div></div>';
}
function pgYtLista(){
  pgE('pg-yt-achou').innerHTML=_pgYtR.map(function(x,i){return pgYtItem(x,i,0);}).join('');
  var q=radSemAcento(pgE('pg-yt-busca').value).trim().split(/\s+/),f=_pg.fav.map(function(x,i){return pgYtItem(x,i,1);}).filter(function(h,i){var n=radSemAcento(_pg.fav[i].nome);return q.every(function(p){return n.indexOf(p)>=0;});});
  pgE('pg-fav').innerHTML=f.length?'<b>Vídeos já usados</b>'+f.slice(0,20).join(''):'';
}
function pgYtVai(de,i,ja){
  var x=(de?_pg.fav:_pgYtR)[i];if(!x)return;var y={tipo:'youtube',url:'youtube:'+x.vid,vid:x.vid,nome:x.nome,de:_pgDe,dur:x.dur||0};
  function foi(){_pgDe='';}
  if(ja){if(pgToca(y,foi))foi();return;}
  _pgDe='';_pg.fila.push(y);pgGuarda();pgFila();showToast('Está nos próximos.');
}
/* o que já tocou fica guardado neste navegador */
function pgFavPoe(x){_pg.fav=[{vid:x.vid,nome:x.nome,dur:x.dur||Math.round(_pgJa&&_pgJa.dur||0)}].concat(_pg.fav.filter(function(y){return y.vid!==x.vid;})).slice(0,200);pgGuarda();pgYtLista();}
function pgFavTira(i){_pg.fav.splice(i,1);pgGuarda();pgYtLista();}
/* pega o link copiado; depois da primeira autorização, pega sozinho quando ele volta do YouTube */
var _pgColou='';
async function pgYtCola(){
  try{var t=await navigator.clipboard.readText();}catch(e){pgYtSt('O navegador não deixou colar. Clique no campo do link e aperte Ctrl e V.',1);pgE('pg-yt-link').focus();return;}
  if(!OBPCYt.id(t)){pgYtSt('Ainda não há link do YouTube copiado. No vídeo: Compartilhar, depois Copiar.',1);return;}
  _pgColou=t;pgE('pg-yt-link').value=t;pgYtLink(t);
}
window.addEventListener('focus',function(){
  if(!pgE('aba-rad').classList.contains('prog')||!pgE('pg-hora').offsetParent||!navigator.permissions)return;
  navigator.permissions.query({name:'clipboard-read'}).then(function(p){return p.state==='granted'?navigator.clipboard.readText():'';}).then(function(t){if(t&&t!==_pgColou&&OBPCYt.id(t)){_pgColou=t;pgE('pg-yt-link').value=t;pgYtLink(t);}}).catch(function(){});
});
function pgYtChave(){
  var e=pgE('pg-yt-chave'),v=e.value.trim();if(!/^AIza[\w-]{30,}$/.test(v)){pgYtSt('Essa chave não parece certa. Ela começa com AIza.',1);return;}
  radLembra('ytchave',v);e.value='';pgE('pg-yt-liga').open=false;pgE('pg-yt-liga').hidden=true;pgYtSt('Busca ligada. Escreva o nome do louvor e clique em Procurar no YouTube.');
}
pgE('pg-yt-liga').hidden=!!radLembra('ytchave');

/* ---- pedidos dos ouvintes (radio-pedidos.js, no site) ---- */
var _pgPed=[],_pgDe='',_pgPedT=0,PG_PED='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc_aovivo';
function pgPedApaga(ids){var o={};ids.forEach(function(i){o['ped/'+i]=null;});return fetch(PG_PED+'.json',{method:'PATCH',body:JSON.stringify(o)}).catch(function(){});}
async function pgPedLe(){
  try{
    var r=await fetch(PG_PED+'/ped.json?orderBy=%22%24key%22&limitToLast=60&t='+Date.now(),{cache:'no-store'});if(!r.ok)return;var d=await r.json()||{},velhos=[],h=OBPCRadio.hora();
    var l=Object.keys(d).filter(function(i){if(!d[i]||!d[i].l||h-d[i].t>864e5){velhos.push(i);return false;}return true;}).map(function(i){var x=d[i];return {i:i,n:String(x.n||'').slice(0,20),l:String(x.l).slice(0,80),r:String(x.r||'').slice(0,140),k:+x.k||0,t:+x.t||h};}).sort(function(a,b){return a.t-b.t;});
    if(velhos.length)pgPedApaga(velhos);
    _pgPed=l.filter(function(x){return !_pgFeito[x.i];});pgPedTela();
  }catch(e){}
}
var _pgFeito={};
/* a música do pedido na rádio: a escolhida pelo ouvinte ou a que tem todas as palavras */
function pgPedAcha(x){
  var l=radLista().filter(function(y){return !y.off&&!OBPCRadio.muda(y)&&(y.tipo==='musica'||y.tipo==='pregacao');}),q=radSemAcento(x.l).split(/[^a-z0-9]+/).filter(function(p){return p.length>1;});
  return x.k&&l.find(function(y){return y.ts===x.k;})||q.length&&l.find(function(y){var n=radSemAcento(y.nome);return q.every(function(p){return n.indexOf(p)>=0;});})||null;
}
function pgPedTela(){
  var n=_pgPed.length,ar=OBPCAoVivo.aberto(),h=OBPCRadio.hora();
  if(!pgE('aba-rad').classList.contains('prog'))pgE('pg-abre').textContent='Abrir a mesa de estúdio'+(n?' ('+n+(n>1?' pedidos)':' pedido)'):'');
  pgE('pg-ped-n').textContent=n?n+(n>1?' esperando':' esperando'):'';
  var t=_pgPed.map(function(x){
    var a=pgPedAcha(x),m=Math.max(0,Math.round((h-x.t)/60000)),q=m<1?'agora':m<60?'há '+m+' min':'há '+Math.floor(m/60)+' h';
    return '<div class="pg-pd"><span><b>'+radEsc(x.l)+'</b><small>'+radEsc(x.n)+' · '+q+(x.r?' · “'+radEsc(x.r)+'”':'')+'</small><small class="'+(a?'tem':'naotem')+'">'+(a?'Na rádio: '+radEsc(pgLimpo(a.nome)):'Não está na rádio')+'</small></span><div class="pg-bt">'+
      (a?'<button class="btn bs" '+'onclick="pgPedVai(\''+x.i+'\',true)">Tocar agora</button><button class="btn bs" onclick="pgPedVai(\''+x.i+'\')">Pôr nos próximos</button>':'<button class="btn bs" onclick="pgPedYt(\''+x.i+'\')">Procurar no YouTube</button>')+
      '<button class="rdx-x" onclick="pgPedFeito(\''+x.i+'\')">Dispensar</button></div></div>';
  }).join('')||'<p class="rdx-nada">Nenhum pedido agora. Eles chegam sozinhos, do botão "Pedir louvor" da rádio no site.</p>',c=pgE('pg-ped');
  if(c._h!==t){c._h=t;c.innerHTML=t;}
}
function pgPedFeito(i){_pgFeito[i]=1;_pgPed=_pgPed.filter(function(x){return x.i!==i;});pgPedTela();return pgPedApaga([i]);}
function pgPedVai(i,ja){
  var x=_pgPed.find(function(y){return y.i===i;}),a=x&&pgPedAcha(x);if(!a)return;var y={url:a.url,nome:pgLimpo(a.nome),tipo:a.tipo,dur:a.dur,de:x.n};
  if(ja){if(pgToca(y,function(){pgPedFeito(i);}))pgPedFeito(i);return;}else{_pg.fila.push(y);pgGuarda();pgFila();showToast('Está nos próximos.');}
  pgPedFeito(i);
}
/* leva o pedido para a busca; o nome de quem pediu vai junto com o vídeo escolhido */
function pgPedYt(i){
  var x=_pgPed.find(function(y){return y.i===i;});if(!x)return;_pgDe=x.n;pgE('pg-yt-de').value=x.n;pgE('pg-lista').value='-1';pgE('pg-busca').value=x.l;pgDigita(x.l);pgPedFeito(i);
  msVe('louvores');pgE('pg-busca').scrollIntoView({block:'center'});pgYtBusca();
}
setInterval(function(){
  if(document.hidden||!pgE('aba-rad').classList.contains('on'))return;
  var g=pgE('aba-rad').classList.contains('prog')?8000:60000;if(Date.now()-_pgPedT<g)return;_pgPedT=Date.now();pgPedLe();
},1000);

/* ---- próximos louvores ---- */
function pgProximo(){return pgTocaFila(0);}
function pgTocaFila(i){var x=_pg.fila[i];function foi(){var k=_pg.fila.indexOf(x);if(k>=0)_pg.fila.splice(k,1);pgGuarda();pgFila();}if(!x||!pgToca(x,foi))return false;foi();return true;}
function pgPoe(i,ja){
  var x=_pgAchou[i];if(!x)return;var y={url:x.url,nome:pgLimpo(x.nome),tipo:x.tipo,dur:x.dur};
  if(ja)return pgToca(y);
  _pg.fila.push(y);pgGuarda();pgFila();showToast('Está nos próximos.');
}
function pgCampo(i,c,v){if(_pg.fila[i]){_pg.fila[i][c]=v.trim();pgGuarda();}}
function pgTira(i){_pg.fila.splice(i,1);pgGuarda();pgFila();}
function pgSobe(i){var f=_pg.fila;if(i<1)return;f.splice(i-1,0,f.splice(i,1)[0]);pgGuarda();pgFila();}
function pgFila(){
  var ar=OBPCAoVivo.aberto(),n=_pg.fila.length;pgE('pg-fila-n').textContent=n?n+(n>1?' esperando':' esperando'):'';
  pgE('pg-fila').innerHTML=_pg.fila.map(function(x,i){
    return '<div class="pg-it"><div class="pg-cp"><label><span>Nome que aparece na rádio</span><input value="'+radEsc(x.nome)+'" maxlength="90" onchange="pgCampo('+i+',\'nome\',this.value)"></label><label><span>Pedido de (se quiser)</span><input value="'+radEsc(x.de||'')+'" maxlength="40" onchange="pgCampo('+i+',\'de\',this.value)"></label></div>'+
      '<div class="pg-bt"><button class="btn bs" '+'onclick="pgTocaFila('+i+')">Tocar</button><span class="rdx-dur">'+(x.tipo==='youtube'?'YouTube':radTempo(x.dur))+'</span>'+(i?'<button class="btn bs" onclick="pgSobe('+i+')">Subir</button>':'')+'<button class="rdx-x" onclick="pgTira('+i+')">Tirar</button></div></div>';
  }).join('')||'<p class="rdx-nada">Nenhum louvor esperando. Procure um e toque em "Pôr nos próximos".</p>';
}
/* pedido do ouvinte: acha pelo nome em qualquer playlist */
/* buscador das músicas que ele subiu: pelo nome, ou abrindo uma playlist inteira. O nome vai junto para o campo do YouTube, se não achar aqui */
var _pgListas=[],_pgListasH='';
function pgDigita(v){pgE('pg-lista').value='-1';pgE('pg-yt-busca').value=v;pgProcura(v);}
function pgListas(){
  var l=radLista().filter(function(x){return !x.off&&x.tipo!=='vinheta'&&x.tipo!=='anuncio'&&!OBPCRadio.muda(x);}),n={},v={};l.forEach(function(x){var k=x.lista||'';n[k]=(n[k]||0)+1;v[radBase(x.nome)+Math.round(x.dur)]=1;});
  var tot=Object.keys(v).length,e=pgE('pg-lista'),h=JSON.stringify([n,tot]);if(h===_pgListasH)return;_pgListasH=h;var era=_pgListas[+e.value];_pgListas=radListas(l);
  e.innerHTML='<option value="-1">Todas as playlists</option>'+_pgListas.map(function(k,i){return '<option value="'+i+'">'+radEsc(k||'Músicas avulsas')+' ('+n[k]+')</option>';}).join('');e.value=era!==undefined&&_pgListas.indexOf(era)>=0?String(_pgListas.indexOf(era)):'-1';
  pgE('pg-quantas').textContent=tot+(tot===1?' música':' músicas');
}
function pgProcura(v){
  pgListas();var lst=_pgListas[+pgE('pg-lista').value];
  _pgBusca=v;var q=radSemAcento(v).trim().split(/\s+/).filter(Boolean),ja={},c=pgE('pg-achou');
  if(!q.length&&lst===undefined&&!window.pgTodas){_pgAchou=[];c._h='';c.innerHTML='';pgYtLista();return;}
  _pgAchou=radLista().filter(function(x){
    if(x.tipo==='vinheta'||x.tipo==='anuncio'||x.off&&!OBPCRadio.grava(x)||lst!==undefined&&(x.lista||'')!==lst)return false;
    var n=radSemAcento(x.nome+' '+(x.lista||''));if(!q.every(function(p){return n.indexOf(p)>=0;}))return false;
    var k=radBase(x.nome)+Math.round(x.dur);if(ja[k]&&(OBPCRadio.muda(x)||!OBPCRadio.muda(ja[k])))return false;ja[k]=x;return true;
  }).sort(function(a,b){return OBPCRadio.muda(a)-OBPCRadio.muda(b)||(q.length?0:a.nome.localeCompare(b.nome,'pt-BR',{numeric:true}));});
  var vai={};_pgAchou=_pgAchou.filter(function(x){var k=radBase(x.nome)+Math.round(x.dur);return vai[k]?false:vai[k]=true;});
  pgYtLista();
  var n=_pgAchou.length,ar=OBPCAoVivo.aberto();
  var max=lst===undefined?(q.length?25:80):300,h=_pgAchou.slice(0,max).map(function(x,i){
    var sem=OBPCRadio.muda(x);
    return '<div class="pg-ac'+(sem?' sem':'')+'"><span>'+radEsc(pgLimpo(x.nome))+'<small>'+radEsc(x.lista||(OBPCRadio.grava(x)?'Minhas gravações':'Músicas avulsas'))+' · '+radTempo(x.dur)+'</small></span>'+
      (sem?'<b class="rdx-mudo">Falta enviar</b>':'<button class="btn bs" '+'onclick="pgPoe('+i+',true)">Tocar agora</button><button class="btn bs" onclick="pgPoe('+i+')">Pôr nos próximos</button>')+'</div>';
  }).join('')+(n>max?'<p class="rdx-nada">E mais '+(n-max)+'. Escreva mais uma palavra do nome.</p>':n?'':'<p class="rdx-nada">Não achei nas suas músicas. Procure no YouTube'+(window.pgTodas?'.':', aqui embaixo.')+'</p>');
  if(c._h!==h){c._h=h;c.innerHTML=h;} /* não redesenha à toa: a lista ficaria pulando enquanto ele rola */
}

/* ---- a tela ---- */
var _pgMudo=false,_pgAr=null;
function pgBate(){ /* várias vezes por segundo enquanto está no ar: só o que muda */
  var ar=OBPCAoVivo.aberto(),j=_pgJa,b=pgE('pg-mic');if(ar!==_pgAr)return pgTela();
  if(!ar)return;
  b.classList.toggle('fechado',_pgMudo);b.setAttribute('aria-pressed',!_pgMudo);b.querySelector('span').textContent=_pgMudo?'Microfone fechado':'Microfone aberto';
  pgE('pg-mic-d').textContent=j&&j.x.tipo==='youtube'?'Volta para a sua voz quando o vídeo acabar. Clique para voltar já.':j?_pgMudo?'Abre sozinho quando acabar. Clique para falar por cima.':'O som abaixa quando você fala.':_pgMudo?'Ninguém ouve você. Clique para abrir.':msGravar()?'Clique para fechar sem parar de gravar.':'Clique para fechar sem sair do ar.';
  if(j&&j.p&&j.yt){try{j.pos=j.p.getCurrentTime();j.dur=j.p.getDuration()||j.dur;}catch(e){}}
  if(j){pgE('pg-falta').textContent=j.dur?'Falta '+radTempo(Math.max(0,j.dur-j.pos)):'Abrindo';pgE('pg-anda').style.width=(j.dur?Math.min(100,j.pos/j.dur*100):0)+'%';}
}
(function(){var f=OBPCAoVivo.mudo;OBPCAoVivo.mudo=function(s){_pgMudo=!!s;f(s);};})();
function pgTela(){
  var ar=_pgAr=OBPCAoVivo.aberto(),j=_pgJa;if(!ar)_pgMudo=false;
  pgE('pg-ja').hidden=!ar;pgE('pg-dica').hidden=ar||msGravar()&&(!!_gv||!!_gvEst);
  pgE('pg-toca').textContent=j?j.nome:ar&&msGravar()?'Só a sua voz':'Só a sua voz no ar';pgE('pg-falta').textContent='';pgE('pg-anda').style.width='0';
  pgE('pg-para').hidden=!j;pgFila();pgProcura(_pgBusca);pgPedTela();if(ar)pgBate();
}
setInterval(function(){var e=pgE('pg-hora');if(e.offsetParent)e.textContent=new Date(OBPCRadio.hora()).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});},500);
pgE('pg-nome').value=_pg.nome;pgE('pg-quem').value=_pg.quem;pgE('pg-notas').value=_pg.notas;pgE('pg-seguida').checked=_pg.seguida;
window.addEventListener('load',function(){pgTela();});
