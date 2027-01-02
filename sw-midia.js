/* Service worker do Estúdio de Mídia — só guarda o "esqueleto" do app.
   Nunca guarda Cloudinary, Firebase ou Workers (uploads e dados vão sempre direto). */
var VERSAO = 'midia-v30';
var ARQUIVOS = [
  './midia-estudio.html',
  './manifest-midia.json',
  './icone-midia-180.png',
  './icone-midia-192.png',
  './icone-midia-512.png',
  './paginas-real.css?v=1',
  './estudio-real.css?v=1',
  './nuvem.js?v=7',
  './culto-ao-vivo.js?v=2',
  './radio-aovivo.js?v=21',
  './radio-propria.js?v=20',
  './radio-musicas/lista.js?v=10',
  './radio-musicas/vinheta-culto-fim-homem.mp3?v=1',
  './radio-musicas/vinheta-culto-fim-mulher.mp3?v=1',
  './radio-musicas/vinheta-culto-homem.mp3?v=1',
  './radio-musicas/vinheta-culto-mulher.mp3?v=1',
  './envio-midia.js?v=5',
  './som-na-radio.js?v=2',
  './fotos-real/nogueira.webp',
  './fotos-real/parede-m.webp',
  './fotos-real/tecido.webp',
  './fotos-real/estudio/topo.webp',
  './fotos-real/estudio/culto.webp',
  './fotos-real/estudio/fotos.webp',
  './fotos-real/estudio/podcast.webp',
  './fotos-real/estudio/entrevista.webp',
  './icones/real/globo.webp',
  './icones/real/camera.webp',
  './icones/real/fotos.webp',
  './icones/real/microfone.webp',
  './icones/real/entrevista.webp',
  './icones/real/pasta.webp',
  './icones/real/cadeado.webp',
  './icones/real/celular.webp'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSAO).then(function (c) {
      return Promise.all(ARQUIVOS.map(function (a) { return c.add(a).catch(function () {}); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== VERSAO && k.indexOf('midia-') === 0; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // só arquivos do próprio site
  if (req.headers.has('range')) return; // pedaços de áudio/vídeo: não guardar
  // rede primeiro (sempre a versão mais nova); se estiver sem internet, usa o que está guardado
  e.respondWith(
    fetch(req).then(function (r) {
      if (r && r.status === 200 && (req.mode !== 'navigate' || !url.search)) { var cp = r.clone(); caches.open(VERSAO).then(function (c) { return c.put(req, cp); }).catch(function () {}); }
      return r;
    }).catch(function () {
      return caches.match(req).then(function (m) { return m || (req.mode === 'navigate' ? caches.match('./midia-estudio.html') : Response.error()); });
    })
  );
});
