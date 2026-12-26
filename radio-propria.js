/* RÁDIO PRÓPRIA DA IGREJA (gratuita)
   Não existe servidor de rádio: as músicas ficam guardadas na nuvem e a programação segue o relógio.
   Como todo aparelho faz a mesma conta, todos ouvem a mesma música ao mesmo tempo, como numa rádio.
   Dados no Firebase: radio_lista = [{url,nome,tipo,dur,ts,lista}]  ·  radio_cfg = {misturar,cada,fora:[playlists desligadas]}
   tipo: musica | pregacao | vinheta */
(function(g){
  'use strict';
  function lista(v){return (Array.isArray(v)?v:v&&typeof v==='object'?Object.keys(v).map(function(k){return v[k];}):[]).filter(function(x){return x&&x.url&&x.dur>0;}).map(function(x){
    /* arquivo chamado "vinheta..." enviado como louvor: vale como vinheta */
    if(x.tipo==='musica'&&/^vinheta/i.test(x.nome0||x.nome||'')){var y={};for(var k in x)y[k]=x[k];y.tipo='vinheta';return y;}
    return x;
  });}
  /* os hinos livres que já vêm com a rádio (radio-musicas/lista.js), para ela nunca ficar sem áudio, e as músicas do painel */
  function tudo(v){return lista(g.OBPC_RADIO_BASE).concat(lista(v));}
  /* 26/12/2026: por um defeito, o painel mandou músicas sem som (96 kbps, sem a marca ok). Elas não tocam; é preciso enviar de novo */
  function muda(x){return !x.ok&&x.ts>17982e8&&x.ts<17983404e5&&x.mb>0&&Math.abs(x.mb*1048576/x.dur-12000)<200;}
  /* só as playlists ligadas */
  function ativas(v,cfg){var f=[].concat((cfg&&cfg.fora)||[]);return tudo(v).filter(function(x){return f.indexOf(x.lista||'')<0&&!muda(x);});}
  /* embaralha sempre igual para o mesmo número (assim todos os aparelhos ficam iguais) */
  function mistura(l,semente){
    var a=l.slice(),s=(semente*2654435761)>>>0;
    function r(){s=(s+0x6D2B79F5)>>>0;var t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
    for(var i=a.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),x=a[i];a[i]=a[j];a[j]=x;}
    return a;
  }
  /* uma volta da programação: músicas e pregações, com uma vinheta a cada N */
  function volta(l,cfg,semente,vez){ /* vez: a volta 0 usa as primeiras vinhetas, a 1 as seguintes... */
    cfg=cfg||{};
    var prog=l.filter(function(x){return x.tipo!=='vinheta';}),vin=l.filter(function(x){return x.tipo==='vinheta';});
    if(!prog.length)return vin;
    if(cfg.misturar!==false)prog=mistura(prog,semente);
    if(!vin.length)return prog;
    var cada=Math.max(1,+cfg.cada||3),out=[],n=(vez||0)*Math.floor(prog.length/cada);
    prog.forEach(function(x,i){out.push(x);if((i+1)%cada===0)out.push(vin[n++%vin.length]);});
    return out;
  }
  var DIA=864e5,FUSO=3*36e5; /* o dia da rádio começa à meia-noite de Brasília */
  /* o que está no ar no instante t: {item, pos (segundos), prox} */
  function agora(l,cfg,t){
    l=ativas(l,cfg);if(!l.length)return null;
    var dia=Math.floor((t-FUSO)/DIA),seg=(t-FUSO-dia*DIA)/1000;
    /* um bloco tem uma volta para cada vinheta: assim todas tocam a mesma quantidade e o bloco tem sempre o mesmo tamanho */
    var V=Math.max(1,l.filter(function(x){return x.tipo==='vinheta';}).length),total=0,k,i;
    for(k=0;k<V;k++)total+=volta(l,cfg,0,k).reduce(function(s,x){return s+x.dur;},0);
    var n=Math.floor(seg/total),pos=seg-n*total,v;
    function faz(k){return volta(l,cfg,dia*1000+n*V+k,k%V);}
    for(k=0;k<V;k++)for(v=faz(k),i=0;i<v.length;i++){
      if(pos<v[i].dur)return {item:v[i],pos:pos,prox:v[i+1]||faz(k+1)[0]};
      pos-=v[i].dur;
    }
    v=faz(0);return {item:v[0],pos:0,prox:v[1]||v[0]};
  }
  g.OBPCRadio={lista:lista,tudo:tudo,muda:muda,volta:volta,agora:agora};
})(typeof window!=='undefined'?window:globalThis);
