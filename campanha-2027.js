/* Campanha 12 dias de Clamor (6 a 17/01/2027): arte oficial da igreja e o tema de cada dia.
   Usado pelo site, pelo painel e pelo gerador de banners. A arte aparece sempre inteira, sem mudar nada nela. */
window.CAMP2027={
  de:'2027-01-06',ate:'2027-01-17',
  tit:'12 dias de Clamor para 12 meses de Bênçãos',
  sub:'2027, o ano da perseverança',
  arq:'fotos-real/campanha-2027.jpg',
  arte:'https://obpcsaofernando199-sudo.github.io/Obpc/fotos-real/campanha-2027.jpg',
  /* arte em movimento (mesma arte, só a cena do homem se mexe): quando houver, por o endereço aqui e ela entra no lugar da arte parada */
  mov:'fotos-real/campanha-2027-estrada.mp4',
  som:'fotos-real/campanha-2027-com-som.mp4', /* o mesmo vídeo com o áudio da igreja: só baixa ao tocar em "Ligar o som" */
  temas:[
    ['Determinação','Filipenses 3:14'],['Persistência','Hebreus 12:1'],['Constância','1 Coríntios 15:58'],['Firmeza','1 Coríntios 16:13'],
    ['Insistência','Lucas 18:1'],['Resistência','Tiago 1:12'],['Paciência','Romanos 12:12'],['Longanimidade','Gálatas 5:22'],
    ['Resiliência','Provérbios 24:16'],['Inabalável','Salmos 125:1'],['Permanência','João 15:4'],['Perseverança','Hebreus 10:36']
  ].map(function(t,i){return {d:'2027-01-'+('0'+(6+i)).slice(-2),t:t[0],v:t[1]};})
};
/* campanha publicada antes de a arte chegar: completa com a arte e os temas, sem precisar publicar de novo */
window.CAMP2027.completa=function(x){var c=window.CAMP2027;if(!x||x.grupo!=='campanha'||x.temas||x.dt!==c.de||!/clamor/i.test(x.titulo||''))return x;
  var n={},k;for(k in x)n[k]=x[k];n.temas=c.temas;if(!n.imgUrl&&(!n.foto||n.foto==='campanha'))n.imgUrl=c.arte;if(!n.subtit||n.subtit==='Venha clamar ao Senhor conosco')n.subtit=c.sub;return n;};
/* imagem parada que representa a campanha (capa do vídeo e imagem do Compartilhar) */
window.CAMP2027.capa=function(x,ehVideo,thumb){var c=window.CAMP2027,u=x.imgUrl||'';if(u&&!ehVideo(u))return u;return x.dt===c.de&&/clamor/i.test(x.titulo||'')?c.arte:(u?thumb(u):'');};
/* Destaque do mês com o vídeo da campanha */
window.CAMP2027.site='https://obpcsaofernando199-sudo.github.io/Obpc/';
window.CAMP2027.doMov=function(u){var m=window.CAMP2027.mov;return !!m&&typeof u==='string'&&u===window.CAMP2027.site+m;};
window.CAMP2027.destaque={badge:'CAMPANHA',titulo:'12 dias de Clamor para 12 meses de Bênçãos',
  subtit:'2027, o ano da perseverança. De 6 a 17 de janeiro. Segunda a sexta, 20h às 21h30. Sábado, 19h30 às 21h. Domingo, 18h às 20h.',
  dt:'',hora:'',local:'',cta:'',opac:0,bgTp:'video',bgFmt:'9:16'};
/* o mesmo vídeo com áudio, em tamanho maior: usado no Destaque do computador */
window.CAMP2027.somGrande='fotos-real/campanha-2027-com-som-grande.mp4';
