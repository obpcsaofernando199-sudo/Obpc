/* RÁDIO PRÓPRIA DA IGREJA (gratuita)
   Não existe servidor de rádio: as músicas ficam guardadas na nuvem e a programação segue o relógio.
   Como todo aparelho monta a mesma grade do dia, todos ouvem a mesma coisa ao mesmo tempo, como numa rádio.
   Dados no Firebase: radio_lista = [{url,nome,nome0,tipo,dur,ts,lista}] (nome0 só se o nome foi trocado)
   gravação feita no painel: grav:1 e off:1 (fora da programação) ou off:0 (na programação); aparece em "Minhas gravações"
   radio_cfg = {misturar, vinheta, anuncio, hora e tempo (de quantos em quantos minutos; 0 = desligado; o tempo vai junto com a hora), palavra (a cada quantos louvores), devocional (minutos), fora:[playlists desligadas], paga}
   tipo: musica | pregacao | vinheta | gravacao | devocional (gravado na mesa, entra depois de aprovado: off:0) | anuncio | hora (falada, radio-voz.js) | aniv (parabéns do membro, de hora em hora só no dia dele, aniversario.js) */
(function(g){
  'use strict';
  function lista(v){return (Array.isArray(v)?v:v&&typeof v==='object'?Object.keys(v).map(function(k){return v[k];}):[]).filter(function(x){return x&&x.url&&x.dur>0;}).map(function(x){
    var cp=/cloudinary/.test(x.url)&&g.OBPC_RADIO_COPIAS&&g.OBPC_RADIO_COPIAS[x.url.split('/').pop().split('.')[0]];
    if(cp)x=Object.assign({},x,{url:'radio-musicas/antigas/'+cp+'.mp3'},x.tipo==='gravacao'&&x.off===undefined?{off:1}:{}); /* a gravação antiga volta desligada */
    /* arquivo chamado "vinheta..." enviado como louvor: vale como vinheta */
    if(x.tipo==='musica'&&/^vinheta/i.test(x.nome0||x.nome||'')){var y={};for(var k in x)y[k]=x[k];y.tipo='vinheta';return y;}
    return x;
  });}
  /* músicas que já vêm com a rádio (radio-musicas/lista.js) e as do painel */
  /* parabéns de hora em hora no dia do aniversário (02/01/2027): festa() recebe a lista de aniversariantes do painel */
  var parab=[];
  function festa(v){parab=g.OBPCAniv?g.OBPCAniv.itens(v):[];}
  function tudo(v){return lista(g.OBPC_RADIO_BASE).concat(lista(v));}
  /* 26/12/2026: por um defeito, o painel mandou músicas sem som (96 kbps, sem a marca ok). Elas não tocam; é preciso enviar de novo */
  /* 29/12/2026: a Cloudinary desativou a conta da igreja e nenhuma música de lá abre. Enquanto ela não responder, essas não entram na programação
     (e o painel deixa enviar de novo, para a nuvem nova). Se a conta voltar, elas voltam sozinhas. */
  var semCld=false,vistoCld=0,vendo=null,CLD=/^https?:\/\/res\.cloudinary\.com\//;
  function morta(u){return semCld&&CLD.test(u||'');}
  function confereNuvem(v){
    if(vendo)return vendo; /* já está perguntando: quem chegou agora espera a mesma resposta */
    var l=lista(v).filter(function(x){return CLD.test(x.url);});
    if(!l.length||Date.now()-vistoCld<5*60000)return Promise.resolve(false);
    vistoCld=Date.now();var ab=new AbortController(),t=setTimeout(function(){ab.abort();},6000);
    return vendo=fetch(l[0].url,{signal:ab.signal,cache:'no-store'}).then(function(r){
      ab.abort();return r.status===401; /* conta desativada. O texto do erro às vezes vem vazio: não depender dele */
    }).catch(function(){vistoCld=0;return semCld;}).then(function(x){vendo=null;clearTimeout(t);var mudou=x!==semCld;semCld=x;return mudou;});
  }
  function muda(x){return morta(x.url)||!x.ok&&x.ts>17982e8&&x.ts<17983404e5&&x.mb>0&&Math.abs(x.mb*1048576/x.dur-12000)<200;}
  function grava(x){return !!x.grav||x.tipo==='gravacao';}
  /* só as playlists ligadas */
  function ativas(v,cfg){
    var f=[].concat((cfg&&cfg.fora)||[]),ja={};
    var t=tudo(v),so=cfg&&cfg.so,extra=function(x){return x.tipo==='vinheta'||x.tipo==='anuncio'||grava(x);};
    /* "tocar só esta playlist": os louvores (ou palavras) vêm só dela; vinhetas e anúncios continuam */
    if(so!=null&&!t.some(function(x){return (x.lista||'')===so&&!extra(x)&&!muda(x);}))so=null;
    var acabou=Date.now()>Date.UTC(2027,0,18,3); /* as vinhetas da campanha de 6 a 17 de janeiro de 2027 param sozinhas. As antigas dela (sem o endereço) e a antiga que fala a sigla ficam só na tecla do painel */
    var r=t.filter(function(x){
      if(x.off)return false;
      if(/^radio-musicas\/antigas\/.*(campanha|1-radio)/.test(x.url)||acabou&&/^radio-musicas\/campanha-2027/.test(x.url))return false;
      if(muda(x)||(so!=null&&!extra(x)?(x.lista||'')!==so:!grava(x)&&f.indexOf(x.lista||'')>=0))return false;
      /* o mesmo arquivo enviado duas vezes, ou em duas playlists, conta como um só */
      var k=(x.nome0||x.nome||x.url).toLowerCase().replace(/\s*\(\d+\)$/,'').trim()+'|'+Math.round(x.dur);
      return ja[k]?false:ja[k]=true;
    });
    return semCld&&r.every(extra)||!r.length?[]:r.concat(parab); /* só sobraram vinhetas: não ficam repetindo */
  }
  /* embaralha sempre igual para o mesmo número (assim todos os aparelhos ficam iguais) */
  function mistura(l,semente){
    var a=l.slice(),s=(semente*2654435761)>>>0;
    function r(){s=(s+0x6D2B79F5)>>>0;var t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
    for(var i=a.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),x=a[i];a[i]=a[j];a[j]=x;}
    return a;
  }
  /* entrega os itens um por um, sem repetir enquanto não tocar todos */
  function saco(l,semente,misturar,ini){
    var a=misturar?mistura(l,semente):l,i=misturar?0:ini%l.length,volta=0;
    return function(){
      if(i>=a.length){i=0;if(misturar&&a.length>1){
        /* os últimos que tocaram não voltam logo no começo da volta nova */
        var k=Math.max(1,Math.min(20,Math.floor(a.length/3))),fim=a.slice(-k);a=mistura(l,semente+ ++volta*7919);
        var frente=a.filter(function(x){return fim.indexOf(x)<0;}).slice(0,k);a=frente.concat(a.filter(function(x){return frente.indexOf(x)<0;}));}}
      return a[i++];
    };
  }
  var DIA=864e5,FUSO=3*36e5; /* o dia da rádio começa à meia-noite de Brasília */
  function min(v,padrao){return v===undefined||v===null?padrao:Math.max(0,+v||0);}
  function conf(cfg){cfg=cfg||{};return {mist:cfg.misturar!==false,vinheta:min(cfg.vinheta,15),anuncio:min(cfg.anuncio,30),palavra:Math.max(1,+cfg.palavra||4),hora:min(cfg.hora,10),tempo:min(cfg.tempo,30),devocional:min(cfg.devocional,120)};}
  /* muda quando a lista ou a programação muda */
  function marca(l,c){var h=0,s=JSON.stringify(c)+l.map(function(x){return x.url+x.tipo+x.dur;}).join('');for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return l.length+'/'+h;}
  /* horário dos cultos e endereço sempre presentes: um deles a cada duas vinhetas, no mínimo */
  function intercala(v){
    var e=v.filter(function(x){var n=x.nome0||x.nome||'';return /culto|endere|hor[aá]rio/i.test(n)&&!/campanha/i.test(n);}),o=v.filter(function(x){return e.indexOf(x)<0;}),r=[];
    if(!e.length||!o.length)return v;
    for(var i=0;i<Math.max(e.length,o.length);i++)r.push(e[i%e.length],o[i%o.length]);
    return r;
  }
  var guardadas={};
  /* tudo o que toca num dia: [{item, ini (segundos desde a meia-noite)}] */
  function grade(l,c,dia,m){
    var k=dia+'#'+m+'#'+l.map(function(x){return x.nome;}).join('|');if(guardadas[k])return guardadas[k];
    var d=new Date(dia*DIA),hoje=(d.getUTCMonth()+1)*100+d.getUTCDate(),par=l.filter(function(x){return x.tipo==='aniv'&&x.aniv===hoje;});l=l.filter(function(x){return x.tipo!=='aniv';});
    var mus=l.filter(function(x){return ['vinheta','anuncio','pregacao','gravacao','devocional'].indexOf(x.tipo)<0;}),dev=l.filter(function(x){return x.tipo==='devocional'||x.tipo==='gravacao';}),pal=l.filter(function(x){return x.tipo==='pregacao';}),vin=l.filter(function(x){return x.tipo==='vinheta'&&!x.curta;}),rel=l.filter(function(x){return x.curta;}),anu=l.filter(function(x){return x.tipo==='anuncio';});
    if(!mus.length){if(pal.length){mus=pal;pal=[];}else if(dev.length){mus=dev;dev=[];}else{mus=vin.concat(rel,anu);vin=anu=rel=[];}}
    vin=intercala(vin);
    var out=[],t=0,n=0,pm=saco(mus,dia*3+1,c.mist,dia*97),pp=pal.length&&saco(pal,dia*3+2,c.mist,dia*31),pv=vin.length&&saco(vin,0,false,dia*7),pr=rel.length&&saco(rel,0,false,dia*3),pa=anu.length&&saco(anu,0,false,dia*5),pd=dev.length&&saco(dev,0,false,dia*11),pn=par.length&&saco(par,0,false,0);
    var ultPal={};
    function poe(x){out.push({item:x,ini:t});t+=Math.max(1,x.dur);}
    /* hora marcada: a hora certa e o tempo em cada volta do relógio (:00, :10, :20...), o anúncio e a vinheta no meio do intervalo.
       Entram no fim do louvor que estiver tocando, sem cortar. */
    function relogio(m,meio){var u=meio?0:-1;return function(){if(!m)return false;var k=Math.floor((t+(meio?m*30:0))/(m*60));if(k<=u)return false;u=k;return true;};}
    var eHora=relogio(c.hora),eTempo=relogio(c.tempo),eAnu=relogio(c.anuncio,true),eVin=relogio(c.vinheta,true),eDev=relogio(c.devocional,true),eAniv=relogio(60/Math.max(1,par.length)); /* dois no mesmo dia: cada um uma vez por hora, revezando */
    /* 31/12/2026, pedido do Pastor: nunca duas juntas. Entre um louvor e outro entra UMA só: a hora certa, a vinheta, o anúncio ou a gravação dele.
       Quem ficou esperando entra depois do louvor seguinte; depois de uma hora certa é a vez de quem espera. A cada duas vinhetas vem uma relâmpago. */
    var fila=[],ult='',nv=0;
    function vence(q,e){if(e()&&fila.indexOf(q)<0)fila.push(q);}
    var toca={
      hora:function(){var cl=eTempo();poe({url:'hora',tipo:'hora',clima:cl,nome:cl?'Hora certa e tempo':'Hora certa',dur:cl?15:5});},
      aniv:function(){poe(pn());},
      dev:function(){poe(pd());}, /* gravações do Pastor (mensagem e devocional): um tempo só para todas, uma de cada vez, revezando */
      anu:function(){poe(pa());},
      vin:function(){poe(pv&&(!pr||nv++%3<2)?pv():pr());}
    };
    function meio(){
      if(pd)vence('dev',eDev);if(pa)vence('anu',eAnu);if(pv||pr)vence('vin',eVin);vence('hora',eHora);
      if(pn&&eAniv())fila.unshift('aniv'); /* os parabéns passam na frente */
      var h=fila.indexOf('hora'),q=fila[0]==='aniv'?0:h>=0&&(ult!=='hora'||fila.length<2)?h:fila[0]==='hora'&&fila.length>1?1:0;
      ult=fila.splice(q,1)[0]||'';if(ult)toca[ult]();
    }
    while(t<86400&&out.length<20000){
      meio();poe(pm());n++;
      if(pp&&n%c.palavra===0){var y=pp();if(ultPal[y.url]===undefined||t-ultPal[y.url]>=Math.max(7200,y.dur*6)){ultPal[y.url]=t;meio();poe(y);}} /* a mesma palavra só volta depois de 2 horas; a comprida (culto) espera mais */
    }
    var ks=Object.keys(guardadas);if(ks.length>5)guardadas={};
    return guardadas[k]=out;
  }
  /* o que está no ar no instante t: {item, pos (segundos), prox, e o lugar na grade para seguinte()} */
  function agora(l,cfg,t){
    l=ativas(l,cfg);if(!l.length)return null;
    var c=conf(cfg),m=marca(l,c),dia=Math.floor((t-FUSO)/DIA),seg=(t-FUSO-dia*DIA)/1000,gr=grade(l,c,dia,m),i=0;
    while(i<gr.length-1&&gr[i+1].ini<=seg)i++;
    return {item:gr[i].item,pos:seg-gr[i].ini,prox:gr[i+1]?gr[i+1].item:grade(l,c,dia+1,m)[0].item,dia:dia,i:i,m:m};
  }
  /* o que vem depois de n, tocado do começo. Pequenos atrasos vão se somando; por isso, se já está bem atrasado, pula a vinheta,
     e só volta para o relógio se a diferença ficar grande (ou se a programação mudou). */
  function seguinte(v,cfg,t,n){
    var l=ativas(v,cfg);if(!l.length)return null;
    var c=conf(cfg),m=marca(l,c);
    if(n&&n.m===m){
      var dia=n.dia,i=n.i+1,gr=grade(l,c,dia,m);
      for(;;i++){
        if(i>=gr.length){dia++;i=0;gr=grade(l,c,dia,m);}
        var atraso=(t-FUSO-dia*DIA)/1000-gr[i].ini;
        if(atraso>45&&gr[i].item.tipo==='vinheta'&&gr.length>1)continue;
        if(atraso>90||atraso<-90)break;
        return {item:gr[i].item,pos:0,prox:gr[i+1]?gr[i+1].item:null,dia:dia,i:i,m:m};
      }
    }
    var a=agora(v,cfg,t);if(a.pos<30)a.pos=0;return a;
  }
  /* quando começa (no relógio da programação) o item seguinte ao que toca em t. so_louvor pula vinheta, anúncio e hora */
  function comeco(v,cfg,t,so_louvor){
    var l=ativas(v,cfg);if(!l.length)return t;
    var c=conf(cfg),m=marca(l,c),a=agora(v,cfg,t),dia=a.dia,i=a.i+1,gr=grade(l,c,dia,m);
    for(var k=0;k<200;k++,i++){
      if(i>=gr.length){dia++;i=0;gr=grade(l,c,dia,m);}
      if(!so_louvor||['vinheta','anuncio','hora','aniv'].indexOf(gr[i].item.tipo)<0)break;
    }
    return dia*DIA+FUSO+Math.ceil(gr[i].ini*1000);
  }
  /* COMANDO DO PAINEL (radio_mando): vale para todos os ouvintes na mesma hora.
     {id, t (quando foi dado), item (o que entra já, no lugar da música), fim (quando o item acaba),
      volta (em que ponto da programação ela continua depois), so (tocar só esta playlist), vivo (id do ao vivo que começou)} */
  /* a playlist única vale só até a meia-noite: em 30/12/2026 uma ficou presa sem o Pastor perceber */
  function so(m,t){return m&&m.so!=null&&Math.floor(((t||hora())-FUSO)/DIA)<=Math.floor((m.fim-FUSO)/DIA)?m.so:null;}
  function junta(cfg,m,t){var s=so(m,t);return s!=null?Object.assign({},cfg,{so:s}):cfg||{};}
  /* o ponto da programação no instante t. À meia-noite volta sozinha para o relógio normal */
  function ponto(m,t){
    if(!m||!m.volta||Math.floor((t-FUSO)/DIA)>Math.floor((m.fim-FUSO)/DIA))return t;
    return m.volta+Math.max(0,t-m.fim);
  }
  function noAr(v,cfg,m,t){
    if(m&&m.item&&t<m.fim&&!morta(m.item.url))return {item:m.item,pos:Math.max(0,t-m.t)/1000,fixo:m.id,prox:(agora(v,junta(cfg,m,m.fim),ponto(m,m.fim))||{}).item};
    return agora(v,junta(cfg,m,t),ponto(m,t));
  }
  /* o que vem depois de n */
  function depois(v,cfg,m,t,n){
    if(n&&n.fixo)return noAr(v,cfg,m,m&&n.fixo===m.id?Math.max(t,m.fim):t);
    if(m&&m.item&&t<m.fim&&!morta(m.item.url))return noAr(v,cfg,m,t);
    return seguinte(v,junta(cfg,m,t),ponto(m,t),n);
  }
  /* hora certa do servidor: aparelho com relógio errado também acompanha a programação */
  var dif=0;
  function hora(){return Date.now()+dif;}
  function acertaHora(){var t0=Date.now();return fetch(location.pathname+'?h='+t0,{method:'HEAD',cache:'no-store'}).then(function(r){var d=Date.parse(r.headers.get('date')||'');if(d)dif=d+500-(t0+Date.now())/2;}).catch(function(){});}
  g.OBPCRadio={festa:festa,so:so,comeco:comeco,junta:junta,ponto:ponto,noAr:noAr,depois:depois,hora:hora,acertaHora:acertaHora,lista:lista,grava:grava,tudo:tudo,muda:muda,confereNuvem:confereNuvem,sabeNuvem:function(v){return semCld||!!vistoCld&&!vendo||!lista(v).some(function(x){return CLD.test(x.url);});},semNuvem:function(){return semCld;},agora:agora,seguinte:seguinte,conf:conf,grade:function(v,cfg,t){var l=ativas(v,cfg),c=conf(cfg);return l.length?grade(l,c,Math.floor((t-FUSO)/DIA),marca(l,c)):[];}};
})(typeof window!=='undefined'?window:globalThis);
