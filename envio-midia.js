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
  function propria(){var n=window.OBPCNuvem;return n&&typeof n.envia==='function'&&n.ligada!==false?n:null;}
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
    o=o||{};var n=propria();
    if(n)return n.envia(b,{pasta:o.pasta,nome:o.nome,prog:o.prog}).catch(function(e){if(foto(b))return imgbb(b,o);throw e;});
    return parada().then(function(p){
      if(p){if(foto(b))return imgbb(b,o);throw semNuvem();}
      return (o.cloud?o.cloud(b):cloud(b,o)).catch(function(e){
        if(/disabled/i.test(e&&e.message||'')){muda(true);if(!foto(b))throw semNuvem();}
        if(foto(b))return imgbb(b,o);throw e;});
    });
  }
  window.OBPCEnvio={
    envia:envia,parada:parada,
    /* há onde guardar vídeo e áudio agora? */
    temVideo:function(){return propria()?Promise.resolve(true):parada().then(function(p){return !p;});},
    /* endereço que está na nuvem parada: a página não deve mostrar (viraria quadro preto ou foto quebrada) */
    fora:function(u){return est.parada&&typeof u==='string'&&u.indexOf('res.cloudinary.com/'+CONTA+'/')>-1;},
    /* troca pelo arquivo do próprio site, quando existe cópia */
    copia:function(v){if(!v||!est.parada)return v;for(var k in COPIAS)if(String(v.url||'').indexOf(k)>-1){var n={},x;for(x in v)n[x]=v[x];n.url=new URL(COPIAS[k].url,location.href).href;n.thumb=new URL(COPIAS[k].thumb,location.href).href;return n;}return v;},
    quandoMudar:function(f){ouvintes.push(f);}
  };
  parada();
})();
