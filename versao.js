/* Número da versão no topo (pedido do Pastor, 26/11/2026).
   Mostra a versão que a pessoa está VENDO (hora em que esta página foi publicada) no formato dia.mês.horaminuto.
   E se já existir uma versão mais nova publicada, a página se atualiza sozinha (uma vez), sem precisar apertar Ctrl+F5. */
(function(){
  function dois(n){return String(n).padStart(2,'0');}
  /* sempre no horário de Brasília, mesmo se o aparelho estiver em outro fuso */
  function brasilia(d){return new Date(d.getTime()-3*36e5);} /* ler com getUTC… */
  function fmt(d){d=brasilia(d);return 'Versão '+dois(d.getUTCDate())+'.'+dois(d.getUTCMonth()+1)+'.'+dois(d.getUTCHours())+dois(d.getUTCMinutes());}
  function pinta(d){var b=brasilia(d);document.querySelectorAll('[data-versao]').forEach(function(el){el.textContent=fmt(d);el.title='Publicada em '+dois(b.getUTCDate())+'/'+dois(b.getUTCMonth()+1)+'/'+b.getUTCFullYear()+' às '+dois(b.getUTCHours())+':'+dois(b.getUTCMinutes())+' (horário de Brasília)';el.hidden=false;});}
  /* tira o ?v= do endereço depois da atualização automática (fica limpo para compartilhar) */
  try{var u0=new URL(location.href);if(u0.searchParams.has('v')){u0.searchParams.delete('v');history.replaceState(null,'',u0.pathname+u0.search+u0.hash);}}catch(e){}
  var minha=new Date(document.lastModified);
  if(!isNaN(minha))pinta(minha);
  /* formulário preenchido e ainda não publicado: espera 15 min depois do último toque nele */
  var mexeu=0;['input','change'].forEach(function(t){document.addEventListener(t,function(){mexeu=Date.now();},true);});
  /* só no painel: avisa que esta tela ainda é a antiga enquanto um envio não deixa atualizar */
  function avisa(){
    if(!/painel/.test(location.pathname)||document.getElementById('versao-nova'))return;
    var d=document.createElement('div');d.id='versao-nova';d.setAttribute('role','status');d.textContent='Saiu um painel novo. Esta tela ainda é a antiga e se atualiza sozinha quando o envio terminar.';
    d.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:560px;margin:auto;padding:12px 16px;border-radius:8px;background:#fff6dc;color:#2b1802;border:2px solid #b58430;font-weight:700;text-align:center;box-shadow:0 6px 16px rgba(0,0,0,.45)';
    document.body.appendChild(d);
  }
  function conferir(){
    try{
      fetch(location.pathname+'?v='+Date.now(),{method:'HEAD',cache:'no-store'}).then(function(r){
        var lm=r.headers.get('last-modified');if(!lm)return;var nova=new Date(lm);if(isNaN(nova))return;
        if(isNaN(minha)){minha=nova;pinta(nova);return;}
        if(nova-minha>60000){
          /* não recarrega no meio de uma gravação, envio ou digitação: tenta de novo depois */
          if(Date.now()-mexeu<9e5)return;
          try{if(window.obpcOcupado&&window.obpcOcupado()){avisa();return;}}catch(e){}
          var k='obpc_atualizou',ult=0;try{ult=+sessionStorage.getItem(k)||0;}catch(e){}
          if(Date.now()-ult>120000){try{sessionStorage.setItem(k,String(Date.now()));}catch(e){}
            /* recarrega pedindo a página nova (o endereço com ?v= força o navegador a não usar a cópia antiga) */
            window.obpcSaindo=true;var u=new URL(location.href);u.searchParams.set('v',String(nova.getTime()));location.replace(u.toString());}
        }
      }).catch(function(){});
    }catch(e){}
  }
  conferir();setInterval(conferir,5*60000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)conferir();});
})();
