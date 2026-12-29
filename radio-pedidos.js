/* PEDIR LOUVOR (29/12/2026, pedido do Pastor). O ouvinte pede no site; o pedido aparece só na tela "Programa ao vivo" do painel.
   Fica em /obpc_aovivo/ped/<id> = {n: primeiro nome, l: louvor, r: recado, k: ts da música na rádio (se achou), t: hora do servidor}.
   Sem telefone nem sobrenome. O painel apaga o que tem mais de 24 horas. */
var OBPCPedidos=(function(){
  'use strict';
  var URL0='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc_aovivo',ESPERA=5*60000,k=0;
  function limpo(t){return String(t||'').replace(/(\s*\(\d+\)|\s*-\s*c[oó]pia)+\s*$/i,'').trim();}
  function sem(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
  function el(i){return document.getElementById(i);}
  function lem(c,v){try{if(v===undefined)return localStorage.getItem('obpcped_'+c)||'';localStorage.setItem('obpcped_'+c,v);}catch(e){}return '';}
  function aviso(t,ruim){var e=el('ped-st');if(e){e.textContent=t;e.className=ruim?'ruim':'';}}
  function abre(){
    k=0;
    abrirJanela('<form class="janela-txt ped" id="ped"><h3>Pedir louvor</h3>'+
      '<label>Seu primeiro nome<input id="ped-n" maxlength="20" autocomplete="given-name" required></label>'+
      '<label>Louvor que você quer ouvir<input id="ped-l" maxlength="80" autocomplete="off" required></label><div id="ped-ach"></div>'+
      '<label>Recado (se quiser)<input id="ped-r" maxlength="140" autocomplete="off"></label>'+
      '<p id="ped-st" role="status"></p><div class="ped-b"><button type="submit" id="ped-ok">Enviar pedido</button><button type="button" id="ped-x">Fechar</button></div></form>');
    el('ped-n').value=lem('nome');el('ped-x').onclick=fecharJanela;el('ped').onsubmit=manda;
    el('ped-l').oninput=function(){k=0;acha(this.value);};
    el(lem('nome')?'ped-l':'ped-n').focus();
  }
  /* sugestões da lista da rádio, para o nome chegar certo */
  function acha(v){
    var q=sem(v).split(/\s+/).filter(function(x){return x.length>1;}),ja={},c=el('ped-ach');c.textContent='';if(!q.length)return;
    RPROPRIA.louvores().filter(function(x){var n=sem(x.nome),b=n.replace(/[^a-z0-9]/g,'').slice(0,40);if(!q.every(function(p){return n.indexOf(p)>=0;})||ja[b])return false;return ja[b]=true;}).slice(0,5).forEach(function(x){
      var b=document.createElement('button');b.type='button';b.textContent=limpo(x.nome);
      b.onclick=function(){el('ped-l').value=limpo(x.nome).slice(0,80);k=x.ts;c.textContent='';el('ped-r').focus();};c.appendChild(b);
    });
  }
  async function manda(e){
    e.preventDefault();
    var n=el('ped-n').value.trim().split(/\s+/)[0].slice(0,20),l=el('ped-l').value.trim().slice(0,80),r=el('ped-r').value.trim().slice(0,140),ult=+lem('hora')||0,falta=ult+ESPERA-Date.now();
    if(!n||!l)return aviso('Escreva o seu nome e o louvor.',1);
    if(/(\d[\s().-]*){8,}/.test(l+' '+r))return aviso('Não escreva número de telefone: outras pessoas podem ver.',1);
    if(falta>0&&falta<=ESPERA)return aviso('Seu pedido já foi. Espere '+Math.ceil(falta/60000)+' min para pedir outro.',1);
    var bt=el('ped-ok'),o={};bt.disabled=true;aviso('Enviando…');
    o['ped/p'+Date.now()+Math.random().toString(36).slice(2,6)]=Object.assign({n:n,l:l,t:{'.sv':'timestamp'}},r?{r:r}:{},k?{k:k}:{});
    try{
      var x=await fetch(URL0+'.json',{method:'PATCH',body:JSON.stringify(o)});if(!x.ok)throw 0;
      lem('nome',n);lem('hora',Date.now());
      var vivo=RPROPRIA.vivo();if(el('ped'))el('ped').innerHTML='<h3>Pedido enviado</h3><p>'+(vivo?'O apresentador já recebeu. Continue ouvindo.':'O apresentador vê quando o programa ao vivo começar.')+'</p><div class="ped-b"><button type="button" onclick="fecharJanela()">Fechar</button></div>';
    }catch(err){bt.disabled=false;aviso('Não foi. Veja a internet e tente de novo.',1);}
  }
  return {abre:abre};
})();
