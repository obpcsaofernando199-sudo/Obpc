/* DEVOCIONAL (mesa de estúdio). Pedido do Pastor, 29/12/2026: palavra curta no meio da programação.
   Um toque: o louvor abaixa, entra "Ouça agora uma palavra de Deus para o seu coração, com o Pastor Sérgio Costa", e o microfone abre sozinho.
   Outro toque: "Você ouviu a palavra de Deus, com o Pastor Sérgio Costa", uma vinheta, e a programação volta.
   O fundo musical vai do começo ao fim. Fica guardado (radio_lista, tipo 'devocional', off:1) e só entra na programação quando ele aprova.
   No modo Gravar é igual, sem ir ao ar. FORA DO AR continua cortando na hora.
   Fundo "hino": Em Jesus amigo temos, melodia de Charles C. Converse (1868), domínio público; arranjo próprio. */
/* _dv = {passo: 'liga' | 'abre' | 'fala' | 'fecha' | 'sai', voz, vivo (vai ao ar), meio (já estava no ar), a (onde começou, em picos), fundo (o de antes)} */
var _dv=null,_dvCalmo=false,_dvPend=[],_dvHtml='';
function dvNome(){return 'Devocional '+new Date().toLocaleDateString('pt-BR').slice(0,5)+' '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}).replace(':','h');}
function dvSom(q){return 'radio-musicas/devocional2-'+q+'-'+_dv.voz+'.mp3?v=1';}
function dvPonto(){var g=OBPCAoVivo.gravado();return g?g.picos.length:0;}
function dvPoeFundo(n){if(OBPCAoVivo.ajuste.fundo!==n)radFundo(n);}
function dvComeca(){
  if(_dv)return;
  var g=msGravar(),ja=!g&&OBPCAoVivo.falando();
  if(_radTeste){showToast('Espere o teste do microfone acabar.');return;}
  if(g&&_gvEst||ja&&!OBPCAoVivo.aberto()){showToast(g?'Pare a gravação primeiro.':'Espere o microfone abrir.');return;}
  if(!ja&&mcFalta(dvComeca))return; /* confere o microfone antes (radio-confere.js) */
  if(g&&_gv){if(!confirm('Há uma gravação que não foi guardada. Apagar?'))return;gvCala();gvTiraAqui(_gv.ts);_gv=null;}
  var v=pgE('dv-voz').value||(radLembra('dvult')==='homem'?'mulher':'homem');radLembra('dvult',v);
  var d=_dv={passo:'liga',voz:v,vivo:!g,meio:ja,a:0,fundo:OBPCAoVivo.ajuste.fundo};_dvCalmo=false;
  fetch(dvSom('abre'));fetch(dvSom('fim')); /* já deixa as mensagens no aparelho */
  if(ja){ /* no meio do programa: o que estiver tocando abaixa, e a gravação do devocional começa daqui */
    OBPCAoVivo.mudo(true);if(_pgJa){pgSolta();OBPCAoVivo.paraDeTocar(true);}OBPCAoVivo.separa(true);
    d.passo='abre';dvPoeFundo(pgE('dv-fundo').value);dvTela();pgTela();pgAvisa();
    setTimeout(function(){if(_dv!==d)return;d.a=dvPonto();dvAbre(d);},2300);return;
  }
  OBPCAoVivo.ajuste.mudo=true;dvPoeFundo(pgE('dv-fundo').value);
  if(g){_gvDv=1;_gvPara=0;gvGrava();}else radVivo();
  if(g?_gvEst!=='liga':!OBPCAoVivo.falando()){dvSaiu();_gvDv=0;radFundo('');return;}
  dvTela();
}
/* o microfone abriu (e, ao vivo, a rádio já recebeu o começo) */
function dvLigou(){
  var d=_dv;OBPCAoVivo.ajuste.mudo=false;if(!d||d.passo!=='liga')return false;
  OBPCAoVivo.mudo(true);OBPCAoVivo.separa(true);d.passo='abre';dvTela();setTimeout(function(){dvAbre(d);},1500);return true;
}
/* vigia: se a mensagem travar, não deixa ele esperando */
function dvToca(d,q,ok){
  var foi=false;function fim(){if(foi)return;foi=true;clearTimeout(t);if(_dv===d)ok();}
  var t=setTimeout(function(){if(_dv===d)OBPCAoVivo.paraDeTocar();fim();},16000);
  if(!OBPCAoVivo.toca(dvSom(q),function(s){if(s.fim){if(s.erro)showToast('A mensagem não abriu.');fim();}else if(_dv===d&&s.dur){d.resta=Math.ceil(s.dur-s.pos);dvTela();}},true))fim();
}
function dvAbre(d){
  if(_dv!==d||d.passo!=='abre')return;
  dvToca(d,'abre',function(){d.resta=0;setTimeout(function(){if(_dv!==d)return;OBPCAoVivo.mudo(false);d.passo='fala';d.t=Date.now();dvTela();pgTela();},500);});
}
function dvTermina(){
  var d=_dv;if(!d||d.passo!=='fala')return;
  if(_gvEst==='pausa')gvPausa();
  if(_pgJa){pgSolta();OBPCAoVivo.paraDeTocar(true);}
  OBPCAoVivo.mudo(true);d.passo='fecha';dvTela();pgTela();
  setTimeout(function(){if(_dv!==d)return;dvToca(d,'fim',function(){
    d.passo='sai';d.resta=0;dvTela();
    /* o hino sobe um pouco e vai sumindo; esse fim também dá tempo de tudo chegar a quem ouve */
    setTimeout(function(){if(_dv!==d)return;OBPCAoVivo.fundo('',true).catch(function(){});},2000);
    setTimeout(function(){dvFim(d,0);},7000);
  });},700);
}
function dvFim(d,n){
  if(_dv!==d)return;
  if(d.vivo&&d.atraso&&n<16){setTimeout(function(){dvFim(d,n+1);},500);return;} /* internet lenta: espera até 8 s */
  if(!d.vivo){gvPara();return;}
  var g=OBPCAoVivo.gravado();if(g)dvGuarda(Object.assign(g,{a:d.a,b:g.picos.length}));
  if(!d.meio){_dvCalmo=!d.atraso;OBPCAoVivo.sairTodos();return;}
  /* estava no meio do programa: passa a vinheta e o microfone abre de novo */
  _dv=null;OBPCAoVivo.separa(false);dvPoeFundo(d.fundo);dvTela();
  var v=radProntas().filter(function(x){return x.curta;});v=v[Math.floor(Math.random()*v.length)];
  if(!v||!pgToca({url:v.url,nome:v.nome,tipo:'vinheta'})){OBPCAoVivo.mudo(false);pgTela();pgAvisa();}
}
function dvCancela(){
  var d=_dv;if(!d)return;
  if(d.meio){_dv=null;OBPCAoVivo.separa(false);OBPCAoVivo.paraDeTocar();dvPoeFundo(d.fundo);OBPCAoVivo.mudo(false);dvTela();pgTela();pgAvisa();}
  else if(d.vivo)radSai();else gvPara();
}
/* saiu do ar ou parou de gravar, por qualquer motivo */
function dvSaiu(){OBPCAoVivo.ajuste.mudo=false;_dv=null;_dvCalmo=false;dvTela();}

/* ---- guardar: primeiro neste aparelho, depois na nuvem. Se a internet falhar, fica o botão de tentar de novo ---- */
async function dvGuarda(g){
  var x={dv:1,ts:Date.now(),nome:dvNome(),tipo:'devocional',blob:g.blob,dur:(g.b-g.a)*GV_P/g.taxa};
  try{x.blob=await gvCorta(g);}catch(e){}
  try{x.sep=await mxCorta(g.sep,g.a,g.b);}catch(e){}
  _dvPend.push(x);dvPendTela();radLocBanco(function(b){b.put(x);}).catch(function(){});dvEnvia(x.ts);
}
async function dvEnvia(ts){
  var x=_dvPend.find(function(y){return y.ts===ts;}),b=document.querySelector('#dv-p [data-p="'+ts+'"]');if(!x||!b||b.disabled)return;
  var ok=await radGrvGuarda(x,b);if(!ok){b.textContent='Guardar de novo';return;}
  if(x.sep)mxGuarda(ok,x.sep);
  _dvPend=_dvPend.filter(function(y){return y!==x;});gvTiraAqui(ts);dvPendTela();
}
function dvPendTela(){
  var c=pgE('dv-p');[].slice.call(c.children).forEach(function(e){if(!_dvPend.some(function(x){return x.ts===+e.dataset.x;}))e.remove();});
  _dvPend.forEach(function(x){if(c.querySelector('[data-x="'+x.ts+'"]'))return;var e=document.createElement('div');e.className='rdx-gv';e.dataset.x=x.ts;e.innerHTML='<b>'+radEsc(x.nome)+'</b><small>'+radTempo(x.dur)+' · guardado neste aparelho</small><button class="btn bs" data-p="'+x.ts+'" onclick="dvEnvia('+x.ts+')">Guardar de novo</button>';c.append(e);});
}
radLocBanco(function(b){return b.getAll();}).then(function(l){(l||[]).forEach(function(x){if(x.dv===1&&!x.g&&!_dvPend.some(function(y){return y.ts===x.ts;}))_dvPend.push(x);});dvPendTela();dvLista(radLista());}).catch(function(){});
function dvVai(){dvLista(radLista());showToast('Devocional guardado. Ouça e clique em Aprovar.');}

/* ---- a lista: ouvir, aprovar, tirar ---- */
function dvLista(l){
  var c=pgE('dv-l'),at=document.activeElement;if(at&&c.contains(at)&&at.tagName==='INPUT')return;
  l=l.filter(function(x){return x.tipo==='devocional';}).sort(function(a,b){return b.ts-a.ts;});var lig=l.filter(function(x){return !x.off;}).length,fal=l.length-lig;
  if(!_dv)pgE('dv-n').textContent=fal?fal+(fal>1?' esperando a sua aprovação':' esperando a sua aprovação'):lig?lig+' na programação':'';
  var h=l.map(function(x){
    var on=!x.off;return '<div class="rdx-gv'+(on?' on':'')+'"><label class="rdx-gt"><span>Título</span><input value="'+radEsc(x.nome)+'" maxlength="80" onchange="radGrvNome('+x.ts+',this.value)" onkeydown="if(event.key===\'Enter\')this.blur()"></label><small>'+radTempo(x.dur)+' · '+(on?'Aprovado, está na programação':'Ainda não aprovado')+'</small><div class="rdx-gb"><button class="btn bs" onclick="radGrvOuvir('+x.ts+')">'+(_radGrvOuve===x.ts?'Parar':'Ouvir')+'</button>'+(window.mxBotao?mxBotao(x.ts):'')+
      '<button class="btn bs'+(on?'':' gv-ok')+'" onclick="radGrvLiga('+x.ts+','+!on+')">'+(on?'Tirar da programação':'Aprovar')+'</button><button class="rdx-x" onclick="radApaga('+x.ts+')">Excluir</button></div></div>';
  }).join('')||'<p class="rdx-nada">Nenhum devocional ainda. Quando você terminar um, ele aparece aqui.</p>';
  if(c.dataset.h!==h){c.dataset.h=h;c.innerHTML=h;}
}

/* ---- a tela ---- */
var DV_T={liga:['LIGANDO','O microfone está abrindo.'],abre:['ESPERE','Está tocando a mensagem de abertura. O microfone abre sozinho.'],fala:['PODE FALAR','O microfone está aberto.'],fecha:['MICROFONE FECHADO','Está tocando a mensagem de despedida.'],sai:['TERMINANDO','O hino está sumindo. Não precisa fazer nada.']};
function dvTela(){
  var d=_dv,p=d?d.passo:'',g=msGravar();
  pgE('dv-cx').className='dv-cx'+(p?' '+p:'');pgE('dv-t').textContent=p?DV_T[p][0]+(d.resta?' '+d.resta:''):'';
  pgE('dv-d').textContent=p?(p==='abre'&&d.vivo&&!d.meio&&!d.resta?'A música da rádio está abaixando.':DV_T[p][1]):g?'Entra a mensagem de abertura e o microfone abre sozinho. Nada vai ao ar.':'O louvor abaixa, entra a mensagem de abertura e o microfone abre sozinho.';
  pgE('dv-ir').textContent=g?'GRAVAR UM DEVOCIONAL':'FAZER UM DEVOCIONAL AO VIVO';pgE('dv-ir').hidden=!!p;pgE('dv-fim').hidden=p!=='fala';pgE('dv-nao').hidden=p!=='liga'&&p!=='abre';
  document.querySelector('.dv-op').hidden=!!p;
  if(p&&pgE('aba-rad').classList.contains('prog'))document.querySelector('[data-s=devocional]').open=true;
}
(function(){var f=OBPCAoVivo.falar;OBPCAoVivo.falar=function(cb){return f(function(s){if(_dv&&s.atraso!==undefined)_dv.atraso=s.atraso;cb(s);});};})();
(function(){var f=msTela;msTela=function(){f();dvTela();};})();
pgE('dv-voz').value=radLembra('dvvoz');pgE('dv-fundo').value=radLembra('dvfundo')||'hino';
dvTela();
