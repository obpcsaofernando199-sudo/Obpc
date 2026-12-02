/* Botão SAIR em destaque (pedido do Pastor, 02/12/2026).
   A página fica "presa": o botão Voltar do celular e o fechar da aba pedem confirmação.
   Só sai de vez pelo botão vermelho "Sair". (O navegador não deixa bloquear 100%: no fechar da aba ele mostra o aviso dele.) */
(function(){
  if(window.__obpcSair)return;window.__obpcSair=1;
  var travas=0,saindo=false;
  window.obpcSaindo=false;
  function livre(){return saindo||window.obpcSaindo;}
  var css='.obpc-sair{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:999px;border:2px solid #fff;background:#DC2626;color:#fff;font:800 14px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.3px;box-shadow:0 6px 18px rgba(0,0,0,.45);cursor:pointer}'+
    '.obpc-sair.obpc-sair-fixo{position:static}.obpc-sair:hover{background:#B91C1C}.obpc-sair:focus-visible{outline:3px solid #FDE68A;outline-offset:2px}'+
    '.obpc-sair-fundo{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px}'+
    '.obpc-sair-cx{background:#fff;color:#111;border-radius:18px;max-width:340px;width:100%;padding:22px 18px;text-align:center;font:500 16px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,.5)}'+
    '.obpc-sair-cx b{display:block;font-size:20px;margin-bottom:6px}'+
    '.obpc-sair-bts{display:flex;gap:10px;margin-top:16px}.obpc-sair-bts button{flex:1;padding:13px 10px;border-radius:999px;border:0;font:800 16px/1 system-ui,sans-serif;cursor:pointer}'+
    '.obpc-sair-sim{background:#DC2626;color:#fff}.obpc-sair-nao{background:#E5E7EB;color:#111}'+
    '@media print{.obpc-sair{display:none!important}}';
  function monta(){
    if(document.querySelector('.obpc-sair'))return;
    var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    var b=document.createElement('button');b.type='button';b.className='obpc-sair';b.innerHTML='<span aria-hidden="true">⏻</span> Sair';b.setAttribute('aria-label','Sair');
    b.onclick=pergunta;var lugar=document.querySelector('[data-sair-aqui]');if(lugar){b.classList.add('obpc-sair-fixo');lugar.appendChild(b);}else document.body.appendChild(b);
  }
  var aberto=null;
  function pergunta(){
    if(aberto)return;
    var f=document.createElement('div');f.className='obpc-sair-fundo';f.setAttribute('role','dialog');f.setAttribute('aria-modal','true');
    f.innerHTML='<div class="obpc-sair-cx"><b>Deseja sair?</b>Toque em <strong>Sair</strong> para fechar.<div class="obpc-sair-bts"><button type="button" class="obpc-sair-nao">Ficar</button><button type="button" class="obpc-sair-sim">Sair</button></div></div>';
    f.querySelector('.obpc-sair-nao').onclick=fecha;
    f.addEventListener('click',function(e){if(e.target===f)fecha();});
    f.querySelector('.obpc-sair-sim').onclick=sair;
    document.body.appendChild(f);aberto=f;try{f.querySelector('.obpc-sair-nao').focus();}catch(e){}
  }
  function fecha(){if(aberto){aberto.remove();aberto=null;}}
  function sair(){
    /* não sai no meio de uma gravação ou envio */
    try{if(window.obpcOcupado&&window.obpcOcupado()&&!confirm('Tem uma gravação ou envio em andamento. Sair mesmo assim?'))return;}catch(e){}
    saindo=true;window.obpcSaindo=true;fecha();
    try{window.close();}catch(e){}
    setTimeout(function(){
      /* se a aba não fechou: volta para antes do site (sai dele) */
      if(history.length>1){history.go(-(travas+1));}
      setTimeout(function(){document.body.innerHTML='<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;padding:24px;text-align:center;font:600 18px/1.4 system-ui,sans-serif;background:#0A0B0F;color:#F4F1EA">Você saiu. 🙏<br>Pode fechar esta aba.<a href="'+location.pathname+'" style="color:#D6B266;font-size:15px">Voltar</a></div>';},700);
    },250);
  }
  /* botão Voltar do celular: em vez de sair, pergunta */
  function trava(){if(livre())return;try{history.pushState({obpcTrava:++travas},'',location.href);}catch(e){}}
  var armado=false;
  function arma(){if(armado)return;armado=true;trava();}
  ['pointerdown','keydown','touchstart'].forEach(function(t){window.addEventListener(t,arma,{once:true,passive:true,capture:true});});
  var hashAnt=location.hash;window.addEventListener('hashchange',function(){hashAnt=location.hash;});
  window.addEventListener('popstate',function(){if(livre())return;if(location.hash!==hashAnt){hashAnt=location.hash;return;}travas=Math.max(0,travas-1);trava();pergunta();});
  /* fechar a aba / recarregar: o navegador mostra o aviso dele. Links do próprio site não perguntam. */
  var interno=0;
  document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;if(a.target&&a.target!=='_self')return;try{var u=new URL(a.href,location.href);if(u.origin===location.origin||/^(mailto|tel|whatsapp|intent):/.test(u.protocol))interno=Date.now();}catch(x){}},true);
  window.addEventListener('beforeunload',function(e){if(livre()||Date.now()-interno<3000)return;e.preventDefault();e.returnValue='';return '';});
  if(document.body)monta();else document.addEventListener('DOMContentLoaded',monta);
})();
