/* Deixa a música leve (MP3) sem travar o painel. Usado por radio-painel.js. */
importScripts('lamejs.min.js');
var enc=null,partes=[],vivo=false;
function pcm(f){var o=new Int16Array(f.length);for(var i=0;i<f.length;i++){var s=Math.max(-1,Math.min(1,f[i]));o[i]=s<0?s*32768:s*32767;}return o;}
onmessage=function(e){
  var m=e.data;
  if(m.inicio){enc=new lamejs.Mp3Encoder(m.canais,m.taxa,m.kbps);partes=[];vivo=!!m.vivo;return;}
  if(m.fim){var u=enc.flush();if(u.length)partes.push(new Uint8Array(u));postMessage({pronto:new Blob(partes,{type:'audio/mpeg'})});partes=[];return;}
  var b=m.d?enc.encodeBuffer(pcm(m.e),pcm(m.d)):enc.encodeBuffer(pcm(m.e));
  if(vivo){if(b.length)postMessage({mp3:new Uint8Array(b)});return;} /* ao vivo: devolve na hora */
  if(b.length)partes.push(new Uint8Array(b));
  postMessage({feito:1});
};
