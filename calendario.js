/* OBPC: calendário do mês (23/12/2026). Usado na agenda do site (index.html) e na escala (agenda.html).
   OBPC_CAL(ano, mes0a11, {iso:{n:quantos,t:titulo,reg:1}}, hojeISO, diaEscolhido) devolve o HTML. */
window.OBPC_CAL=function(ano,mes,dias,hoje,sel){
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  var ini=new Date(ano,mes,1).getDay(),fim=new Date(ano,mes+1,0).getDate(),h='',i;
  ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].forEach(function(d){h+='<span class="cal-s">'+d+'</span>';});
  for(i=0;i<ini;i++)h+='<span class="cal-v"></span>';
  for(i=1;i<=fim;i++){
    var iso=ano+'-'+String(mes+1).padStart(2,'0')+'-'+String(i).padStart(2,'0'),e=dias[iso];
    var c='cal-d'+(iso===hoje?' hj':'')+(iso<hoje?' foi':'')+(iso===sel?' sel':'');
    h+=e?'<button type="button" class="'+c+' tem'+(e.reg?' reg':'')+'" data-dia="'+iso+'" aria-pressed="'+(iso===sel)+'" aria-label="'+esc('Dia '+i+': '+e.t)+'">'+i+(e.n>1?'<i>'+e.n+'</i>':'')+'</button>'
       :'<span class="'+c+'">'+i+'</span>';
  }
  return '<div class="cal">'+h+'</div>';
};
