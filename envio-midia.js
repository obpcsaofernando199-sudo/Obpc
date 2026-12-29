/* Envio de fotos e vídeos da igreja (29/12/2026). Usado pelo site, painel, Estúdio, banners e galeria.
   Em 29/12/2026 a conta da nuvem (Cloudinary dm0egn0ks) apareceu desativada: nada subia e nada do que estava lá abria.
   Ordem do envio: 1) nuvem própria da igreja (nuvem.js, quando estiver ligada); 2) Cloudinary, se a conta estiver ativa;
   3) só fotos: ImgBB. Vídeo e áudio sem nuvem devolvem um erro claro (e.nuvem=true) e ficam guardados no aparelho. */
(function(){
  'use strict';
  var CONTA='dm0egn0ks',API='https://api.cloudinary.com/v1_1/'+CONTA+'/',AMOSTRA='https://res.cloudinary.com/'+CONTA+'/image/upload/sample.jpg';
  var CHAVE='obpc_nuvem_estado',IMGBB='882bf38d3bf05650732a78da66c23568'; /* a mesma chave que o painel já usava */
  /* vídeos que estavam na nuvem parada e têm cópia no próprio site */
  var COPIAS={yil1ytqnlg69uqkr0x17:{url:'fotos-real/campanha-2027-nomes.mp4',thumb:'fotos-real/campanha-2027-nomes.jpg'}};
  var est={parada:true,t:0},ouvintes=[],perg=null;
  try{var g=JSON.parse(localStorage.getItem(CHAVE)||'null');if(g&&typeof g.parada==='boolean')est=g;}catch(e){}
  function muda(p){var outro=est.parada!==p;est={parada:p,t:Date.now()};try{localStorage.setItem(CHAVE,JSON.stringify(est));}catch(e){}if(outro)ouvintes.forEach(function(f){try{f(p);}catch(e){}});return p;}
  /* pergunta à nuvem se a conta está ativa (resposta vale 5 min). Sem internet, fica como estava. */
  function parada(){
    if(est.t&&Date.now()-est.t<3e5)return Promise.resolve(est.parada);
    if(!perg)perg=fetch(AMOSTRA+'?v='+Date.now(),{cache:'no-store'}).then(function(r){return muda(r.status===401||r.status===403);},function(){return est.parada;}).then(function(p){perg=null;return p;});
    return perg;
  }
  /* nuvem própria (nuvem.js): só vale quando já está no ar. O site público não carrega o nuvem.js, para nunca pedir senha a visitante */
  function propria(){var n=window.OBPCNuvem;return n&&n.pronta?n.pronta().then(function(x){return x?n:null;},function(){return null;}):Promise.resolve(null);}
  function temSenha(){try{return !!localStorage.getItem('obpc_nuvem_senha');}catch(e){return false;}}
  /* pode mandar vídeo sem perguntar nada: tem a senha, ou o Pastor liberou a equipe */
  function pode(){var n=window.OBPCNuvem;return temSenha()||!!(window.OBPC_EQUIPE&&n&&n.aberta&&n.aberta());}
  /* o arquivo já saiu da nuvem? (o que a equipe manda some sozinho em 72 h) */
  function sumiu(u){return fetch(u,{method:'HEAD',cache:'no-store'}).then(function(r){return r.status===404;},function(){return false;});}
  function foto(b){return /^image\//.test(b&&b.type||'');}
  function xhr(url,fd,prog,ms){return new Promise(function(ok,no){
    var x=new XMLHttpRequest();x.open('POST',url);x.timeout=ms||600000;
    x.upload.onprogress=function(e){if(e.lengthComputable&&prog)prog(e.loaded/e.total);};
    x.onload=function(){var j=null;try{j=JSON.parse(x.responseText);}catch(e){}if(x.status>=200&&x.status<300&&j)ok(j);else no(new Error((j&&j.error&&j.error.message)||('HTTP '+x.status)));};
    x.onerror=function(){no(new Error('sem rede'));};x.ontimeout=function(){no(new Error('sem rede'));};x.send(fd);});}
  function imgbb(b,o){
    var fd=new FormData(),k='';try{k=localStorage.getItem('obpc_imgbb_key')||'';}catch(e){}
    fd.append('image',b,o.nome||'foto.jpg');fd.append('name',String(o.nome||'obpc').replace(/\.[a-z0-9]+$/i,'').slice(0,60));
    /* foto do Estúdio some sozinha: o prazo vai junto (de 1 minuto a 180 dias) */
    var seg=Math.round(o.some||0);if(seg)fd.append('expiration',Math.max(60,Math.min(15552000,seg)));
    return xhr('https://api.imgbb.com/1/upload?key='+encodeURIComponent(k.length>10?k:IMGBB),fd,o.prog,120000).then(function(j){
      if(!j.data||!j.data.url)throw new Error('a foto não foi aceita');return {secure_url:j.data.url,bytes:j.data.size,reserva:true};});
  }
  function semNuvem(){var e=new Error('A nuvem dos vídeos da igreja está parada.');e.nuvem=true;return e;}
  function cloud(b,o){var fd=new FormData();fd.append('file',b,o.nome||'arquivo');fd.append('upload_preset','obpc_media');fd.append('folder',o.pasta||'obpc_sao_fernando');return xhr(API+(foto(b)?'image':'video')+'/upload',fd,o.prog);}
  /* arquivo → {secure_url}. o: {pasta, nome, prog(0..1), some: segundos até sumir (só fotos na reserva), cloud: envio próprio da página} */
  function envia(b,o){
    o=o||{};
    return propria().then(function(n){
      if(!n)return antiga(b,o);
      if(foto(b)&&!temSenha())return imgbb(b,o); /* foto nunca pede senha: sem ela no aparelho, vai para a reserva */
      return n.envia(b,{pasta:o.pasta,nome:o.nome,prog:function(p){if(o.prog)o.prog(p);}}).catch(function(e){if(foto(b))return imgbb(b,o);throw e;});
    });
  }
  function antiga(b,o){
    return parada().then(function(p){
      if(p){if(foto(b))return imgbb(b,o);throw semNuvem();}
      return (o.cloud?o.cloud(b):cloud(b,o)).catch(function(e){
        if(/disabled/i.test(e&&e.message||'')){muda(true);if(!foto(b))throw semNuvem();}
        if(foto(b))return imgbb(b,o);throw e;});
    });
  }
  /* foto de capa tirada do próprio vídeo, no aparelho (a nuvem nova não faz capa). Se não der, devolve null e o vídeo vai sem capa */
  function capa(b){
    return new Promise(function(ok){
      var v=document.createElement('video'),u=URL.createObjectURL(b),fim=false,t=setTimeout(function(){sai(null);},12000);
      function sai(x){if(fim)return;fim=true;clearTimeout(t);URL.revokeObjectURL(u);v.removeAttribute('src');ok(x);}
      function tira(){try{
        var w=v.videoWidth,h=v.videoHeight;if(!w)return sai(null);var k=Math.min(1,960/Math.max(w,h)),c=document.createElement('canvas');
        c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);c.toBlob(sai,'image/jpeg',.82);
      }catch(e){sai(null);}}
      v.muted=true;v.playsInline=true;v.preload='auto';v.onerror=function(){sai(null);};
      v.onloadeddata=function(){var d=v.duration;v.onseeked=tira;try{v.currentTime=isFinite(d)&&d<2?d/2:1;}catch(e){tira();}setTimeout(tira,4000);};
      v.src=u;v.load();
    });
  }
  /* arquivo que mora na nuvem nova (o endereço de verdade fica só no nuvem.js) */
  function minha(u){var n=window.OBPCNuvem;return n&&n.minha?n.minha(u):/^https:\/\/obpc-nuvem\.[a-z0-9-]+\.workers\.dev\//.test(String(u||''));}
  window.OBPCEnvio={
    envia:envia,parada:parada,minha:minha,temSenha:temSenha,pode:pode,nova:function(){return propria().then(function(n){return !!n;});},
    /* capa de um vídeo já enviado para a nuvem nova: devolve o endereço da foto ('' se não deu) */
    enviaCapa:function(b,o){return capa(b).then(function(c){return c?envia(c,{pasta:(o&&o.pasta)||'obpc_midia/capas',nome:'capa.jpg',some:o&&o.some}).then(function(j){return j.secure_url;}):'';}).catch(function(){return '';});},
    /* apaga da nuvem nova e diz se apagou mesmo. Sem a senha neste aparelho não apaga (nem pergunta, a não ser com pergunta=true, quando a pessoa tocou em apagar) */
    apaga:function(urls,pergunta){
      urls=(urls||[]).filter(minha);if(!urls.length)return Promise.resolve(true);
      if(!temSenha()&&(!pergunta||window.OBPC_EQUIPE))return Promise.all(urls.map(sumiu)).then(function(l){return l.every(Boolean);});
      return propria().then(function(n){return n?n.apaga(urls).then(function(){return true;}):false;}).catch(function(){return false;});
    },
    /* há onde guardar vídeo e áudio agora? */
    temVideo:function(){return propria().then(function(n){return n?true:parada().then(function(p){return !p;});});},
    /* endereço que está na nuvem parada: a página não deve mostrar (viraria quadro preto ou foto quebrada) */
    fora:function(u){return est.parada&&typeof u==='string'&&u.indexOf('res.cloudinary.com/'+CONTA+'/')>-1;},
    /* troca pelo arquivo do próprio site, quando existe cópia */
    copia:function(v){if(!v||!est.parada)return v;for(var k in COPIAS)if(String(v.url||'').indexOf(k)>-1){var n={},x;for(x in v)n[x]=v[x];n.url=new URL(COPIAS[k].url,location.href).href;n.thumb=new URL(COPIAS[k].thumb,location.href).href;return n;}return v;},
    quandoMudar:function(f){ouvintes.push(f);}
  };
  parada();
})();
