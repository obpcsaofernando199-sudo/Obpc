/* Transforma o som em MP3 leve sem travar a tela. Usado por radio-painel.js (músicas) e radio-aovivo.js (voz).
   Mensagens: {inicio,canais,taxa,kbps,vivo} · {e,d} (som) · {fim}. Respostas: {feito} · {mp3} (ao vivo) · {pronto} · {erro}. */
importScripts('radio-mp3-lame.js?v=1');
var enc=null,partes=[],vivo=false;
var pronto=fetch('radio-mp3.wasm?v=1').then(function(r){if(!r.ok)throw new Error('conversor '+r.status);return r.arrayBuffer();}).then(function(b){return WasmMediaEncoder.createEncoder('audio/mpeg',b);});
/* uma mensagem de cada vez, na ordem; as que chegam antes do conversor carregar esperam */
var fila=pronto;
onmessage=function(ev){var m=ev.data;fila=fila.then(function(){return faz(m);}).catch(function(e){postMessage({erro:String(e&&e.message||e)});});};
async function faz(m){
  if(m.inicio){enc=await pronto;enc.configure({channels:m.canais,sampleRate:m.taxa,bitrate:m.kbps,outputSampleRate:m.taxa});partes=[];vivo=!!m.vivo;return;}
  /* o resultado fica na memória do conversor: copiar antes da próxima chamada */
  if(m.fim){partes.push(enc.finalize().slice());postMessage({pronto:new Blob(partes,{type:'audio/mpeg'})});partes=[];return;}
  var b=enc.encode(m.d?[m.e,m.d]:[m.e]).slice();
  if(vivo){if(b.length)postMessage({mp3:b});return;}
  partes.push(b);postMessage({feito:1});
}
