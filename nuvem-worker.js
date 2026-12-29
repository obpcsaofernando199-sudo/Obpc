/* ============================================================
   obpc-nuvem: guarda e entrega as músicas, vídeos e fotos da igreja
   Cloudflare, plano grátis, SEM cartão (Durable Objects com SQLite). Entrou no lugar da Cloudinary em dez/2026.
   Passou do grátis = a Cloudflare recusa, não cobra. Grátis: 5 GB guardados, 100 mil pedidos por dia,
   sem limite do que é ouvido. Por isso nada de R2 aqui: ele pede cartão.

   Os arquivos ficam em 8 "gavetas" (um objeto pode ter até 1 GB no grátis), cortados em pedaços de 1 MB.
   Publicar: worker obpc-nuvem, ligação GAVETA -> classe Gaveta (new_sqlite_classes), segredo CODIGO.
   Senha dos envios: quem tem o CODIGO escolhe a senha uma vez em painel.html?nuvem=CODIGO.
   Para trocar a senha: publicar com outro CODIGO e abrir esse endereço de novo.

   POST /envia?pasta=&nome=            corpo = arquivo de até 8 MB    -> {secure_url, bytes}
   POST /partes?pasta=&nome=&tam=      começa um arquivo grande       -> {chave, id}
   POST /parte?chave=&n=               corpo = parte n (1, 2, 3...), 8 MB cada, menos a última
   POST /junta?chave=                                                 -> {secure_url, bytes}
   POST /apaga                         corpo = {urls: [...]}          -> {resultado: [...]}
   POST /cria-senha                    cabeçalho X-Codigo, corpo = senha nova
   GET  /uso                                                          -> {gb, limite}
   POST /libera?horas=3                libera a equipe sem senha por um tempo (0 = fecha agora) -> {ate}
   GET  /equipe                        -> {ate, passe} enquanto liberado; {ate: 0} fechado
   GET  /<gaveta>/<arquivo>            entrega, aceitando pedaços (Range)
   Os outros POST pedem o cabeçalho X-Senha.

   Equipe liberada (pedido do Pastor, 29/12/2026): na hora do culto ele abre e a equipe entra sem saber a senha.
   O passe é público enquanto está aberto, por isso só serve para enviar, na pasta da equipe e até um limite por vez;
   não apaga, não libera e não cria senha. A hora de fechar é conferida aqui, não no celular.
   O que entra pelo passe some sozinho em 72 h (no site já sai em 48 h), menos o som para a rádio (obpc_midia/radio).
   ============================================================ */
import { DurableObject } from 'cloudflare:workers';

const GAVETAS = 8, CABE = 575e6;             // 8 x 575 MB = 4,6 GB: para antes dos 5 GB
const PED = 1048576, PARTE = 8 * PED, LE = 4; // LE = pedaços por leitura
const EQ_HORAS = 12, EQ_BYTES = 6e8, EQ_ARQ = 150, EQ_PASTA = /^obpc_midia(\/|$)/; // limites de cada liberação da equipe
const EQ_SOME = 72 * 36e5;
const TIPOS = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', wma: 'audio/x-ms-wma', weba: 'audio/webm',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', '3gp': 'video/3gpp',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
};
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Senha, X-Codigo, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range',
  'Access-Control-Max-Age': '86400',
};
const resp = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const erro = (texto, status) => resp({ error: { message: texto } }, status);

const limpa = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
const extensao = n => (/\.([a-z0-9]+)$/i.exec(n) || [])[1]?.toLowerCase();


const codifica = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');

export class Gaveta extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS arq (chave TEXT PRIMARY KEY, tam INTEGER, ts INTEGER, pronto INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ped (chave TEXT, n INTEGER, d BLOB, PRIMARY KEY (chave, n)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS cfg (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS some (chave TEXT PRIMARY KEY, ate INTEGER)');
  }
  /* arquivo da equipe: marca a hora de sumir */
  async marca(chave) {
    this.sql.exec('INSERT OR REPLACE INTO some VALUES (?, ?)', chave, Date.now() + EQ_SOME);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + EQ_SOME);
  }
  async alarm() {
    for (const v of this.sql.exec('SELECT chave FROM some WHERE ate <= ?', Date.now()).toArray()) { this.tira(v.chave); this.sql.exec('DELETE FROM some WHERE chave = ?', v.chave); }
    const p = this.sql.exec('SELECT MIN(ate) AS m FROM some').one().m;
    if (p) await this.ctx.storage.setAlarm(Math.max(p, Date.now() + 1000));
  }
  uso() { return this.sql.exec('SELECT COALESCE(SUM(tam), 0) AS s FROM arq').one().s; }
  tira(chave) { this.sql.exec('DELETE FROM ped WHERE chave = ?', chave); this.sql.exec('DELETE FROM arq WHERE chave = ?', chave); }
  /* separa o lugar do arquivo; false = não cabe. Envio que ficou pela metade há mais de um dia sai */
  abre(chave, tam) {
    for (const v of this.sql.exec('SELECT chave FROM arq WHERE pronto = 0 AND ts < ?', Date.now() - 864e5).toArray()) this.tira(v.chave);
    if (this.uso() + tam > CABE) return false;
    this.sql.exec('INSERT INTO arq VALUES (?, ?, ?, 0)', chave, tam, Date.now());
    return true;
  }
  poe(chave, n, buf) {
    const a = this.sql.exec('SELECT tam, pronto FROM arq WHERE chave = ?', chave).toArray()[0], ini = (n - 1) * PARTE;
    if (!a || a.pronto || !(n >= 1) || buf.byteLength !== Math.min(PARTE, a.tam - ini)) return false;
    for (let i = 0; i < buf.byteLength; i += PED) this.sql.exec('INSERT OR REPLACE INTO ped VALUES (?, ?, ?)', chave, (ini + i) / PED, buf.slice(i, i + PED));
    return true;
  }
  fecha(chave) {
    const a = this.sql.exec('SELECT tam FROM arq WHERE chave = ?', chave).toArray()[0];
    if (!a || this.sql.exec('SELECT COUNT(*) AS c FROM ped WHERE chave = ?', chave).one().c !== Math.ceil(a.tam / PED)) return 0;
    this.sql.exec('UPDATE arq SET pronto = 1 WHERE chave = ?', chave);
    return a.tam;
  }
  inteiro(chave, buf) {
    if (!this.abre(chave, buf.byteLength)) return 0;
    this.poe(chave, 1, buf);
    return this.fecha(chave);
  }
  apaga(chaves) { for (const c of chaves) this.tira(c); }
  tamanho(chave) { return this.sql.exec('SELECT tam FROM arq WHERE chave = ? AND pronto = 1', chave).toArray()[0]?.tam ?? null; }
  /* pedaços a partir do n; ini negativo = começa contando do fim (bytes=-500) */
  le(chave, ini) {
    const tam = this.tamanho(chave);
    if (tam === null) return null;
    if (ini < 0) ini = Math.max(0, tam + ini);
    const n = Math.floor(ini / PED);
    return { tam, ini, n, d: this.sql.exec('SELECT d FROM ped WHERE chave = ? AND n >= ? AND n < ? ORDER BY n', chave, n, n + LE).toArray().map(x => x.d) };
  }
  /* senha dos envios (só na gaveta 0) */
  cfg(k) { return this.sql.exec('SELECT v FROM cfg WHERE k = ?', k).toArray()[0]?.v; }
  grava(k, v) { this.sql.exec('INSERT OR REPLACE INTO cfg VALUES (?, ?)', k, v); }
  async cria(codigo, senha) {
    const c = await codifica(codigo);
    if (this.cfg('codigo') === c) return false; // cada código vale uma vez
    this.grava('codigo', c); this.grava('senha', await codifica('obpc:' + senha));
    return true;
  }
  /* equipe liberada até uma hora marcada; cada liberação tem um passe novo. Aumentar o tempo mantém o passe e o que já foi gasto */
  equipe() { const e = JSON.parse(this.cfg('equipe') || 'null'); return e && e.ate > Date.now() ? e : null; }
  libera(horas) {
    const ate = horas ? Date.now() + horas * 36e5 : 0, e = this.equipe();
    this.grava('equipe', JSON.stringify(ate ? { passe: 'equipe-' + crypto.randomUUID(), bytes: 0, arq: 0, ...e, ate } : null));
    return ate;
  }
  /* conta o que a equipe manda nesta liberação */
  gasta(bytes) {
    const e = this.equipe();
    if (!e || e.bytes + bytes > EQ_BYTES || e.arq >= EQ_ARQ) return false;
    e.bytes += bytes; e.arq++; this.grava('equipe', JSON.stringify(e));
    return true;
  }
  async entra(senha) {
    if (/^equipe-[0-9a-f-]{36}$/.test(senha)) return this.equipe()?.passe === senha ? 'equipe' : 'fechada';
    if (this.erros > 30 && Date.now() - this.quando < 6e5) return 'espere';
    if (this.cfg('senha') && await codifica('obpc:' + senha) === this.cfg('senha')) { this.erros = 0; return 'ok'; }
    if (!(Date.now() - this.quando < 6e5)) this.erros = 0;
    this.quando = Date.now(); this.erros = (this.erros || 0) + 1;
    return 'errada';
  }
}

const gaveta = (env, n) => env.GAVETA.get(env.GAVETA.idFromName('g' + n));
const dona = (env, chave) => /^[0-7]\//.test(chave || '') ? gaveta(env, chave[0]) : null;

/* cada envio ganha um endereço novo: nada é gravado por cima. O primeiro número é a gaveta */
function novaChave(q) {
  const ext = extensao(q.get('nome') || '');
  if (!TIPOS[ext]) return null;
  const pasta = String(q.get('pasta') || 'geral').split('/').map(limpa).filter(Boolean).join('/') || 'geral';
  const nome = limpa((q.get('nome') || '').replace(/\.[^.]+$/, '')).slice(0, 60) || 'arquivo';
  return `${pasta}/${Date.now().toString(36)}${crypto.randomUUID().slice(0, 6)}-${nome}.${ext}`;
}
/* tenta uma gaveta ao acaso; se estiver cheia, a seguinte */
async function acha(env, chave, f) {
  const ini = Math.floor(Math.random() * GAVETAS);
  for (let i = 0; i < GAVETAS; i++) {
    const n = (ini + i) % GAVETAS, c = n + '/' + chave;
    if (await f(gaveta(env, n), c)) return c;
  }
  return null;
}

async function entrega(req, env, chave) {
  const g = dona(env, chave), h = new Headers(CORS);
  if (!g) return erro('arquivo não encontrado', 404);
  h.set('Content-Type', TIPOS[extensao(chave)] || 'application/octet-stream'); h.set('Cache-Control', 'public, max-age=31536000, immutable');
  h.set('Accept-Ranges', 'bytes'); h.set('X-Content-Type-Options', 'nosniff');
  if (req.method === 'HEAD') {
    const t = await g.tamanho(chave);
    if (t === null) return new Response(null, { status: 404, headers: CORS });
    h.set('Content-Length', t);
    return new Response(null, { headers: h });
  }
  let pede = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('Range') || '');
  if (pede && !pede[1] && !+pede[2] || pede && pede[1] && pede[2] && +pede[2] < +pede[1]) pede = null;
  let b = await g.le(chave, !pede ? 0 : pede[1] ? +pede[1] : -pede[2]);
  if (!b) return erro('arquivo não encontrado', 404);
  const { tam, ini } = b;
  if (ini >= tam) return new Response(null, { status: 416, headers: { ...CORS, 'Content-Range': `bytes */${tam}` } });
  const fim = pede && pede[1] && pede[2] ? Math.min(tam, +pede[2] + 1) : tam;
  let pos = ini, i = 0;
  const { readable, writable } = new FixedLengthStream(fim - ini);
  const corpo = new ReadableStream({
    async pull(c) {
      try {
        if (i >= b.d.length) { b = await g.le(chave, pos); i = 0; if (!b || !b.d.length) throw new Error('faltou um pedaço'); }
        const base = (b.n + i) * PED, p = new Uint8Array(b.d[i++]).subarray(pos - base, fim - base);
        pos += p.length;
        c.enqueue(p);
        if (pos >= fim) c.close();
      } catch (e) { c.error(e); }
    },
  }, { highWaterMark: 0 });
  corpo.pipeTo(writable).catch(() => {}); // quem ouve trocou de música: para aqui
  if (pede) h.set('Content-Range', `bytes ${ini}-${fim - 1}/${tam}`);
  return new Response(readable, { status: pede ? 206 : 200, headers: h });
}

async function atende(req, env) {
  const u = new URL(req.url), q = u.searchParams, rota = u.pathname.slice(1);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (!rota) return resp({ ok: true, info: 'obpc-nuvem' });
    if (rota === 'uso') {
      const s = await Promise.all([...Array(GAVETAS).keys()].map(n => gaveta(env, n).uso()));
      return resp({ gb: Math.round(s.reduce((x, y) => x + y, 0) / 1e7) / 100, limite: GAVETAS * CABE / 1e9 });
    }
    if (rota === 'equipe') {
      const e = await gaveta(env, 0).equipe(), r = resp(e ? { ate: e.ate, passe: e.passe, agora: Date.now() } : { ate: 0, agora: Date.now() });
      r.headers.set('Cache-Control', 'no-store');
      return r;
    }
    let chave;
    try { chave = decodeURIComponent(rota); } catch (e) { return erro('endereço inválido', 400); }
    return entrega(req, env, chave);
  }
  if (req.method !== 'POST') return erro('não aceito', 405);
  if (rota === 'cria-senha') {
    if (!env.CODIGO || await codifica(req.headers.get('X-Codigo') || '') !== await codifica(env.CODIGO)) return erro('este endereço não vale mais', 403);
    const s = (await req.text()).trim();
    if (s.length < 6) return erro('a senha precisa ter 6 letras ou números, ou mais', 400);
    return await gaveta(env, 0).cria(env.CODIGO, s) ? resp({ ok: true }) : erro('a senha já foi criada', 409);
  }
  let senha = '';
  try { senha = decodeURIComponent(req.headers.get('X-Senha') || ''); } catch (e) { /* senha torta = errada */ }
  const pode = await gaveta(env, 0).entra(senha);
  if (pode === 'espere') return erro('muitas tentativas: espere 10 minutos', 403);
  if (pode === 'fechada') return erro('o Pastor fechou a liberação da equipe (senha da nuvem)', 401);
  if (pode !== 'ok' && pode !== 'equipe') return erro('senha da nuvem errada', 401);
  const equipe = pode === 'equipe';
  if (rota === 'libera') {
    const h = Number(q.get('horas') || NaN);
    if (equipe) return erro('só o Pastor libera a equipe', 403);
    if (!(h >= 0 && h <= EQ_HORAS)) return erro('tempo inválido', 400);
    return resp({ ate: await gaveta(env, 0).libera(h), agora: Date.now() });
  }
  if (equipe && (rota === 'envia' || rota === 'partes') && !EQ_PASTA.test(q.get('pasta') || '')) return erro('a equipe não envia para esta pasta', 403);

  const pronto = (chave, bytes) => resp({ secure_url: `${u.origin}/${chave}`, bytes });
  if (rota === 'confere') return resp({ ok: true });
  if (rota === 'apaga') {
    if (equipe) return erro('a equipe liberada não apaga da nuvem', 403);
    const urls = ((await req.json().catch(() => ({}))).urls || []).slice(0, 500), por = {};
    const resultado = urls.map(url => {
      let c = '';
      if (String(url).startsWith(u.origin + '/')) try { c = decodeURIComponent(String(url).slice(u.origin.length + 1).split('?')[0]); } catch (e) { /* endereço torto */ }
      const ok = !!dona(env, c);
      if (ok) (por[c[0]] ||= []).push(c);
      return { url, ok };
    });
    await Promise.all(Object.keys(por).map(n => gaveta(env, n).apaga(por[n])));
    return resp({ resultado });
  }
  /* o som para a rádio fica; o resto do que a equipe manda some sozinho */
  const marca = async c => { if (c && equipe && !/^\d\/obpc_midia\/radio\//.test(c)) await gaveta(env, c[0]).marca(c); };
  const LIMITE = 'a equipe chegou ao limite de envios desta liberação', CHEIA = 'a nuvem está cheia: apague algum vídeo ou música antes', g = dona(env, q.get('chave'));
  if (rota === 'junta') {
    const t = g ? await g.fecha(q.get('chave')) : 0;
    return t ? pronto(q.get('chave'), t) : erro('faltou um pedaço do arquivo', 400);
  }
  if (rota === 'partes') {
    const chave = novaChave(q), tam = +q.get('tam');
    if (!chave) return erro('tipo de arquivo não aceito', 415);
    if (!(tam > 0)) return erro('arquivo vazio', 400);
    if (equipe && !await gaveta(env, 0).gasta(tam)) return erro(LIMITE, 403);
    const c = await acha(env, chave, (x, c) => x.abre(c, tam));
    await marca(c);
    return c ? resp({ chave: c, id: c }) : erro(CHEIA, 507);
  }
  if (rota !== 'envia' && rota !== 'parte') return erro('não aceito', 404);
  if (+req.headers.get('Content-Length') > PARTE) return erro('arquivo grande demais para um pedaço', 413);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return erro('arquivo vazio', 400);
  if (buf.byteLength > PARTE) return erro('arquivo grande demais para um pedaço', 413);
  if (rota === 'parte') return g && await g.poe(q.get('chave'), +q.get('n'), buf) ? resp({ n: +q.get('n') }) : erro('pedaço errado', 400);
  const chave = novaChave(q);
  if (!chave) return erro('tipo de arquivo não aceito', 415);
  if (equipe && !await gaveta(env, 0).gasta(buf.byteLength)) return erro(LIMITE, 403);
  const c = await acha(env, chave, (x, c) => x.inteiro(c, buf));
  await marca(c);
  return c ? pronto(c, buf.byteLength) : erro(CHEIA, 507);
}

export default {
  async fetch(req, env) {
    try { return await atende(req, env); }
    catch (e) { console.error(e); return erro('a nuvem não respondeu agora', 503); } // também quando passa do grátis do dia
  },
};
