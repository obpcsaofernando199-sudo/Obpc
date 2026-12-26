/* HORA CERTA E PREVISÃO DO TEMPO da rádio. Usado pela página inicial (radio-casa.js) e pelo painel (Ouvir como fica).
   Junta gravações curtas da pasta radio-voz/ numa frase só. Todas têm o mesmo formato (MP3 24 kHz mono 48 kbps), por isso dá para emendar.
   Voz gerada por computador. O tempo vem do open-meteo.com (gratuito, sem cadastro); se ele falhar, fala só a hora. */
var OBPCVoz=(function(){
  'use strict';
  var LUGAR='latitude=-23.54&longitude=-46.37'; /* Ferraz de Vasconcelos */
  var clima=null,climaEm=0;
  function dois(n){return ('0'+n).slice(-2);}
  function limite(p,ms){return Promise.race([p,new Promise(function(ok,erro){setTimeout(function(){erro(new Error('demorou'));},ms);})]);}
  function tempo(){
    if(clima&&Date.now()-climaEm<15*60000)return Promise.resolve(clima);
    return limite(fetch('https://api.open-meteo.com/v1/forecast?'+LUGAR+'&current=temperature_2m,weather_code,is_day&timezone=America%2FSao_Paulo').then(function(r){if(!r.ok)throw 0;return r.json();}),4000).then(function(j){
      var c=j.current;if(!c||typeof c.temperature_2m!=='number')throw 0;
      climaEm=Date.now();return clima={graus:Math.max(0,Math.min(42,Math.round(c.temperature_2m))),ceu:ceu(c.weather_code,c.is_day)};
    });
  }
  /* código internacional do tempo (WMO) para a gravação */
  function ceu(k,dia){
    if(k===0)return dia?'sol':'limpo';
    if(k===1||k===2)return dia?'solnuvens':'nuvens';
    if(k===3)return 'nublado';
    if(k===45||k===48)return 'neblina';
    if(k>=51&&k<=57)return 'garoa';
    if(k===65||k===67||k===82)return 'chuvaforte';
    if(k>=61&&k<=67||k===80||k===81)return 'chuva';
    if(k>=95)return 'trovoada';
    return '';
  }
  /* ms = hora certa; comTempo = a versão completa, com o nome da rádio e a temperatura. Sem ele, só "Hora certa! São dez horas...". Devolve {blob, texto} */
  function monta(ms,comTempo){
    return (comTempo?tempo().catch(function(){return null;}):Promise.resolve(null)).then(function(c){
      var d=new Date(ms+(comTempo?4000:1000)-3*36e5),h=d.getUTCHours(),m=d.getUTCMinutes(); /* Brasília, contando o tempo da abertura */
      var f=(comTempo?['intro'+(1+h%2),'sil']:['curta']).concat('h'+dois(h));if(m)f.push('m'+dois(m));
      if(c){f.push('sil','tempo','t'+dois(c.graus));if(c.ceu)f.push(c.ceu);}
      if(comTempo)f.push('sil',h<5||h>=18?'noite':h<12?'dia':'tarde');
      return limite(Promise.all(f.map(function(n){return fetch('radio-voz/'+n+'.mp3').then(function(r){if(!r.ok)throw new Error(n);return r.arrayBuffer();});})),8000).then(function(p){
        return {blob:new Blob(p,{type:'audio/mpeg'}),texto:'Hora certa: '+h+'h'+dois(m)+(c?' · '+c.graus+'°':'')};
      });
    });
  }
  return {monta:monta,ceu:ceu};
})();
