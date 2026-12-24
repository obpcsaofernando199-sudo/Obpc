/* PAINEL REALISTA NAS OUTRAS PÁGINAS DA IGREJA (igual às ferramentas da Central FCosta).
   Só aparência: cada botão vira uma tecla em relevo com a cor que já tinha; topo, cartões e campos ganham cara de metal.
   Não mexe em folha impressa nem em arte que vira imagem. Para desligar numa página: tire a linha painel-real.js dela. */
(function () {
  'use strict';
  if (window.__painelReal) return; window.__painelReal = 1;
  var pg = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  if (/^(index|painel|agenda|banners_culto)\.html$/.test(pg)) return; /* estas usam o painel-real.css */
  var raiz = document.documentElement;
  if (raiz.hasAttribute('data-painel')) return;

  var ESC = 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'600\' height=\'300\'%3E%3Cfilter id=\'a\' x=\'0\' y=\'0\' width=\'100%25\' height=\'100%25\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'.003 1.1\' numOctaves=\'3\' seed=\'4\' stitchTiles=\'stitch\'/%3E%3CfeColorMatrix values=\'0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 .42 0 0 0 -.1\'/%3E%3C/filter%3E%3Crect width=\'600\' height=\'300\' filter=\'url(%23a)\'/%3E%3C/svg%3E")';
  var PAR = 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 32 32\'%3E%3CradialGradient id=\'g\' cx=\'.35\' cy=\'.28\' r=\'.85\'%3E%3Cstop offset=\'0\' stop-color=\'%23f7f9fa\'/%3E%3Cstop offset=\'.45\' stop-color=\'%239aa2a9\'/%3E%3Cstop offset=\'1\' stop-color=\'%23434a51\'/%3E%3C/radialGradient%3E%3Ccircle cx=\'16\' cy=\'16\' r=\'15.5\' opacity=\'.6\'/%3E%3Ccircle cx=\'16\' cy=\'16\' r=\'13\' fill=\'url(%23g)\'/%3E%3Cpath transform=\'rotate(28 16 16)\' d=\'M6 14.4h20v3.2H6z\' fill=\'%2314181c\'/%3E%3C/svg%3E")';
  var st = document.createElement('style'); st.id = 'painel-real-paginas'; st.media = 'screen';
  st.textContent =
    '.pk-t.pk-t.pk-t{background-color:var(--pk)!important;background-image:linear-gradient(180deg,rgba(255,255,255,var(--pg,.24)),rgba(255,255,255,.03) 48%,rgba(0,0,0,.03) 52%,rgba(0,0,0,.2))!important;border-color:transparent!important;' +
    'box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 -2px 3px rgba(0,0,0,.2),0 3px 0 color-mix(in srgb,var(--pk) 50%,#000),0 5px 6px rgba(0,0,0,.4),0 0 0 2px #0c0e11!important;transition:transform .08s ease,filter .15s ease!important;touch-action:manipulation}' +
    '@media(hover:hover){.pk-t.pk-t.pk-t:hover:not(:disabled){filter:brightness(1.07) saturate(1.1)}}' +
    '.pk-t.pk-t.pk-t:active:not(:disabled){transform:translateY(2px);box-shadow:inset 0 2px 5px rgba(0,0,0,.4),0 1px 0 color-mix(in srgb,var(--pk) 50%,#000),0 0 0 2px #0c0e11!important}' +
    '.pk-t.pk-t.pk-t:is(.on,.ativo,.active,.sel,[aria-pressed=true],[aria-selected=true]){box-shadow:inset 0 0 9px 2px rgba(255,255,255,.4),0 1px 0 color-mix(in srgb,var(--pk) 50%,#000),0 0 0 2px #0c0e11,0 0 13px 4px color-mix(in srgb,var(--pk) 70%,transparent)!important}' +
    '.pk-t.pk-t.pk-t:focus-visible{outline:3px solid #ff9f1a!important;outline-offset:3px}' +
    '.pk-r.pk-r{background-image:' + PAR + ',' + PAR + ',' + ESC + ',linear-gradient(180deg,rgba(255,255,255,.2),transparent 45%,rgba(0,0,0,.2)),var(--pi,none)!important;background-size:11px 11px,11px 11px,600px 300px,auto,auto!important;background-position:5px 5px,calc(100% - 5px) 5px,0 0,0 0,0 0!important;background-repeat:no-repeat,no-repeat,repeat,repeat,no-repeat!important;' +
    'box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -2px 2px rgba(0,0,0,.35),0 1px 0 #0a0c0e,0 4px 9px rgba(0,0,0,.35)!important}' +
    '#fca-flut{width:auto!important}' +
    '.pk-c.pk-c{box-shadow:inset 0 1px 0 rgba(255,255,255,var(--pl,.9)),inset 0 -2px 2px rgba(0,0,0,.12),0 0 0 1px rgba(0,0,0,.35),0 4px 7px rgba(0,0,0,.26)!important}' +
    '.pk-i.pk-i{box-shadow:inset 0 2px 5px rgba(0,0,0,.3),inset 0 0 0 1px rgba(0,0,0,.28),0 1px 0 rgba(255,255,255,.3)!important}' +
    'body.pk-f{background-image:' + ESC + '!important;background-size:600px 300px!important;background-repeat:repeat!important}' +
    '.pk-medir,.pk-medir *,.pk-medir *::before{transition:none!important}' +
    '@media(prefers-reduced-motion:reduce){.pk-t.pk-t.pk-t{transition:none!important}}';

  var TEC = 'button,input[type=button],input[type=submit],input[type=reset],[role=button],a,label[class*=btn],label[class*=bot]';
  var CAR = '.card,.cartao,.box,.bloco,.painel,.panel,.caixa,.kpi,.item,.secao,fieldset,main>section,.wrap>section,.container>section,details';
  var CAM = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=button]):not([type=submit]):not([type=reset]):not([type=hidden]),select,textarea';
  /* papel e arte que vira imagem ou PDF: não tocar */
  var PAPEL = '.folha,.page,.pagina,.a4,.sheet,.paper,.papel,.doc,.documento,.contrato,.recibo,.preview,.previa,.banner,.arte,.slide,[id*=folha],[id*=preview],[id*=previa],[id*=documento],[id*=banner],[contenteditable=true],canvas,#fc-sino,#fca-fundo,.leaflet-container,.maplibregl-map,.mapboxgl-map';

  function cor(s) { var m = (s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; var v = m[1].split(/[\s,\/]+/).map(parseFloat); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; }
  function luz(c) { return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
  function corDoFundo(cs) {
    var c = cor(cs.backgroundColor); if (c && c[3] > 0.5) return c;
    if (/gradient/.test(cs.backgroundImage)) {
      var l = (cs.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(cor).filter(function (x) { return x && x[3] > 0.5; });
      if (l.length) { var a = l[0], b = l[l.length - 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 1]; }
    }
    return null;
  }
  function todos(base, sel) { var l = [].slice.call(base.querySelectorAll(sel)); if (base.matches && base.matches(sel)) l.unshift(base); return l; }
  function livre(e) { return !e.closest(PAPEL); }

  function vestir(base) {
    var tec = todos(base, TEC).filter(livre), car = todos(base, CAR).filter(function (e) { return livre(e) && !e.querySelector(PAPEL); }), cam = todos(base, CAM).filter(livre);
    var plano = [];
    raiz.classList.add('pk-medir');
    tec.forEach(function (e) { e.classList.remove('pk-t'); }); car.forEach(function (e) { e.classList.remove('pk-c'); }); cam.forEach(function (e) { e.classList.remove('pk-i'); });
    /* primeiro só lê, depois só escreve: não pesa no celular */
    tec.forEach(function (e) {
      var cs = getComputedStyle(e), tx = cor(cs.color) || [0, 0, 0, 1], c = corDoFundo(cs), w = e.offsetWidth;
      if (w && (w < 28 || e.offsetHeight < 22)) return;                  /* x pequeno, bolinha */
      if (/url\(/.test(cs.backgroundImage)) return;                       /* botão que é foto */
      if (e.tagName === 'A') {                                            /* link comum fica como está: só vira tecla o que já parece botão */
        if (!/flex|inline-block|^block/.test(cs.display) || parseFloat(cs.borderTopLeftRadius) < 5 || parseFloat(cs.paddingLeft) < 6 || e.offsetHeight > 130) return;
      }
      if (!c) { if (parseFloat(cs.borderTopWidth) < 1 || cs.borderTopStyle === 'none') return; c = luz(tx) > 0.55 ? [52, 58, 65] : [232, 236, 239]; }
      plano.push([e, 'pk-t', { '--pk': 'rgb(' + c.slice(0, 3).map(Math.round).join(',') + ')', '--pg': luz(tx) > 0.6 ? '.2' : '.6' }]);
    });
    car.forEach(function (e) {
      var cs = getComputedStyle(e), c = corDoFundo(cs);
      if (c && parseFloat(cs.borderTopLeftRadius) >= 4 && cs.position !== 'fixed') plano.push([e, 'pk-c', { '--pl': luz(c) < 0.45 ? '.2' : '.9' }]);
    });
    cam.forEach(function (e) { var c = cor(getComputedStyle(e).backgroundColor); if (c && c[3] > 0.5) plano.push([e, 'pk-i', {}]); });
    plano.forEach(function (p) { for (var k in p[2]) p[0].style.setProperty(k, p[2][k]); p[0].classList.add(p[1]); });
    raiz.classList.remove('pk-medir');
  }
  function fundoETopo() {
    var semTopo = /^midia-estudio/.test(pg); /* o topo de lá já é uma placa própria */
    var b = document.body; b.classList.remove('pk-f');
    if (getComputedStyle(b).backgroundImage === 'none' && !/gradient|url/.test(getComputedStyle(raiz).backgroundImage)) b.classList.add('pk-f');
    var t = [].slice.call(document.querySelectorAll('header,#fc-barra,.topo,.topbar,.cabecalho,.header')).filter(function (e) { return livre(e) && !e.parentElement.closest('.pk-r'); });
    for (var i = 0; i < t.length; i++) {
      var e = t[i]; e.classList.remove('pk-r');
      var cs = getComputedStyle(e), c = corDoFundo(cs), r = e.getBoundingClientRect();
      if (semTopo || !c || /url\(/.test(cs.backgroundImage) || r.width < innerWidth * 0.6 || r.height > 320) continue;
      e.style.setProperty('--pi', cs.backgroundImage); e.classList.add('pk-r'); break;
    }
  }
  var obs, fila = [], esp = 0, OPC = { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-theme', 'aria-pressed', 'aria-selected', 'disabled'] };
  function rodar() {
    esp = 0; var l = fila; fila = [];
    if (l.indexOf(document.body) > -1 || l.length > 60) l = [document.body];
    l = l.filter(function (e, i) { return e.isConnected && l.indexOf(e) === i && !l.some(function (o) { return o !== e && o.contains(e); }); });
    obs.disconnect();
    try { l.forEach(vestir); if (l[0] === document.body) fundoETopo(); } catch (er) { }
    obs.observe(raiz, OPC);
  }
  function pedir(e) { fila.push(e); if (!esp) esp = setTimeout(rodar, 90); }
  function ligar() {
    document.head.appendChild(st);
    obs = new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'childList') { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK)$/.test(n.tagName)) pedir(document.body.contains(n) ? n : document.body); }); }
        else pedir(m.target === raiz ? document.body : m.target);
      });
    });
    fila = [document.body]; rodar();
    window.addEventListener('load', function () { pedir(document.body); });
  }
  if (document.body) ligar(); else document.addEventListener('DOMContentLoaded', ligar);
})();
