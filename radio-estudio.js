/* VOZ DE RADIALISTA: trata o som do microfone enquanto fala ou grava (roda dentro do navegador, sem servidor).
   Ordem: tira o ronco grave, abaixa o ruído da sala entre as frases, acerta o volume sozinho,
   dá corpo, calor e brilho, amacia o S, segura os picos (compressor) e deixa na altura das músicas (limitador).
   O fundo musical entra depois de tratar a voz: baixa sozinho quando ele fala e volta nas pausas.
   Usado por radio-aovivo.js. filtro = 'radialista', 'natural' (só ronco, volume e picos)
   ou 'culto' (como o natural, mas sem abaixar o som entre as frases: louvor não tem pausa e a igreja inteira precisa aparecer). */
class Estudio{
  constructor(taxa,filtro){
    this.t=taxa;this.culto=filtro==='culto';this.radio=filtro!=='natural'&&!this.culto;
    var f=[this.filtroDe('grave',75,.7),this.filtroDe('grave',75,.7)];
    if(this.radio)f.push(this.filtroDe('sino',120,.8,4),this.filtroDe('sino',340,.9,-3.5),this.filtroDe('sino',1500,.8,2),this.filtroDe('sino',3400,.8,4.5),this.filtroDe('agudo',8500,.7,4));
    this.entrada=f.slice(0,2);this.tom=f.slice(2);
    this.s1=this.filtroDe('grave',5200,.7);this.eS=0;this.eT=0;this.vol=.35;this.fundo=.35;this.falou=9;this.tf=0; /* S e fundo */
    this.mudo=false;this.mv=1;this.toca=false;this.baixo=false;this.lg=1;this.lr=.02;this.la=.8;this.fv=1; /* microfone fechado, louvor no meio do programa */
    this.chao=1e-4;this.alto=0;this.ganho=4;this.porta=1;this.env=0;this.lim=1;
    var n=this.n=Math.round(taxa*.004);this.fila=new Float32Array(n);this.i=0; /* o limitador olha 4 ms adiante */
    /* compressor: a partir de -24 dB, 3,5 para 1 (natural: -18 dB, 2 para 1) */
    this.lin=Math.pow(10,(this.radio?-24:-18)/20);this.raz=this.radio?3.5:2;this.repoe=Math.pow(10,(this.radio?12:6)/20);
    this.sobe=1-Math.exp(-1/(taxa*.004));this.desce=1-Math.exp(-1/(taxa*.14));this.volta=1-Math.exp(-1/(taxa*.08));
  }
  /* filtros de tom (fórmulas de R. Bristow-Johnson) */
  filtroDe(tipo,hz,q,db){
    var w=2*Math.PI*Math.min(hz,this.t*.45)/this.t,c=Math.cos(w),s=Math.sin(w),a=s/(2*q),A=Math.pow(10,(db||0)/40),b;
    if(tipo==='grave')b=[(1+c)/2,-(1+c),(1+c)/2,1+a,-2*c,1-a];
    else if(tipo==='sino')b=[1+a*A,-2*c,1-a*A,1+a/A,-2*c,1-a/A];
    else{var r=2*Math.sqrt(A)*a;b=[A*(A+1+(A-1)*c+r),-2*A*(A-1+(A+1)*c),A*(A+1+(A-1)*c-r),A+1-(A-1)*c+r,2*(A-1-(A+1)*c),A+1-(A-1)*c-r];}
    return {b0:b[0]/b[3],b1:b[1]/b[3],b2:b[2]/b[3],a1:b[4]/b[3],a2:b[5]/b[3],x:0,y:0};
  }
  passa(l,v){for(var k=0;k<l.length;k++){var f=l[k],s=f.b0*v+f.x;f.x=f.b1*v-f.a1*s+f.y;f.y=f.b2*v-f.a2*s;v=s;}return v;}
  /* trata um bloco no próprio lugar; m = fundo musical, l = louvor ou vinheta tocando no programa (saem do jeito que foram ao ar, para o fone) */
  trata(e,m,l){
    var n=e.length,seg=n/this.t,s=0,i;
    for(i=0;i<n;i++){e[i]=this.passa(this.entrada,e[i]);s+=e[i]*e[i];}
    var r=Math.sqrt(s/n);this.r=r;
    /* chão = ruído da sala: desce depressa e sobe devagar */
    var fecha=this.mudo||this.mv<.5; /* microfone fechado: não aprende com o som da sala */
    if(!fecha)this.chao=Math.max(2e-5,r<this.chao?this.chao+(r-this.chao)*Math.min(1,seg*8):this.chao*Math.pow(10,seg*2.5/20));
    var fala=!fecha&&(this.culto?r>.0008:r>this.chao*2.8&&r>.0004); /* microfone de USB pode chegar bem baixo */
    if(fala){
      this.alto=this.alto?this.alto+(r*r-this.alto)*Math.min(1,seg/1.2):r*r;
      /* microfone fraco e sala quieta: pode aumentar até 40 vezes; com ruído na sala, no máximo 16 */
      this.tf+=seg;var teto=this.culto?16:Math.max(16,Math.min(40,.008/this.chao)),alvo=Math.min(teto,Math.max(.25,.09/Math.sqrt(this.alto))),v=alvo<this.ganho||this.tf<1.5?8:this.culto?.35:1.5; /* baixa rápido, sobe devagar; nas primeiras palavras acerta logo */
      this.ganho+=(alvo-this.ganho)*Math.min(1,seg*v);
    }
    /* entre as frases o ruído cai até 12 dB, sem cortar o começo da palavra */
    var abre=this.culto||r>this.chao*2.2?1:.25,p0=this.porta,p1=this.porta+(abre-this.porta)*Math.min(1,seg*(abre>this.porta?160:5));this.porta=p1;
    /* fundo: this.vol é o volume durante a fala (.35 deixa uns 13 dB abaixo da voz, aprovado pelo Pastor); nas pausas sobe, depois de 1 s */
    this.falou=fala?0:this.falou+seg;
    var f0=this.fundo,f1=this.fundo=f0+((this.falou<1||this.baixo?this.vol:Math.min(1.5,this.vol*3.57))-f0)*Math.min(1,seg*(this.falou<1||this.baixo?9:1.6));
    /* louvor: acerta a altura devagar; abaixa quando ele fala por cima; o fundo musical espera calado */
    var mv0=this.mv,mv1=this.mv=mv0+((this.mudo?0:1)-mv0)*Math.min(1,seg*(this.mvel||25)),fv0=this.fv,fv1=this.fv=fv0+((this.toca?0:1)-fv0)*Math.min(1,seg*(this.toca?6:1.5)),l0=0,l1=0;
    if(l){
      for(s=0,i=0;i<n;i++)s+=l[i]*l[i];s/=n;if(s>1e-6){this.lr+=(s-this.lr)*Math.min(1,seg/3);this.la+=(Math.min(2,Math.max(.35,.15/Math.sqrt(this.lr)))-this.la)*Math.min(1,seg*.5);}
      var g0=this.lg,g1=this.lg=g0+((!fecha&&this.falou<1?.3:1)-g0)*Math.min(1,seg*(this.falou<1?9:1.6));l0=g0*this.la;l1=g1*this.la;
    }
    for(i=0;i<n;i++){
      var x=this.passa(this.tom,e[i]*this.ganho*(p0+(p1-p0)*i/n)),a=Math.abs(x);
      this.env+=(a-this.env)*(a>this.env?this.sobe:this.desce);
      if(this.env>this.lin)x*=Math.pow(this.env/this.lin,1/this.raz-1);
      x*=this.repoe;
      if(this.radio){
        /* amacia o S: quando o chiado passa da conta, só ele abaixa */
        var h=this.passa([this.s1],x),aS=Math.abs(h),aT=Math.abs(x);
        this.eS+=(aS-this.eS)*(aS>this.eS?this.sobe*2:this.volta);this.eT+=(aT-this.eT)*(aT>this.eT?this.sobe:this.volta);
        if(this.eS>.06&&this.eS>this.eT*.38)x-=h*(1-Math.max(.35,Math.max(.06,this.eT*.38)/this.eS));
        /* calor de válvula, bem de leve */
        x=x*.72+.28*(Math.tanh(x*1.5+.15)-.1489)*.8;
      }
      x*=mv0+(mv1-mv0)*i/n;
      if(m)x+=m[i]*=(f0+(f1-f0)*i/n)*(fv0+(fv1-fv0)*i/n);
      if(l)x+=l[i]*=l0+(l1-l0)*i/n;
      /* limitador: nunca passa de -1,5 dB, sem estalo */
      a=Math.abs(x);var q=a>.84?.84/a:1;
      if(q<this.lim)this.lim=q;else this.lim+=(1-this.lim)*this.volta;
      var y=this.fila[this.i];this.fila[this.i]=x;this.i=(this.i+1)%this.n;
      this.suave=this.suave===undefined?1:this.suave+(this.lim-this.suave)*(this.lim<this.suave?5/this.n:1);
      y*=this.suave;e[i]=y>.89?.89:y<-.89?-.89:y;
    }
    return e;
  }
}
if(typeof registerProcessor==='function')registerProcessor('voz',class extends AudioWorkletProcessor{
  constructor(o){super();var f=this.f=new Estudio(sampleRate,o.processorOptions.filtro);f.vol=f.fundo=o.processorOptions.vol;if(o.processorOptions.mudo){f.mudo=true;f.mv=0;}this.port.onmessage=function(e){for(var k in e.data)f[k]=e.data[k];};this.b=new Float32Array(4608);this.n=0;this.p=0;}
  process(e,s){
    var c=e[0][0];if(!c)return true;
    var m=new Float32Array(c.length),k=e[0].length,i,j;for(j=0;j<k;j++)for(i=0;i<m.length;i++)m[i]+=e[0][j][i]/k;
    function um(v){if(!v||!v[0])return null;var u=new Float32Array(v[0].length);for(j=0;j<v.length;j++)for(i=0;i<u.length;i++)u[i]+=v[j][i]/v.length;return u;}
    var mu=um(e[1]),lo=um(e[2]);
    for(i=0;i<m.length;i++)this.p=Math.max(this.p,Math.abs(m[i])); /* como o microfone entrega, sem tratar */
    this.f.trata(m,mu,lo);if(mu&&lo)for(i=0;i<mu.length;i++)mu[i]+=lo[i];else mu=mu||lo;if(mu&&s[0])for(j=0;j<s[0].length;j++)s[0][j].set(mu);
    for(i=0;i<m.length;i++){this.b[this.n++]=m[i];if(this.n===4608){this.port.postMessage({som:this.b.slice(),bruto:this.p,ganho:this.f.ganho});this.n=0;this.p=0;}}
    return true;
  }
});
if(typeof module!=='undefined')module.exports=Estudio;
