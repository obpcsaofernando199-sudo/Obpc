/* MESA DE ESTÚDIO (painel, Rádio da igreja). Pedido do Pastor, 29/12/2026: apresentar sem sair do painel.
   Dois modos: "Ao vivo" (NO AR e FORA DO AR, radio-painel.js) e "Gravar" (nada vai ao ar; fica em Minhas gravações).
   Aqui: modos, gravação com pausa e corte, luzes da voz, efeitos, roteiro em letra grande, partes que abrem e fecham,
   e programas salvos com a vinheta do nome (/obpc/radio_prog = [{id,nome,quem,fundo,vin:<ts na radio_lista>,auto}]). */
var _msModo='vivo';
function msGravar(){return _msModo==='gravar'&&pgE('aba-rad').classList.contains('prog');}
function msModo(m){
  if(m===_msModo)return;
  if(OBPCAoVivo.falando()){showToast('Saia do ar primeiro.');return;}
  if(_gvEst==='liga'||OBPCAoVivo.gravando()){showToast('Pare a gravação primeiro.');return;}
  gvCala();pgQuer(null);_msModo=m;msTela();pgTela();
}
function msTela(){
  var g=_msModo==='gravar';pgE('aba-rad').classList.toggle('gv',g);
  document.querySelectorAll('.ms-md button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.m===_msModo);});
  pgE('pg-dica').textContent=g?'Clique em GRAVAR para começar. Nada vai para a rádio.':'Clique em NO AR para começar. Os louvores já podem ser escolhidos antes.';gvTela();
}
/* ---- partes que abrem e fecham: lembra como ele deixou ---- */
var _msAb={louvores:1,devocional:1,fundo:1,programa:_pg.prog?0:1};try{Object.assign(_msAb,JSON.parse(radLembra('partes')||'{}'));}catch(e){}if(!radLembra('buscador')){_msAb.louvores=1;radLembra('buscador','1');} /* buscador novo: abre uma vez para ele ver */
function msPartes(sim){ /* sim = mesa aberta; no painel comum tudo aparece, sem os títulos */
  document.querySelectorAll('#rad-mesa details.ms').forEach(function(d){d.open=sim?!!_msAb[d.dataset.s]:true;});
  var p=pgE('rad-pasta-grv'),o=pgE('ms-grv');
  if(sim&&p.parentNode!==o){msPartes.volta=document.createComment('');p.before(msPartes.volta);o.append(p);}else if(!sim&&p.parentNode===o)msPartes.volta.replaceWith(p);
}
document.querySelectorAll('#rad-mesa details.ms>summary').forEach(function(s){s.addEventListener('click',function(e){var d=s.parentNode;if(d.dataset.s==='louvores'&&d.open&&_pgJa&&_pgJa.x.tipo==='youtube'){e.preventDefault();showToast('O vídeo precisa ficar à vista enquanto toca.');return;}_msAb[d.dataset.s]=d.open?0:1;radLembra('partes',JSON.stringify(_msAb));});});
function msVe(q){var d=document.querySelector('details.ms[data-s="'+q+'"]');d.open=true;_msAb[q]=1;return d;}
/* ---- luzes da voz: mede o microfone como ele chega, antes do acerto automático ---- */
function msVoz(p,alto){var n=p===undefined||p<.004?-1:p<.02?0:alto?2:1;[].forEach.call(pgE('ms-lv').children,function(e,i){e.classList.toggle('on',i===n);});}
/* ---- efeitos ---- */
/* glória, aleluia e amém: uma pessoa por vez, outra a cada clique; as 8 vozes passam todas antes de repetir */
var _msVz={},_msVzU={};
function msVozVez(n){var f=_msVz[n]=_msVz[n]||[];if(!f.length){for(var i=1;i<9;i++)f.splice(Math.floor(Math.random()*i),0,i);if(f[0]===_msVzU[n])f.push(f.shift());}return _msVzU[n]=f.shift();}
function msEfeito(n){
  if(!OBPCAoVivo.aberto()&&!msGravar()&&_gvEst!=='pausa')return msEfSite(n); /* microfone desligado: vai direto para quem está ouvindo */
  if(!OBPCAoVivo.aberto()||_gvEst==='pausa'){showToast(_gvEst==='pausa'?'A gravação está em pausa.':'Clique em GRAVAR primeiro. Para tocar na rádio, escolha AO VIVO.');return;}
  n=msVozDe(n);
  OBPCAoVivo.efeito(n).catch(function(e){showToast('Não tocou: '+e.message+'.');});
}

function msVozDe(n){return /^(gloria|aleluia|amem|gloria-jesus|louvado|santo|fiel|creio|recebo|obrigado|jesus|espirito|bom)$/.test(n)?n+'-'+msVozVez(n):n;}
/* 31/12/2026, pedido do Pastor: a tecla entra no ar mesmo sem o microfone. O site toca o efeito por cima da música, que só abaixa (radio-casa.js).
   Vai dentro do comando que já vale (radio_mando.ef), sem trocar o que está tocando. */
function msEfSite(n){
  if(radCfg().paga){showToast('O site está na rádio paga. Mude para a gratuita primeiro.');return Promise.resolve(false);}
  var b=document.activeElement&&document.activeElement.closest('.ms-ef .btn'),t=OBPCRadio.hora(),nome=b?b.textContent:'Efeito';
  return fetch(FB+'/radio_mando/ef.json',{method:'PUT',body:JSON.stringify({id:'e'+t.toString(36)+Math.random().toString(36).slice(2,5),t:t,n:msVozDe(n)})}).then(function(r){
    if(!r.ok)throw 0;showToast(nome+': na rádio.');return true;
  }).catch(function(){showToast('Não foi. Veja a internet e toque de novo.');return false;});
}

/* ---- gravar ----
   _gv = {blob, picos (altura do som a cada 4608 amostras, 4 quadros do MP3), taxa, a, b (corte, em picos), ts, nome} */
var _gvDv=0,_gv=null,_gvEst='',_gvPara=0,_gvPos=0,GV_P=4608; /* _gvEst: '' | 'liga' | 'grava' | 'pausa' | 'fim' (acabando) */
function gvSeg(n){return _gv?n*GV_P/_gv.taxa:0;}
function gvTela(){
  var e=_gvEst,on=e==='grava'||e==='pausa',tem=!!_gv&&!e;
  pgE('gv-grava').hidden=on||e==='fim';pgE('gv-grava').disabled=e==='liga';pgE('gv-grava').querySelector('span').textContent=e==='liga'?'LIGANDO':tem?'CONTINUAR GRAVANDO':'GRAVAR';
  pgE('gv-pausa').hidden=!on;pgE('gv-pausa').querySelector('span').textContent=e==='pausa'?'CONTINUAR':'PAUSAR';pgE('gv-para').hidden=!on;
  pgE('gv-cx').className='gv-cx'+(e?' '+e:'');pgE('gv-est').textContent=e==='grava'?'GRAVANDO':e==='pausa'?'EM PAUSA':e==='liga'?'LIGANDO O MICROFONE':e==='fim'?'TERMINANDO':tem?'GRAVADO':'PRONTO PARA GRAVAR';
  pgE('gv-ed').hidden=!tem;pgE('gv-fundo').hidden=!tem||!_gv.sep;if(msGravar())pgE('pg-dica').hidden=tem||!!e;
  if(tem){if(document.activeElement!==pgE('gv-nome'))pgE('gv-nome').value=_gv.nome;gvDesenha();gvTempo();pgE('gv-volta').hidden=!(_gv.a||_gv.b<_gv.picos.length);}
}
function gvTempo(){pgE('gv-tam').textContent='Fica com '+radTempo(gvSeg(_gv.b-_gv.a));}
function gvNome(){return _pg.nome?_pg.nome+' '+new Date().toLocaleDateString('pt-BR').slice(0,5):'Mensagem '+new Date().toLocaleDateString('pt-BR').slice(0,5)+' '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}).replace(':','h');}
function gvGrava(){
  if(_gvEst||OBPCAoVivo.falando()||OBPCAoVivo.gravando())return;
  if(mcFalta(gvGrava))return; /* radio-confere.js */
  if(_radTeste){showToast('Espere o teste do microfone acabar.');return;}
  gvCala();radOuvPara();if(_radGrvOuve){radGrvPara();rndRad();}
  var antes=_gv,ult=0;_gvEst='liga';_dbEnvios++;gvTela();radSt('');prFundo();
  function solta(){dvSaiu();pgQuer(null);_dbEnvios--;radMicMostra('');radNivel(0);msVoz();radFundo('');pgSaiu();}
  OBPCAoVivo.gravar(function(s){
    if(s.semFundo){radFundo('');radSt('Sem fundo: '+s.semFundo+'.',1);return;}
    if(s.fim){solta();gvAcabou(antes,s);return;}
    if(_gvEst==='liga'){_gvEst='grava';gvTela();if(!dvLigou())pgQuerVai();}
    pgBate();if(s.mic)radMicMostra(s.mic);
    pgE('rad-cron').textContent=radCron(s.seg+(antes?gvSeg(antes.b-antes.a):0));radNivel(s.pausada?0:s.nivel);msVoz(s.pausada?undefined:s.agora,s.alto);
    if(s.seg>5&&(s.bruto||0)<.003&&!ult){ult=1;radSt('Não estou ouvindo a sua voz. Confira o microfone.');}else if(ult&&s.bruto>=.003){ult=0;radSt('');}
  },true).catch(function(e){_gvEst='';solta();gvTela();radSt(radMicErro(e,'Não deu para gravar: '));});
}
function gvPausa(){
  if(_gvEst!=='grava'&&_gvEst!=='pausa')return;var p=_gvEst==='grava';_gvEst=p?'pausa':'grava';OBPCAoVivo.pausar(p);gvTela();
}
function gvPara(){if(_gvEst!=='grava'&&_gvEst!=='pausa')return;_gvEst='fim';gvTela();OBPCAoVivo.pararGravacao();}
async function gvAcabou(antes,s){
  var n={blob:s.blob,picos:s.picos,taxa:s.taxa,a:0,b:s.picos.length,ts:Date.now(),sep:s.sep,dv:_gvDv,nome:_gvDv?dvNome():_gvPara&&prAcha(_gvPara)?'Vinheta '+prAcha(_gvPara).nome:gvNome(),para:_gvPara};
  _gvDv=0;
  try{
    if(antes){
      if(s.taxa!==antes.taxa||!s.picos.length){if(s.picos.length)showToast('O microfone mudou: ficou só a gravação de antes.');n=antes;}
      else{var c=await gvCorta(antes),sp=null;if(antes.sep&&s.sep){sp=await mxCorta(antes.sep,antes.a,antes.b);['seco','fundo'].forEach(function(q){sp[q]=new Blob([sp[q],s.sep[q]],{type:'audio/mpeg'});});if(antes.k!==undefined&&antes.k!==1||antes.fd&&antes.fd!=='orig')sp=null;}n=Object.assign({},antes,{blob:new Blob([c,s.blob],{type:'audio/mpeg'}),picos:antes.picos.slice(antes.a,antes.b).concat(s.picos),a:0,sep:sp});n.b=n.picos.length;}
    }
  }catch(e){n=antes;showToast('Não deu para juntar. Ficou a gravação de antes.');}
  _gvEst='';if(!n.picos.length){_gv=null;gvTela();return;}
  _gv=n;_gvPos=n.a;gvTela();pgE('rad-cron').textContent=radCron(gvSeg(n.b-n.a));gvSalvaAqui();
}
/* rascunho neste aparelho: fechou a página sem guardar, ele volta */
function gvSalvaAqui(){var g=_gv;if(g)radLocBanco(function(b){b.put(Object.assign({g:1},g));}).catch(function(){});}
function gvTiraAqui(ts){radLocBanco(function(b){b.delete(ts);}).catch(function(){});}
radLocBanco(function(b){return b.getAll();}).then(function(l){l=(l||[]).filter(function(x){return x.g;});var g=l.pop();l.forEach(function(x){gvTiraAqui(x.ts);});if(g&&!_gv&&!_gvEst){_gv=g;_gvPos=g.a;_gvPara=g.para||0;gvTela();}}).catch(function(){});
/* corta pelos quadros do MP3: não converte de novo, então não perde qualidade */
var GV_K=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],GV_T=[44100,48000,32000];
async function gvCorta(g){
  if(!g.a&&g.b>=g.picos.length)return g.blob;
  var u=new Uint8Array(await g.blob.arrayBuffer()),i=0,n=0,x=0,y=u.length,A=g.a*4,B=g.b*4;
  while(i+4<=u.length){
    if(u[i]!==255||(u[i+1]&0xFE)!==0xFA){i++;continue;} /* MPEG-1, camada 3 */
    var k=GV_K[u[i+2]>>4],t=GV_T[u[i+2]>>2&3];if(!k||!t){i++;continue;}
    if(n===A)x=i;if(n===B){y=i;break;}
    i+=Math.floor(144000*k/t)+(u[i+2]>>1&1);n++;
  }
  return new Blob([u.subarray(x,y)],{type:'audio/mpeg'});
}
/* desenho do som: tocar nele escolhe o ponto */
function gvDesenha(){
  var c=pgE('gv-onda'),w=Math.round(c.clientWidth*(devicePixelRatio||1)),h=Math.round(c.clientHeight*(devicePixelRatio||1));if(!w||!_gv)return;
  if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;
  var x=c.getContext('2d'),p=_gv.picos,N=p.length,b=Math.max(2,Math.round(3*(devicePixelRatio||1)));x.clearRect(0,0,w,h);
  for(var i=0;i<w;i+=b+1){var d=Math.floor(i/w*N),f=Math.max(d+1,Math.floor((i+b+1)/w*N)),m=0;for(var j=d;j<f&&j<N;j++)m=Math.max(m,p[j]);var a=Math.max(2,m*h*.95);x.fillStyle=d>=_gv.a&&d<_gv.b?'#ffb53c':'#5a4524';x.fillRect(i,(h-a)/2,b,a);}
  x.fillStyle='#ff5236';x.fillRect(Math.min(w-3,_gvPos/N*w),0,Math.max(3,b),h);
  pgE('gv-ponto').textContent=radTempo(gvSeg(_gvPos))+' de '+radTempo(gvSeg(N));c.setAttribute('aria-valuenow',Math.round(gvSeg(_gvPos)));c.setAttribute('aria-valuemax',Math.round(gvSeg(N)));
}
function gvVai(n){if(!_gv)return;_gvPos=Math.max(0,Math.min(_gv.picos.length,Math.round(n)));var a=pgE('gv-som');if(!a.paused)a.currentTime=gvSeg(_gvPos);gvDesenha();}
(function(){
  var c=pgE('gv-onda'),pega=false;function em(e){var r=c.getBoundingClientRect();gvVai((e.clientX-r.left)/r.width*_gv.picos.length);}
  c.addEventListener('pointerdown',function(e){if(!_gv)return;pega=true;c.setPointerCapture(e.pointerId);em(e);});c.addEventListener('pointermove',function(e){if(pega)em(e);});
  ['pointerup','pointercancel'].forEach(function(t){c.addEventListener(t,function(){pega=false;});});
  c.addEventListener('keydown',function(e){var d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d&&_gv){e.preventDefault();gvVai(_gvPos+d*_gv.taxa/GV_P);}});
  window.addEventListener('resize',function(){if(_gv&&!pgE('gv-ed').hidden)gvDesenha();});
})();
function gvAntes(){if(_gvPos>=_gv.b-5){showToast('Toque no desenho, no ponto onde deve começar.');return;}_gv.a=_gvPos;gvMudou();}
function gvDepois(){if(_gvPos<=_gv.a+5){showToast('Toque no desenho, no ponto onde deve acabar.');return;}_gv.b=_gvPos;gvMudou();}
function gvVolta(){_gv.a=0;_gv.b=_gv.picos.length;gvMudou();}
/* silêncio do começo e do fim: deixa meio segundo de folga */
function gvPontas(){
  var p=_gv.picos,L=.05,i=0,f=p.length-1,m=Math.round(.5*_gv.taxa/GV_P);while(i<f&&p[i]<L)i++;while(f>i&&p[f]<L)f--;
  if(i>=f){showToast('Não achei a sua voz.');return;}
  _gv.a=Math.max(0,i-m);_gv.b=Math.min(p.length,f+1+m);_gvPos=_gv.a;gvMudou();showToast('Pronto. Ouça para conferir.');
}
function gvMudou(){gvCala();gvTela();pgE('rad-cron').textContent=radCron(gvSeg(_gv.b-_gv.a));gvSalvaAqui();}
/* ouvir: só aqui no painel, do ponto escolhido até onde a gravação acaba */
var _gvT=0;
function gvCala(){var a=pgE('gv-som');a.pause();clearInterval(_gvT);pgE('gv-ouve').textContent='Ouvir';}
function gvOuve(){
  var a=pgE('gv-som');if(!a.paused){gvCala();return;}if(!_gv)return;
  if(OBPCAoVivo.falando()){showToast('Saia do ar para ouvir.');return;}
  if(a._b!==_gv.blob){if(a._u)URL.revokeObjectURL(a._u);a._b=_gv.blob;a.src=a._u=URL.createObjectURL(_gv.blob);}
  if(_gvPos<_gv.a||_gvPos>=_gv.b-3)_gvPos=_gv.a;
  a.currentTime=gvSeg(_gvPos);radCala(a);a.play().catch(function(){showToast('Não tocou.');});pgE('gv-ouve').textContent='Parar';clearInterval(_gvT);
  _gvT=setInterval(function(){if(a.paused){gvCala();return;}_gvPos=Math.round(a.currentTime*_gv.taxa/GV_P);if(_gvPos>=_gv.b){gvCala();_gvPos=_gv.a;}gvDesenha();},100);
}
function gvRefaz(){if(!confirm('Apagar esta gravação e gravar de novo?'))return;gvCala();gvTiraAqui(_gv.ts);_gv=null;pgE('rad-cron').textContent='00:00';gvTela();gvGrava();}
async function gvGuarda(){
  var bt=pgE('gv-guarda'),g=_gv;if(!g||bt.disabled)return;gvCala();gvTitulo();
  var ts=await radGrvGuarda({ts:g.ts,blob:await gvCorta(g),nome:g.nome,tipo:g.para?'vinheta':g.dv?'devocional':'gravacao'},bt);bt.textContent='Guardar em Minhas gravações';
  if(!ts)return;
  if(g.sep)mxCorta(g.sep,g.a,g.b).then(function(p){mxGuarda(ts,p,g.k,g.fd);}).catch(function(){});
  gvTiraAqui(g.ts);_gv=null;_gvPara=0;pgE('rad-cron').textContent='00:00';gvTela();
  if(g.para)await prPoeVin(g.para,ts);else if(!g.dv)showToast('Guardada em Minhas gravações.');
}
function gvTitulo(){_gv.nome=radLimpa(pgE('gv-nome').value)||gvNome();gvSalvaAqui();}

/* ---- roteiro em letra grande, com rolagem ---- */
var _rt={t:0,y:0,px:+radLembra('letra')||40,v:radLembra('rola')||'normal'};
function rtLe(sim){
  if(sim&&!pgE('pg-notas').value.trim()){showToast('Escreva o roteiro primeiro.');pgE('pg-notas').focus();return;}
  rtRola(false);pgE('rt-le').hidden=!sim;pgE('rt-esc').hidden=sim;
  if(sim){pgE('rt-txt').textContent=pgE('pg-notas').value;pgE('rt-cx').scrollTop=0;rtLetra(0);pgE('rt-v').value=_rt.v;pgE('rt-le').scrollIntoView({block:'nearest'});}
}
function rtLetra(d){_rt.px=Math.max(24,Math.min(84,_rt.px+d*6));pgE('rt-txt').style.fontSize=_rt.px+'px';radLembra('letra',_rt.px);}
function rtVel(v){_rt.v=v;radLembra('rola',v);}
function rtRola(sim){
  if(sim===undefined)sim=!_rt.t;cancelAnimationFrame(_rt.t);_rt.t=0;pgE('rt-rola').textContent=sim?'Parar de rolar':'Rolar sozinho';if(!sim)return;
  var c=pgE('rt-cx'),y=c.scrollTop,de=0;
  function anda(t){
    if(Math.abs(c.scrollTop-y)>3)y=c.scrollTop; /* ele rolou com a mão */
    if(de)y+=Math.min(.1,(t-de)/1000)*_rt.px*{devagar:.35,normal:.6,rapido:.95}[_rt.v];de=t;c.scrollTop=y;
    if(c.scrollTop+c.clientHeight>=c.scrollHeight-1){rtRola(false);return;}_rt.t=requestAnimationFrame(anda);
  }
  _rt.t=requestAnimationFrame(anda);
}
function rtComeco(){pgE('rt-cx').scrollTop=0;}

/* ---- programas salvos, cada um com a vinheta do nome ---- */
function prLista(){var l=DB.g('radio_prog');return Array.isArray(l)?l.filter(Boolean):[];}
function prAcha(id){return prLista().find(function(p){return p.id===id;});}
function prVin(p){return p&&p.vin&&radLista().find(function(x){return x.ts===p.vin&&!OBPCRadio.muda(x);})||null;}
function prGrava(l){return DB.s('radio_prog',l).then(function(r){prTela();return r;});}
/* o fundo do programa entra sozinho quando o microfone abre, se ele não escolheu outro */
function prFundo(){if(pgE('aba-rad').classList.contains('prog')&&_pg.prog&&_pg.fundo&&!OBPCAoVivo.ajuste.fundo)radFundo(_pg.fundo);}
function prEscolhe(v){
  var p=prAcha(v)||{id:'',nome:'',quem:_pg.quem,fundo:''};_pg.prog=p.id;_pg.fundo=p.fundo||'';pgE('pg-nome').value=p.nome;pgE('pg-quem').value=p.quem||'';pgE('pr-fundo').value=_pg.fundo;_prNovo=null;
  pgMudaNome();if(v==='novo')pgE('pg-nome').focus();prTela();
}
async function prGuarda(){
  pgMuda();if(!_pg.nome){showToast('Escreva o nome do programa.');pgE('pg-nome').focus();return;}
  var l=prLista(),p=l.find(function(x){return x.id===_pg.prog;})||l.find(function(x){return radSemAcento(x.nome)===radSemAcento(_pg.nome);}),novo=!p,mudou=p&&p.nome!==_pg.nome;
  if(novo){p={id:'p'+Date.now().toString(36)};l.push(p);}
  p.nome=_pg.nome;p.quem=_pg.quem;p.fundo=pgE('pr-fundo').value;_pg.prog=p.id;_pg.fundo=p.fundo;pgGuarda();
  if(!await prGrava(l))return;showToast(novo?'Programa guardado. Agora a vinheta com o nome.':'Programa guardado.');
  if(mudou&&prVin(p)){_prNovo=null;_prTroca=true;showToast('O nome mudou. Faça a vinheta de novo.');}
  prTela();
}
async function prExclui(){
  var p=prAcha(_pg.prog);if(!p||!confirm('Excluir o programa "'+p.nome+'"? A vinheta continua em Minhas gravações.'))return;
  await prGrava(prLista().filter(function(x){return x.id!==p.id;}));prEscolhe('');
}
async function prPoeVin(id,ts){var l=prLista(),p=l.find(function(x){return x.id===id;});if(!p)return;p.vin=ts;_prTroca=false;_prNovo=null;if(await prGrava(l))showToast('A vinheta do programa está pronta.');}
function prAuto(sim){var l=prLista(),p=l.find(function(x){return x.id===_pg.prog;});if(p){p.auto=sim?1:0;prGrava(l);}}
function prToca(){var x=prVin(prAcha(_pg.prog));if(x)pgToca({url:x.url,nome:x.nome,tipo:'vinheta'});}
/* entrou no ar: a vinheta abre o programa, se ele deixou marcado */
function prComecou(){var p=pgE('aba-rad').classList.contains('prog')&&prAcha(_pg.prog);if(p&&p.auto&&prVin(p))prToca();}
function prOuve(){
  var a=pgE('pr-som'),x=_prNovo?{url:_prNovo.url}:prVin(prAcha(_pg.prog));if(!a.paused){a.pause();return;}if(!x)return;
  if(OBPCAoVivo.falando()||OBPCAoVivo.gravando()){showToast('Pare a transmissão ou a gravação para ouvir.');return;}
  a.src=x.url;a.play().catch(function(){showToast('Não tocou.');});
}
var _prNovo=null,_prTroca=false,_prFaz=false;
function prTexto(p){return 'Está no ar: '+p.nome+(p.quem?', com '+p.quem:'')+'. Na rádio da Igreja O Brasil para Cristo, do Jardim São Fernando.';}
/* na fala nunca vai a sigla */
function prFala(t){return t.replace(/\bO\.?B\.?P\.?C\.?(?![a-z])/gi,'Igreja O Brasil para Cristo').replace(/\bJd\.?(?=\s)/gi,'Jardim');}
/* grava com a própria voz: o texto vai para o roteiro e a mesa passa para Gravar */
function prMinhaVoz(){
  var p=prAcha(_pg.prog);if(!p||OBPCAoVivo.falando()||OBPCAoVivo.gravando()){showToast('Pare a transmissão ou a gravação primeiro.');return;}
  if(_gv&&!confirm('Há uma gravação que não foi guardada. Apagar?'))return;
  if(_gv){gvTiraAqui(_gv.ts);_gv=null;}
  _gvPara=p.id;msModo('gravar');gvTela();pgE('gv-lei').firstChild.textContent='Leia: '+prFala(pgE('pr-txt').value);pgE('gv-lei').hidden=false;if(!_pg.fundo)radFundo('patrocinio');
  pgE('rad-mesa').querySelector('.ms-md').scrollIntoView({block:'start'});showToast('Clique em GRAVAR e leia o texto.');
}
/* voz de locutor (Google, chave dele só neste navegador, projeto SEM cobrança): no máximo 8 por dia */
var PR_DIA=8,PR_VOZ=['gemini-3.1-flash-tts-preview','gemini-2.5-flash-preview-tts'];
function prUsou(mais){var h=new Date().toLocaleDateString('pt-BR'),u=radLembra('vozdia').split('|'),n=u[0]===h?+u[1]||0:0;if(mais)radLembra('vozdia',h+'|'+(++n));return n;}
function prChave(){
  var e=pgE('pr-chave'),v=e.value.trim();if(!/^[\w.-]{30,120}$/.test(v)){showToast('Essa chave não parece certa.');return;}
  radLembra('vozchave',v);e.value='';prTela();showToast('Voz de locutor ligada.');
}
async function prNarra(txt,voz){
  var erro='';
  for(var i=0;i<PR_VOZ.length;i++){
    var r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+PR_VOZ[i]+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':radLembra('vozchave')},body:JSON.stringify({contents:[{parts:[{text:'Leia como locutor de rádio brasileiro, com voz calorosa e animada: '+txt}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{languageCode:'pt-BR',voiceConfig:{prebuiltVoiceConfig:{voiceName:voz}}}}})});
    if(r.ok){var j=await r.json(),d;try{d=j.candidates[0].content.parts[0].inlineData;}catch(e){erro='o Google não devolveu a voz';continue;}var s=atob(d.data),n=s.length>>1,f=new Float32Array(n);for(var k=0;k<n;k++){var v=s.charCodeAt(2*k)|s.charCodeAt(2*k+1)<<8;f[k]=(v>32767?v-65536:v)/32768;}return {som:f,taxa:+(/rate=(\d+)/.exec(d.mimeType)||[0,24000])[1]};}
    var q=r.status===429?'':await r.text().catch(function(){return '';});if(r.status===401||/API.?key|PERMISSION_DENIED/i.test(q)){radLembra('vozchave','');throw new Error('o Google não aceitou a chave');}
    erro=r.status===429?'as vozes grátis de hoje acabaram':'o Google não respondeu';
  }
  throw new Error(erro);
}
/* junta a abertura, a voz e o fundo alegre; sai em WAV e vira MP3 no conversor da rádio */
async function prMonta(v){
  var T=44100,ini=2.1,dur=ini+v.som.length/v.taxa+2.2,AC=window.OfflineAudioContext||window.webkitOfflineAudioContext,c=new AC(1,Math.ceil(dur*T),T);
  async function abre(n){return c.decodeAudioData(await(await fetch('radio-musicas/'+n+'.mp3')).arrayBuffer());}
  function poe(b,t,de){var s=c.createBufferSource(),g=c.createGain();s.buffer=b;s.connect(g);g.connect(c.destination);s.start(t,de||0);return g.gain;}
  var vb=c.createBuffer(1,v.som.length,v.taxa),pico=0,i;for(i=0;i<v.som.length;i++)pico=Math.max(pico,Math.abs(v.som[i]));for(i=0;i<v.som.length;i++)v.som[i]*=.8/(pico||1);vb.copyToChannel(v.som,0);
  var a=poe(await abre('efeito-abertura'),0),f=poe(await abre('fundo-patrocinio'),1.6,.15),t2=dur-2.2;poe(vb,ini).value=1;
  a.setValueAtTime(.8,0);a.setValueAtTime(.8,ini-.3);a.linearRampToValueAtTime(.12,ini);
  f.setValueAtTime(0,0);f.setValueAtTime(0,1.6);f.linearRampToValueAtTime(.3,ini);f.setValueAtTime(.3,t2);f.linearRampToValueAtTime(.9,t2+.4);f.setValueAtTime(.9,dur-1.2);f.linearRampToValueAtTime(0,dur);
  var x=(await c.startRendering()).getChannelData(0),h=new DataView(new ArrayBuffer(44+x.length*2));
  function w(p,s){for(var k=0;k<s.length;k++)h.setUint8(p+k,s.charCodeAt(k));}
  w(0,'RIFF');h.setUint32(4,36+x.length*2,true);w(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);h.setUint32(24,T,true);h.setUint32(28,T*2,true);h.setUint16(32,2,true);h.setUint16(34,16,true);w(36,'data');h.setUint32(40,x.length*2,true);
  for(i=0;i<x.length;i++)h.setInt16(44+i*2,Math.max(-1,Math.min(1,x[i]*.95))*32767,true);
  return (await radLeve(new Blob([h.buffer],{type:'audio/wav'}),'vinheta',dur,function(){})).blob;
}
async function prLocutor(){
  var p=prAcha(_pg.prog),t=prFala(pgE('pr-txt').value.trim());if(!p||!t||_prFaz)return;
  if(prUsou()>=PR_DIA){showToast('Já foram '+PR_DIA+' vozes hoje. Amanhã tem mais.');return;}
  _prFaz=true;_dbEnvios++;prTela();
  try{prUsou(1);var b=await prMonta(await prNarra(t,pgE('pr-voz').value));if(_prNovo)URL.revokeObjectURL(_prNovo.url);_prNovo={blob:b,url:URL.createObjectURL(b),id:p.id,ts:Date.now()};}
  catch(e){showToast('Não fez a vinheta: '+(e&&e.message||'veja a internet')+'.');}
  _prFaz=false;_dbEnvios--;prTela();if(_prNovo)prOuve();
}
async function prGostei(){var n=_prNovo,p=n&&prAcha(n.id);if(!p)return;pgE('pr-som').pause();var ts=await radGrvGuarda({ts:n.ts,blob:n.blob,nome:'Vinheta '+p.nome,tipo:'vinheta'},pgE('pr-gostei'));if(ts)await prPoeVin(p.id,ts);}
function prTela(){
  var l=prLista(),p=prAcha(_pg.prog),x=prVin(p),h='<option value="">Sem programa salvo</option>'+l.map(function(q){return '<option value="'+radEsc(q.id)+'">'+radEsc(q.nome)+'</option>';}).join('')+'<option value="novo">Novo programa</option>',s=pgE('pr-qual');
  if(s._h!==h){s._h=h;s.innerHTML=h;}if(document.activeElement!==s)s.value=p?p.id:'';
  var faz=!!p&&(!x||_prTroca||!!_prNovo||_prFaz),ch=!!radLembra('vozchave');
  pgE('pr-exclui').hidden=!p;pgE('pr-tem').hidden=!p||!x||faz;pgE('pr-faz').hidden=!faz;pgE('pr-auto').checked=!!(p&&p.auto);pgE('pr-toca').disabled=!OBPCAoVivo.aberto();
  if(faz){
    var e=pgE('pr-txt');if(e._id!==p.id+p.nome+p.quem){e._id=p.id+p.nome+p.quem;e.value=prTexto(p);}
    pgE('pr-loc').hidden=!ch;pgE('pr-liga').hidden=ch;pgE('pr-cria').disabled=_prFaz;pgE('pr-cria').textContent=_prFaz?'Fazendo a vinheta…':_prNovo?'Fazer outra':'Fazer com voz de locutor';pgE('pr-pronta').hidden=!_prNovo||_prFaz;pgE('pr-desiste').hidden=!x;
  }
  pgE('pr-n').textContent=p?p.nome+(x?'':' (falta a vinheta)'):_pg.nome;gvLe();
}
function gvLe(){var e=pgE('gv-lei');if(!_gvPara)e.hidden=true;}
pgE('pr-som').addEventListener('pause',function(){pgE('pr-ouve').textContent='Ouvir aqui';pgE('pr-ouve2').textContent='Ouvir de novo';});
pgE('pr-som').addEventListener('play',function(){pgE('pr-ouve').textContent='Parar';pgE('pr-ouve2').textContent='Parar';});
pgE('pr-fundo').value=_pg.fundo||'';
msTela();prTela();
setInterval(function(){if(!document.hidden&&pgE('aba-rad').classList.contains('prog')){prTela();pgProcura(_pgBusca);}},3000); /* música que acabou de subir já entra no buscador; */ /* programa salvo em outro aparelho */
