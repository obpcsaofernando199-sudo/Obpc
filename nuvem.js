/* NUVEM DA IGREJA (Cloudflare grátis, worker nuvem-worker.js). Painel e Estúdio enviam por aqui.
   OBPCNuvem.envia(blob,{pasta,nome,prog}) devolve {secure_url, bytes}, como a Cloudinary devolvia; prog recebe de 0 a 1.
   OBPCNuvem.ligada só fica true quando ela responde: antes disso o envio-midia.js usa os outros caminhos.
   Não carregar no index.html: visitante não tem a senha.
   A senha de envio é pedida uma vez e fica só neste aparelho. */
(function(g){
  'use strict';
  var URLN='https://obpc-nuvem.serfico21.workers.dev',PARTE=8*1048576,pedindo=null,perg=null;
  function guarda(v){try{if(v===undefined)return localStorage.getItem('obpc_nuvem_senha')||'';if(v)localStorage.setItem('obpc_nuvem_senha',v);else localStorage.removeItem('obpc_nuvem_senha');}catch(e){}return v||'';}
  /* a nuvem nova já está no ar? */
  function pronta(){return perg||(perg=fetch(URLN+'/',{cache:'no-store'}).then(function(r){return r.ok?r.json():{};}).then(function(j){return j.info==='obpc-nuvem';}).catch(function(){return false;}).then(function(x){eu.ligada=x;if(!x)setTimeout(function(){perg=null;},30000);return x;}));}
  function confere(s){return fetch(URLN+'/confere',{method:'POST',headers:{'X-Senha':encodeURIComponent(s)}}).then(function(r){if(r.status===401)return false;if(!r.ok)throw new Error('a nuvem não respondeu');return true;});}
  /* vários envios juntos esperam a mesma janelinha */
  function senha(){
    if(guarda())return Promise.resolve(guarda());
    return pedindo||(pedindo=new Promise(function(ok,erro){
      var d=document.createElement('dialog');d.style.cssText='margin:auto;max-width:min(420px,92vw);padding:22px;border:3px solid #b58430;border-radius:10px;background:#fff6dc;color:#2b1802;font:600 1.1rem/1.4 inherit';
      d.innerHTML='<form method="dialog"><label for="nv-s">Senha da nuvem</label><input id="nv-s" type="password" autocomplete="current-password" style="display:block;width:100%;box-sizing:border-box;margin:.5rem 0;padding:.7rem;font-size:1.1rem"><div id="nv-e" role="alert" style="min-height:1.4em;color:#8f1006"></div><button value="ok" style="padding:.7rem 1.4rem;font-size:1.05rem;font-weight:700">Entrar</button> <button type="button" style="padding:.7rem 1rem;font-size:1.05rem">Cancelar</button></form>';
      document.body.appendChild(d);
      var i=d.querySelector('input'),e=d.querySelector('#nv-e');
      function fim(f,v){d.close();d.remove();pedindo=null;f(v);}
      d.querySelector('form').onsubmit=function(ev){ev.preventDefault();var s=i.value.trim();if(!s)return;e.textContent='Conferindo…';confere(s).then(function(x){if(x){guarda(s);fim(ok,s);}else{e.textContent='Senha errada. Tente de novo.';i.select();}},function(){e.textContent='A nuvem não respondeu. Tente de novo.';});};
      d.querySelector('button[type=button]').onclick=function(){fim(erro,new Error('faltou a senha da nuvem'));};
      d.oncancel=function(ev){ev.preventDefault();fim(erro,new Error('faltou a senha da nuvem'));};
      d.showModal();
    }));
  }
  /* painel.html?nuvem=CODIGO : ele escolhe a senha, uma vez só */
  function cria(cod){
    var d=document.createElement('dialog');d.style.cssText='margin:auto;max-width:min(420px,92vw);padding:22px;border:3px solid #b58430;border-radius:10px;background:#fff6dc;color:#2b1802;font:600 1.1rem/1.4 inherit';
    d.innerHTML='<form method="dialog"><label for="nv-c">Escolha a senha da nuvem</label><p style="font-weight:400;margin:.4rem 0">Ela serve para enviar músicas e vídeos. Anote num papel.</p><input id="nv-c" type="text" autocomplete="off" autocapitalize="off" style="display:block;width:100%;box-sizing:border-box;margin:.5rem 0;padding:.7rem;font-size:1.1rem"><div id="nv-m" role="alert" style="min-height:1.4em;color:#8f1006"></div><button style="padding:.7rem 1.4rem;font-size:1.05rem;font-weight:700">Guardar senha</button></form>';
    document.body.appendChild(d);var m=d.querySelector('#nv-m');
    d.querySelector('form').onsubmit=function(ev){ev.preventDefault();var s=d.querySelector('input').value.trim();
      if(s.length<6){m.textContent='Use 6 letras ou números, ou mais.';return;}
      m.textContent='Guardando…';fetch(URLN+'/cria-senha',{method:'POST',headers:{'X-Codigo':cod},body:s}).then(function(r){return r.json();}).then(function(j){
        if(!j.ok){m.textContent=(j.error&&j.error.message)||'Não deu certo. Tente de novo.';return;}
        guarda(s);history.replaceState(null,'',location.pathname+location.hash);d.innerHTML='<p style="margin:0 0 1rem">Senha guardada. A nuvem está pronta.</p><form method="dialog"><button style="padding:.7rem 1.4rem;font-size:1.05rem;font-weight:700">Continuar</button></form>';
      }).catch(function(){m.textContent='A nuvem não respondeu. Tente de novo.';});};
    d.showModal();
  }
  /* denovo:true = falha da internet, vale tentar outra vez */
  function manda(rota,q,corpo,s,prog){return new Promise(function(ok,erro){
    var x=new XMLHttpRequest(),t=null;
    function sai(m,denovo){clearTimeout(t);var e=new Error(m);e.denovo=denovo;erro(e);}
    function vigia(seg){clearTimeout(t);t=setTimeout(function(){x.abort();sai('a internet parou',true);},seg*1000);}
    x.open('POST',URLN+'/'+rota+'?'+new URLSearchParams(q));x.setRequestHeader('X-Senha',encodeURIComponent(s));
    x.upload.onprogress=function(e){vigia(75);if(prog&&e.lengthComputable)prog(e.loaded);};
    x.upload.onload=function(){vigia(180);};
    x.onload=function(){var j={};try{j=JSON.parse(x.responseText);}catch(e){}if(x.status===200){clearTimeout(t);return ok(j);}if(x.status===401)guarda('');sai((j.error&&j.error.message)||'erro '+x.status,x.status===429||x.status>=500&&x.status!==507);};
    x.onerror=function(){sai('sem internet',true);};
    vigia(75);x.send(corpo);
  });}
  async function insiste(f){for(var n=1;;n++){try{return await f();}catch(e){if(!e.denovo||n>3)throw e;await new Promise(function(ok){setTimeout(ok,n*3000);});}}}
  async function envia(blob,o){
    if(!await pronta())throw new Error('a nuvem nova ainda não está ligada');
    var s=await senha(),q={pasta:o.pasta||'geral',nome:o.nome||blob.name||'arquivo'},tam=blob.size,prog=o.prog||function(){};
    function anda(b){prog(Math.min(1,b/tam));}
    if(tam<=PARTE)return insiste(function(){return manda('envia',q,blob,s,anda);});
    var c=await insiste(function(){return manda('partes',{pasta:q.pasta,nome:q.nome,tam:tam},null,s);}),partes=[];
    for(var n=1,i=0;i<tam;n++,i+=PARTE)partes.push(await insiste(function(){return manda('parte',{chave:c.chave,id:c.id,n:n},blob.slice(i,i+PARTE),s,function(b){anda(i+b);});}));
    return insiste(function(){return manda('junta',{chave:c.chave,id:c.id},JSON.stringify(partes),s);});
  }
  function minha(u){return String(u||'').indexOf(URLN+'/')===0;}
  async function apaga(urls){urls=urls.filter(minha);if(!urls.length)return [];var s=await senha();return (await manda('apaga',{},JSON.stringify({urls:urls}),s)).resultado;}
  var eu=g.OBPCNuvem={ligada:false,pronta:pronta,envia:envia,apaga:apaga,minha:minha,
    /* confere a senha da equipe (pede, se este aparelho ainda não tem). Falha se a pessoa desistir */
    entra:async function(){for(;;){if(await confere(await senha()))return true;guarda('');}}};
  pronta().then(function(x){var c=new URLSearchParams(location.search).get('nuvem');if(x&&c)cria(c);});
})(window);
