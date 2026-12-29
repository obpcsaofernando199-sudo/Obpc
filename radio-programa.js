/* PROGRAMA AO VIVO: a mesa do apresentador (painel, Rádio da igreja). Pedido do Pastor, 29/12/2026.
   Nome do programa, pedidos dos ouvintes, próximos louvores e anotações, junto com o NO AR e o FORA DO AR.
   O louvor toca dentro da transmissão (OBPCAoVivo.toca): o microfone fecha sozinho e abre quando ele acaba.
   O nome que o ouvinte lê vai em radio_mando.prog = {p: programa, a: apresentador, m: o que está tocando}. */
var _pg={fila:[],nome:'',quem:'',notas:'',seguida:false},_pgJa=null,_pgBusca='',_pgAchou=[];
try{Object.assign(_pg,JSON.parse(localStorage.getItem('obpcrad_programa')||'{}'));}catch(e){}
function pgGuarda(){try{localStorage.setItem('obpcrad_programa',JSON.stringify(_pg));}catch(e){}}
function pgE(id){return document.getElementById(id);}
function pgAbre(sim){pgE('aba-rad').classList.toggle('prog',sim);pgE('pg-abre').textContent=sim?'Voltar ao painel da rádio':'Abrir o Programa ao vivo';pgE('rad-mesa').scrollIntoView({block:'start'});pgTela();}

/* ---- o que o ouvinte lê ---- */
function pgVisor(){return {p:_pg.nome,a:_pg.quem,m:_pgJa&&_pgJa.visor||''};}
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
function pgToca(x){
  if(!OBPCAoVivo.aberto()){showToast(OBPCAoVivo.falando()?'Espere o microfone abrir.':'Clique em NO AR primeiro.');return false;}
  pgSolta();var nome=pgLimpo(x.nome)||'Louvor',curto=x.tipo==='vinheta'||x.tipo==='hora'||x.tipo==='anuncio',ja=_pgJa={x:x,nome:nome,curto:curto,visor:curto?'':nome+(x.de?' (pedido de '+x.de+')':''),pos:0,dur:0};
  OBPCAoVivo.mudo(true);
  OBPCAoVivo.toca(x.url,function(s){
    if(_pgJa!==ja)return;
    if(!s.fim){ja.pos=s.pos;ja.dur=s.dur;return;}
    if(s.erro)showToast('"'+nome+'" não abriu.');
    pgFim(!s.erro&&!curto);
  });
  pgTela();pgAvisa();return true;
}
/* esquece o que estava tocando (sem mexer no microfone) */
function pgSolta(){var j=_pgJa;_pgJa=null;if(j&&/^blob:/.test(j.x.url))setTimeout(function(){URL.revokeObjectURL(j.x.url);},1500);}
function pgFim(segue){
  pgSolta();
  if(segue&&_pg.seguida&&_pg.fila.length&&pgProximo())return;
  OBPCAoVivo.mudo(false);pgTela();pgAvisa();
}
function pgPara(){OBPCAoVivo.paraDeTocar();pgFim(false);}
function pgSaiu(){pgSolta();pgTela();}
function pgMic(){OBPCAoVivo.mudo(!_pgMudo);pgBate();}

/* ---- próximos louvores ---- */
function pgProximo(){return pgTocaFila(0);}
function pgTocaFila(i){var x=_pg.fila[i];if(!x||!pgToca(x))return false;_pg.fila.splice(i,1);pgGuarda();pgFila();return true;}
function pgPoe(i,ja){
  var x=_pgAchou[i];if(!x)return;var y={url:x.url,nome:pgLimpo(x.nome),tipo:x.tipo,dur:x.dur};
  if(ja)return pgToca(y);
  _pg.fila.push(y);pgGuarda();pgFila();showToast('Está nos próximos.');
}
function pgCampo(i,c,v){if(_pg.fila[i]){_pg.fila[i][c]=v.trim();pgGuarda();}}
function pgTira(i){_pg.fila.splice(i,1);pgGuarda();pgFila();}
function pgSobe(i){var f=_pg.fila;if(i<1)return;f.splice(i-1,0,f.splice(i,1)[0]);pgGuarda();pgFila();}
function pgFila(){
  var ar=OBPCAoVivo.aberto();
  pgE('pg-fila').innerHTML=_pg.fila.map(function(x,i){
    return '<div class="pg-it"><div class="pg-cp"><label><span>Nome que aparece na rádio</span><input value="'+radEsc(x.nome)+'" maxlength="90" onchange="pgCampo('+i+',\'nome\',this.value)"></label><label><span>Pedido de (se quiser)</span><input value="'+radEsc(x.de||'')+'" maxlength="40" onchange="pgCampo('+i+',\'de\',this.value)"></label></div>'+
      '<div class="pg-bt"><button class="btn bs" '+(ar?'':'disabled ')+'onclick="pgTocaFila('+i+')">Tocar</button><span class="rdx-dur">'+radTempo(x.dur)+'</span>'+(i?'<button class="btn bs" onclick="pgSobe('+i+')">Subir</button>':'')+'<button class="rdx-x" onclick="pgTira('+i+')">Tirar</button></div></div>';
  }).join('')||'<p class="rdx-nada">Nenhum louvor esperando. Procure um e toque em "Pôr nos próximos".</p>';
}
/* pedido do ouvinte: acha pelo nome em qualquer playlist */
function pgProcura(v){
  _pgBusca=v;var q=radSemAcento(v).trim().split(/\s+/).filter(Boolean),ja={},c=pgE('pg-achou');
  if(!q.length){_pgAchou=[];c.innerHTML='';return;}
  _pgAchou=radLista().filter(function(x){
    if(x.tipo==='vinheta'||x.tipo==='anuncio'||x.off&&!OBPCRadio.grava(x))return false;
    var n=radSemAcento(x.nome+' '+(x.lista||''));if(!q.every(function(p){return n.indexOf(p)>=0;}))return false;
    var k=radBase(x.nome)+Math.round(x.dur);if(ja[k]&&(OBPCRadio.muda(x)||!OBPCRadio.muda(ja[k])))return false;ja[k]=x;return true;
  }).sort(function(a,b){return OBPCRadio.muda(a)-OBPCRadio.muda(b);});
  var vai={};_pgAchou=_pgAchou.filter(function(x){var k=radBase(x.nome)+Math.round(x.dur);return vai[k]?false:vai[k]=true;});
  var n=_pgAchou.length,ar=OBPCAoVivo.aberto();
  c.innerHTML=_pgAchou.slice(0,25).map(function(x,i){
    var sem=OBPCRadio.muda(x);
    return '<div class="pg-ac'+(sem?' sem':'')+'"><span>'+radEsc(pgLimpo(x.nome))+'<small>'+radEsc(x.lista||(OBPCRadio.grava(x)?'Minhas gravações':'Músicas avulsas'))+' · '+radTempo(x.dur)+'</small></span>'+
      (sem?'<b class="rdx-mudo">Falta enviar</b>':'<button class="btn bs" '+(ar?'':'disabled ')+'onclick="pgPoe('+i+',true)">Tocar agora</button><button class="btn bs" onclick="pgPoe('+i+')">Pôr nos próximos</button>')+'</div>';
  }).join('')+(n>25?'<p class="rdx-nada">E mais '+(n-25)+'. Escreva mais uma palavra do nome.</p>':n?'':'<p class="rdx-nada">Não achei nas suas playlists.</p>');
}

/* ---- a tela ---- */
var _pgMudo=false,_pgAr=null;
function pgBate(){ /* várias vezes por segundo enquanto está no ar: só o que muda */
  var ar=OBPCAoVivo.aberto(),j=_pgJa,b=pgE('pg-mic');if(ar!==_pgAr)return pgTela();
  if(!ar)return;
  b.classList.toggle('fechado',_pgMudo);b.setAttribute('aria-pressed',!_pgMudo);b.querySelector('span').textContent=_pgMudo?'Microfone fechado':'Microfone aberto';
  pgE('pg-mic-d').textContent=j?_pgMudo?'Abre sozinho quando acabar. Clique para falar por cima.':'O som abaixa quando você fala.':_pgMudo?'Ninguém ouve você. Clique para abrir.':'Clique para fechar sem sair do ar.';
  if(j){pgE('pg-falta').textContent=j.dur?'Falta '+radTempo(Math.max(0,j.dur-j.pos)):'Abrindo';pgE('pg-anda').style.width=(j.dur?Math.min(100,j.pos/j.dur*100):0)+'%';}
}
(function(){var f=OBPCAoVivo.mudo;OBPCAoVivo.mudo=function(s){_pgMudo=!!s;f(s);};})();
function pgTela(){
  var ar=_pgAr=OBPCAoVivo.aberto(),j=_pgJa;if(!ar)_pgMudo=false;
  pgE('pg-ja').hidden=!ar;pgE('pg-dica').hidden=ar;
  pgE('pg-toca').textContent=j?j.nome:'Só a sua voz no ar';pgE('pg-falta').textContent='';pgE('pg-anda').style.width='0';
  pgE('pg-para').hidden=!j;pgFila();pgProcura(_pgBusca);if(ar)pgBate();
}
setInterval(function(){var e=pgE('pg-hora');if(e.offsetParent)e.textContent=new Date(OBPCRadio.hora()).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});},500);
pgE('pg-nome').value=_pg.nome;pgE('pg-quem').value=_pg.quem;pgE('pg-notas').value=_pg.notas;pgE('pg-seguida').checked=_pg.seguida;
pgTela();
