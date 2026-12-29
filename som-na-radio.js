/* SOM DOS VÍDEOS NA RÁDIO (29/12/2026, pedido do Pastor): a Palavra do Pastor, o culto do Estúdio e o que vai para a TV também tocam na rádio.
   Tira só o som do vídeo, no próprio aparelho, acerta o volume, põe a vinheta do culto na frente e a despedida no fim (no mesmo arquivo, para nunca se separarem)
   e guarda em MP3 leve na nuvem. O vídeo pode sair do site em 48 h: o som fica.
   Entra em radio_lista como gravação (aparece em "Minhas gravações" do painel): off:1 fora da programação, off:0 na programação.
   O campo "de" diz de onde veio, para nunca entrar duas vezes. As regras do que toca continuam em radio-propria.js.
   Usa nuvem.js e radio-mp3-worker.js. Só no painel e no Estúdio. */
(function(g){
  'use strict';
  var BANCO='https://obpc-saofernando-1d6f3-default-rtdb.firebaseio.com/obpc/radio_lista.json';
  var VINHETAS=['radio-musicas/vinheta-culto-homem.mp3?v=1','radio-musicas/vinheta-culto-mulher.mp3?v=1'];
  var SAIDAS=['radio-musicas/vinheta-culto-fim-homem.mp3?v=1','radio-musicas/vinheta-culto-fim-mulher.mp3?v=1'];
  var MAX={culto:600,palavra:2700}; /* segundos: mais que isso não cabe na memória do celular */
  var ALVO=.13,TETO=.8; /* volume da fala (perto de -16 LUFS, igual às vinhetas) e o pico máximo */
  function abre(buf,taxa){
    var AC=g.OfflineAudioContext||g.webkitOfflineAudioContext;if(!AC)return Promise.reject(new Error('este aparelho não separa o som'));
    return new Promise(function(ok,no){var p=new AC(1,1,taxa).decodeAudioData(buf,ok,no);if(p&&p.catch)p.catch(no);}).then(function(b){
      var L=b.getChannelData(0),o=new Float32Array(L.length),n=b.numberOfChannels;
      for(var c=0;c<n;c++){var d=b.getChannelData(c);for(var i=0;i<o.length;i++)o[i]+=d[i]/n;}
      return o;
    });
  }
  /* volume da parte falada ou cantada: pausas e silêncio não contam */
  function volume(a,taxa){
    var P=Math.round(taxa*.4),v=[],i,k;
    for(i=0;i+P<=a.length;i+=P){var s=0;for(k=i;k<i+P;k+=4)s+=a[k]*a[k];v.push(s/(P/4));}
    function media(l){return l.length?l.reduce(function(x,y){return x+y;},0)/l.length:0;}
    v=v.filter(function(x){return x>1e-7;});var m=media(v);
    return Math.sqrt(media(v.filter(function(x){return x>m*.1;})));
  }
  /* deixa no volume da rádio, sem estourar: o pico é baixado aos poucos, um pouco antes de chegar */
  function acerta(a,taxa){
    var v=volume(a,taxa);if(v<.0006)return false; /* sem som */
    var ganho=Math.min(16,ALVO/v),P=Math.round(taxa*.005),n=Math.ceil(a.length/P),q=new Float32Array(n+1),i,k;
    for(i=0;i<n;i++){var p=0;for(k=i*P;k<Math.min(a.length,(i+1)*P);k++){var x=Math.abs(a[k]);if(x>p)p=x;}p*=ganho;q[i]=p>TETO?TETO/p:1;}
    q[n]=1;
    var r=new Float32Array(n+1),sobe=.012;
    for(i=0;i<=n;i++)r[i]=Math.min(q[i],i?q[i-1]:1,i<n?q[i+1]:1); /* vizinhos: a rampa entre dois pontos nunca passa do teto */
    for(i=1;i<=n;i++)r[i]=Math.min(r[i],r[i-1]+sobe);
    for(i=n-1;i>=0;i--)r[i]=Math.min(r[i],r[i+1]+.12);
    for(i=0;i<n;i++)for(k=0;k<P&&i*P+k<a.length;k++)a[i*P+k]*=ganho*(r[i]+(r[i+1]-r[i])*k/P);
    return true;
  }
  function bordas(a,taxa,ini,fim){
    var e=Math.min(a.length,Math.round(taxa*ini)),s=Math.min(a.length,Math.round(taxa*fim)),i;
    for(i=0;i<e;i++)a[i]*=i/e;for(i=0;i<s;i++)a[a.length-1-i]*=i/s;
  }
  /* pedaços de som → MP3 mono. Falhou se o conversor avisar ou se sair mudo */
  function mp3(partes,taxa,kbps){
    var w=new Worker('radio-mp3-worker.js?v=3');
    return new Promise(function(ok,no){
      var n=0,i=0,P=taxa*8;
      function manda(){
        while(n<partes.length&&i>=partes[n].length){n++;i=0;}
        if(n>=partes.length){w.postMessage({fim:1});return;}
        var e=partes[n].slice(i,i+P);i+=P;w.postMessage({e:e},[e.buffer]);
      }
      w.onmessage=function(m){if(m.data.erro)no(new Error(m.data.erro));else if(m.data.pronto)ok(m.data.pronto);else manda();};
      w.onerror=function(){no(new Error('o conversor não abriu'));};
      w.postMessage({inicio:1,canais:1,taxa:taxa,kbps:kbps});manda();
    }).finally(function(){w.terminate();});
  }
  /* arquivos de vídeo ou áudio → {blob,dur} com um som só. Sem som nenhum: null */
  async function prepara(arqs,tipo){
    var culto=tipo==='culto',taxa=culto?44100:24000,resta=MAX[tipo]*taxa,sons=[],abriu=0;
    for(var i=0;i<arqs.length&&resta>taxa;i++){
      var a=null;try{a=await abre(await arqs[i].arrayBuffer(),taxa);}catch(e){console.warn('som na rádio: vídeo sem som ou que não abriu',e);continue;}
      abriu++;if(a.length>resta)a=a.slice(0,resta);
      if(a.length<taxa*2||!acerta(a,taxa))continue;
      bordas(a,taxa,.4,.8);resta-=a.length;
      if(sons.length)sons.push(new Float32Array(Math.round(taxa*.4)));
      sons.push(a);
    }
    if(!sons.length)return null;
    if(culto){
      var dia=Math.floor(Date.now()/864e5)%2,pega=async function(u){var r=await fetch(u);if(!r.ok)throw new Error('a vinheta não abriu');return abre(await r.arrayBuffer(),taxa);}; /* um dia voz de homem, outro de mulher */
      bordas(sons[sons.length-1],taxa,0,3); /* o culto vai sumindo antes da despedida */
      sons.unshift(await pega(VINHETAS[dia]));sons.push(await pega(SAIDAS[dia]));
    }
    var t=0;sons.forEach(function(x){t+=x.length;});
    var b=await mp3(sons,taxa,culto?64:48),dur=t/taxa;
    var volta=await abre(await b.slice(0,480000).arrayBuffer(),8000);
    if(volume(volta,8000)<ALVO*.3)throw new Error('o som saiu mudo');
    return {blob:b,dur:dur};
  }
  function lista(d){return (Array.isArray(d)?d:d&&typeof d==='object'?Object.keys(d).map(function(k){return d[k];}):[]).filter(Boolean);}
  function ler(){return fetch(BANCO,{headers:{'X-Firebase-ETag':'true'},cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('leitura '+r.status);return r.json().then(function(d){return {l:lista(d),etag:r.headers.get('ETag')};});});}
  /* acrescenta sem apagar o que outro aparelho gravou no mesmo instante. Devolve false se já estava lá */
  async function poe(item){
    for(var n=0;;n++){
      var x=await ler();if(x.l.some(function(y){return y.de===item.de;}))return false;
      if(!x.etag)throw new Error('o banco não respondeu direito'); /* sem ETag não dá para juntar com segurança */
      x.l.push(item);
      var w=await fetch(BANCO,{method:'PUT',headers:{'Content-Type':'application/json','if-match':x.etag},body:JSON.stringify(x.l)});
      if(w.ok)return true;
      if(w.status!==412||n>5)throw new Error('gravação '+w.status);
    }
  }
  /* um de cada vez, para não encher a memória */
  var fila=Promise.resolve();
  /* o: {de, nome, tipo:'culto'|'palavra', liga:true entra na programação}. Devolve 'ok', 'tem' (já estava) ou 'mudo' (vídeo sem som) */
  function manda(arqs,o){
    var p=fila.then(async function(){
      if((await ler()).l.some(function(y){return y.de===o.de;}))return 'tem';
      var s=await prepara(arqs,o.tipo);if(!s)return 'mudo';
      var j=await g.OBPCNuvem.envia(s.blob,{pasta:'obpc_midia/radio',nome:String(o.nome||'som').replace(/[^\wÀ-ÿ -]+/g,' ').trim().slice(0,60)+'.mp3'});
      function volta(){g.OBPCNuvem.apaga([j.secure_url]).catch(function(){});}
      try{
        var foi=await poe({ok:1,grav:1,off:o.liga?0:1,url:j.secure_url,nome:o.nome,tipo:'gravacao',dur:Math.round(s.dur*100)/100,mb:Math.round(s.blob.size/10485.76)/100,ts:Date.now(),de:o.de});
        if(!foi){volta();return 'tem';}
      }catch(e){volta();throw e;} /* não entrou na lista: não deixa arquivo perdido na nuvem */
      return 'ok';
    });
    fila=p.catch(function(){});return p;
  }
  g.OBPCSomRadio={manda:manda,prepara:prepara};
})(window);
