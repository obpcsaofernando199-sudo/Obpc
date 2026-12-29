/* LIBERAR A EQUIPE (29/12/2026, pedido do Pastor): cartão da aba "TV e cultos" do painel.
   Ele abre por um tempo e o Estúdio de Mídia entra sem senha. A hora de fechar fica guardada e é conferida na nuvem (nuvem-worker.js). */
(function(g){
  'use strict';
  function $(i){return document.getElementById(i);}
  var N=g.OBPCNuvem,ate=0,indo=false,aba=$('aba-clt');
  if(!N||!$('eq-card'))return;
  function hora(t){return new Date(t).toTimeString().slice(0,5);}
  function mostra(){
    var a=ate>Date.now();if(!a)ate=0;
    $('eq-est').textContent=a?'Equipe LIBERADA até '+hora(ate):'Equipe fechada. Só entra quem tem a senha.';$('eq-est').style.color=a?'#14712f':'';
    /* pelo estilo: o tema do painel passa por cima do hidden */
    [['eq-tempo',!a],['eq-abre',!a],['eq-mais',a],['eq-fecha',a]].forEach(function(p){$(p[0]).hidden=!p[1];$(p[0]).style.setProperty('display',p[1]?'inline-block':'none','important');});
  }
  function ve(){if(indo||document.hidden||!aba.classList.contains('on'))return;N.equipe().then(function(a){if(!indo){ate=a;mostra();}});}
  function faz(h,texto){
    if(indo)return;indo=true;$('eq-est').textContent=texto;['eq-abre','eq-mais','eq-fecha'].forEach(function(i){$(i).disabled=true;});
    function fim(){indo=false;['eq-abre','eq-mais','eq-fecha'].forEach(function(i){$(i).disabled=false;});}
    N.libera(h).then(function(a){ate=a;fim();mostra();},function(e){fim();mostra();$('eq-est').textContent='Não deu certo: '+(e&&e.message||'erro')+'. '+(ate?'A equipe continua liberada até '+hora(ate)+'.':'A equipe continua fechada.');$('eq-est').style.color='#a32116';});
  }
  $('eq-abre').onclick=function(){faz(+$('eq-h').value,'Liberando…');};
  $('eq-mais').onclick=function(){faz(Math.min(12,(ate-Date.now())/36e5+1),'Aumentando o tempo…');};
  $('eq-fecha').onclick=function(){faz(0,'Fechando…');};
  new MutationObserver(ve).observe(aba,{attributes:true,attributeFilter:['class']});
  setInterval(ve,20000);document.addEventListener('visibilitychange',ve);ve();
})(window);
