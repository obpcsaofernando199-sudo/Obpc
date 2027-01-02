/* PAINEL ÚNICO DA RÁDIO (30/12/2026). Pedido do Pastor: "um painel único com todas as funções da rádio, estilo RadioBOSS", mantendo o que já existe.
   Não há botão novo com lógica própria: ao abrir, as peças da aba da rádio e da mesa de estúdio mudam de lugar para uma tela cheia;
   ao fechar, cada uma volta para onde estava. Por isso tudo o que funciona lá funciona aqui.
   Em cima: o que está no ar e o microfone. Esquerda: o que vem. Meio: menu e a parte escolhida. Direita: fundo, efeitos e vinhetas. */
var UN_MENU=[['musicas','harpa','Músicas'],['youtube','video','YouTube'],['pedidos','email','Pedidos'],['gravacoes','microfone','Gravações'],['devocional','biblia','Devocional'],['programa','radio','Programa'],['roteiro','lapis','Roteiro'],['playlists','pasta','Playlists'],['enviar','celular','Enviar'],['horarios','relogio','Programação'],['mic','volume','Microfone']];
var _un=null,_unH='';
(function(){
  var e=document.createElement('div');e.id='un';e.hidden=true;
  e.innerHTML='<div class="un-top"><b>Rádio da igreja</b><span id="un-hora"></span><button class="btn bs" id="un-sai" onclick="unSai()">Voltar ao painel da igreja</button></div>'+
    '<div class="un-deck" id="un-deck"></div><div class="un-keys" id="un-keys"></div>'+
    '<div class="un-meio"><section class="un-seg un-cx"><h3>A seguir</h3><div class="un-rola"><div id="un-fila"></div><div id="un-lista"></div></div></section>'+
    '<div role="navigation" class="un-menu" aria-label="Partes da rádio">'+[['seguir','papel','A seguir','so-cel'],['teclas','sino','Vinhetas','so-cel']].concat(UN_MENU).map(function(m){return '<button data-u="'+m[0]+'" class="'+(m[3]||'')+'" onclick="unVai(\''+m[0]+'\')"><img src="icones/real/'+m[1]+'.webp" alt="" width="28" height="28"><span>'+m[2]+'</span></button>';}).join('')+'</div>'+
    '<section class="un-centro un-cx">'+UN_MENU.map(function(m){return '<div class="un-p" id="un-p-'+m[0]+'" hidden><h3>'+m[2]+'</h3></div>';}).join('')+'</section>'+
    '<section class="un-teclas un-cx"><h3>Vinhetas e efeitos</h3><div class="un-rola" id="un-teclas"></div></section></div>';
  pgE('rad-mesa').append(e);
  var r=document.createElement('time');r.id='un-resta';document.querySelector('#aba-rad .rdx-v1').append(r);
  /* fundo da voz sempre à vista: põe, troca e tira enquanto fala (31/12/2026) */
  var f=document.createElement('label');f.id='un-fl';f.innerHTML='<span>Fundo da minha voz</span><select id="un-fundo" onchange="radFundo(this.value)"><option value="">Sem fundo</option>'+[].map.call(document.querySelectorAll('.rdx-fun [data-f]'),function(b){return '<option value="'+b.dataset.f+'">'+b.textContent+'</option>';}).join('')+'</select>';pgE('rad-so').parentNode.before(f);
})();
function unCartao(id){return pgE(id).closest('.card');}
/* o que vai para onde */
function unPecas(){
  var q=function(s){return document.querySelector('#rad-mesa '+s);},d=function(s){return q('[data-s='+s+']');},l=d('louvores').querySelectorAll('.pg-2>section');
  return [['un-deck',q('.rdx-mic')],['un-deck',q('.rdx-visor')],['un-deck',pgE('pg-ja')],
    ['un-keys',q('.ms-md')],['un-keys',pgE('gv-cx')],['un-keys',d('vinhetas').querySelector('.rdx-ja')],
    ['un-fila',l[1]],['un-p-youtube',q('.pg-ytb')],['un-p-musicas',l[0]],['un-p-pedidos',d('pedidos')],
    ['un-p-gravacoes',pgE('gv-ed')],['un-p-gravacoes',pgE('ms-grv')],['un-p-gravacoes',pgE('rad-ouv')],
    ['un-p-devocional',d('devocional')],['un-p-programa',d('programa')],['un-p-roteiro',d('roteiro')],['un-p-mic',d('mic')],
    ['un-p-playlists',unCartao('rad-total')],['un-p-enviar',pgE('rad-nuvem')],['un-p-enviar',unCartao('rad-solte')],['un-p-horarios',unCartao('rad-hora')],
    ['un-teclas',q('.rdx-vin')],['un-teclas',d('fundo')],['un',pgE('pg-quer')]];
}
function unAbre(sim){
  if(!!_un===sim)return;
  var a=pgE('aba-rad');
  if(sim){
    var era=a.classList.contains('prog');if(!era)pgAbre(true);
    _un={era:era,volta:unPecas().map(function(p){var c=document.createComment('');p[1].before(c);pgE(p[0]).append(p[1]);return [c,p[1]];})};
    document.querySelectorAll('#un details.ms').forEach(function(d){d.open=true;});
    if(!_radGrvAb)radGrvAbre();
  }else{
    if(_gvEst||OBPCAoVivo.gravando()){showToast('Pare a gravação primeiro.');return;}
    if(_pgJa&&_pgJa.x.tipo==='youtube'){showToast('O vídeo precisa ficar à vista enquanto toca.');return;}
    /* na ordem contrária: quem estava dentro de outra peça volta depois dela */
    _un.volta.slice().reverse().forEach(function(v){v[0].replaceWith(v[1]);});
  }
  window.pgTodas=sim;pgE('pg-lista').value='-1'; /* aqui a lista de músicas já aparece cheia, sem precisar procurar */
  a.classList.toggle('un',sim);document.documentElement.classList.toggle('un-aberto',sim);pgE('un').hidden=!sim;
  if(sim){unVai('musicas');unSegue();pgE('un').scrollTop=0;}
  else{var era2=_un.era;_un=null;msPartes(true);if(!era2){_msModo='vivo';pgAbre(false);if(OBPCAoVivo.falando())pgTela();}}
  pgTela();msTela();
}
function unVai(q){
  if(!_un)return;
  if(q!=='youtube'&&_un.q==='youtube'&&_pgJa&&_pgJa.x.tipo==='youtube'){showToast('O vídeo precisa ficar à vista enquanto toca.');return;}
  _un.q=q;pgE('un').dataset.q=q;
  document.querySelectorAll('.un-menu button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.u===q);});
  UN_MENU.forEach(function(m){pgE('un-p-'+m[0]).hidden=m[0]!==q;});document.querySelector('.un-centro').scrollTop=0;
}
/* quem pede para mostrar uma parte (vídeo do YouTube, gravação pronta) acha o lugar dela aqui */
(function(){
  var ve=msVe;msVe=function(q){var d=ve(q);if(_un)unVai(q==='louvores'?'youtube':q);return d;};
  var gt=gvTela,tinha=false;gvTela=function(){gt();var t=!pgE('gv-ed').hidden;if(_un&&t&&!tinha)unVai('gravacoes');tinha=t;};
  /* fora do ar, "Tocar agora" no painel único vai direto para a rádio, sem microfone */
  var po=pgPoe;pgPoe=function(i,ja){var x=_pgAchou[i];if(_un&&ja&&x&&!OBPCAoVivo.falando()&&!msGravar()){radPoe({url:x.url,nome:x.nome,tipo:x.tipo,dur:x.dur},'"'+pgLimpo(x.nome)+'" entrou no ar na rádio.');return;}return po(i,ja);};
  /* trocar de aba do painel com ele aberto */
  var vai=ir;ir=function(id,el){
    var de=document.querySelector('.aba.on');
    if(_un&&id!=='rad'){unAbre(false);if(_un)return;} /* gravando ou com vídeo: fica aqui */
    if(id==='rad'&&de&&de.id!=='aba-rad')_unDe=de.id.slice(4);
    var r=vai.apply(this,arguments);if(id==='rad')unAuto();return r;
  };
})();
/* 31/12/2026, pedido do Pastor: a página da rádio e a mesa de estúdio numa tela só. A aba da rádio já abre aqui. */
var _unDe='dash';
function unAuto(){if(!window.OBPC_RADIO_SEPARADA&&!_un&&pgE('aba-rad').classList.contains('on'))unAbre(true);}
function unSai(){irPara(_unDe);}
if(!window.OBPC_RADIO_SEPARADA){['pg-abre','un-abre'].forEach(function(i){pgE(i).hidden=true;pgE(i).style.setProperty('display','none','important');});}
unAuto();
/* ---- a seguir: a programação de verdade, com a hora em que cada coisa entra ---- */
var UN_COR={musica:'Louvor',vinheta:'Vinheta',anuncio:'Anúncio',hora:'Hora certa',pregacao:'Palavra',gravacao:'Mensagem',devocional:'Devocional',aniv:'Aniversário'};
function unSegue(){
  if(!_un||document.hidden)return;
  var ar=OBPCAoVivo.falando()||msGravar(),h='';pgE('un').classList.toggle('com-fila',ar||_pg.fila.length>0);
  if(!OBPCAoVivo.falando()&&!radCfg().paga){
    var l=radLista(),c=radCfg(),m=radMando(),t=OBPCRadio.hora(),n=OBPCRadio.noAr(l,c,m,t);
    for(var i=0;n&&i<14;i++){
      var k=UN_COR[n.item.tipo]?n.item.tipo:'musica';
      h+='<div class="un-l t-'+k+(i?'':' on')+'"><time>'+(i?new Date(t).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}):'Agora')+'</time><span>'+radEsc(pgLimpo(n.item.nome))+'<small>'+UN_COR[k]+' · '+radTempo(n.item.dur)+'</small></span></div>';
      t+=Math.max(1,n.item.dur-n.pos)*1000;n=OBPCRadio.depois(l,c,m,t,n);
    }
  }
  if(!h)h='<p class="rdx-nada">'+(OBPCAoVivo.falando()?'Você está no ar. A programação volta sozinha quando sair.':'Nada na programação.')+'</p>';
  if(h!==_unH){_unH=h;pgE('un-lista').innerHTML=h;}
}
setInterval(unSegue,4000);
setInterval(function(){
  if(!_un)return;
  var n=OBPCRadio.noAr(radLista(),radCfg(),radMando(),OBPCRadio.hora());
  pgE('un-resta').textContent=n&&!radCfg().paga?'Falta '+radTempo(Math.max(0,n.item.dur-n.pos)):'';
  pgE('un-hora').textContent=new Date(OBPCRadio.hora()).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
  var k=document.querySelector('.un-menu [data-u=pedidos]'),p=_pgPed.length;k.dataset.n=p||'';
  var u=pgE('un-lista').firstElementChild;if(n&&u&&u.classList.contains('on')&&u.querySelector('span').firstChild.data!==pgLimpo(n.item.nome))unSegue();
},1000);
