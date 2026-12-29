/* ============================================================
   obpc-nuvem — guarda e entrega as músicas, vídeos e fotos da igreja (Cloudflare R2)
   Entrou no lugar da Cloudinary em dez/2026. Usado por nuvem.js.

   COMO COLOCAR NO AR (Cloudflare, mesma conta do obpc-og):
   1. R2 Object Storage: ativar e criar o bucket  obpc-midia
   2. Workers & Pages > Create > Worker. Nome: obpc-nuvem. Cole este arquivo e clique Deploy.
   3. Settings > Bindings > Add > R2 bucket. Nome da variável: BALDE. Bucket: obpc-midia
   4. Settings > Variables and Secrets > Add (tipo Secret). Nome: SENHA. Valor: uma senha só para enviar arquivos.
      A senha fica só aqui e nos aparelhos de quem envia. Nunca no código do site.

   POST /envia?pasta=&nome=            corpo = arquivo de até 95 MB   -> {secure_url, bytes}
   POST /partes?pasta=&nome=           começa um arquivo grande       -> {chave, id}
   POST /parte?chave=&id=&n=           corpo = parte n (1, 2, 3...)   -> {n, etag}
   POST /junta?chave=&id=              corpo = [{n, etag}]            -> {secure_url, bytes}
   POST /apaga                         corpo = {urls: [...]}          -> {resultado: [...]}
   GET  /uso                                                          -> {gb, limite}
   GET  /<arquivo>                     entrega, aceitando pedaços (Range)
   Tudo que é POST pede o cabeçalho X-Senha.
   ============================================================ */
const LIMITE = 9.5e9; // o grátis vai até 10 GB: para antes, para nunca gerar cobrança
const TIPOS = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', wma: 'audio/x-ms-wma', weba: 'audio/webm',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', '3gp': 'video/3gpp',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
};
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Senha, Range',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range',
  'Access-Control-Max-Age': '86400',
};
const resp = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const erro = (texto, status) => resp({ error: { message: texto } }, status);

const limpa = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
const extensao = n => (/\.([a-z0-9]+)$/i.exec(n) || [])[1]?.toLowerCase();

/* cada envio ganha um endereço novo: nada é gravado por cima */
function novaChave(q) {
  const ext = extensao(q.get('nome') || '');
  if (!TIPOS[ext]) return null;
  const pasta = String(q.get('pasta') || 'geral').split('/').map(limpa).filter(Boolean).join('/') || 'geral';
  const nome = limpa((q.get('nome') || '').replace(/\.[^.]+$/, '')).slice(0, 60) || 'arquivo';
  return `${pasta}/${Date.now().toString(36)}${crypto.randomUUID().slice(0, 6)}-${nome}.${ext}`;
}
const opcoes = chave => ({ httpMetadata: { contentType: TIPOS[extensao(chave)], cacheControl: 'public, max-age=31536000, immutable' } });

let total = null, contado = 0;
async function usado(env) {
  if (total === null || Date.now() - contado > 60000) {
    let soma = 0, cursor;
    do {
      const l = await env.BALDE.list({ cursor });
      for (const o of l.objects) soma += o.size;
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
    total = soma; contado = Date.now();
  }
  return total;
}

async function mesmaSenha(a, b) {
  const h = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

async function entrega(req, env, chave) {
  if (req.method === 'HEAD') {
    const o = await env.BALDE.head(chave);
    if (!o) return new Response(null, { status: 404, headers: CORS });
    const h = new Headers(CORS); o.writeHttpMetadata(h);
    h.set('Content-Length', o.size); h.set('Accept-Ranges', 'bytes'); h.set('ETag', o.httpEtag);
    return new Response(null, { headers: h });
  }
  const pede = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('Range') || '');
  let range;
  if (pede && (pede[1] || pede[2])) {
    range = pede[1] ? { offset: +pede[1], ...(pede[2] ? { length: +pede[2] - +pede[1] + 1 } : {}) } : { suffix: +pede[2] };
    if (range.length !== undefined && range.length < 1) range = undefined;
  }
  let o;
  try { o = await env.BALDE.get(chave, range ? { range } : {}); }
  catch (e) {
    if (!range) throw e;
    const c = await env.BALDE.head(chave);
    if (c) return new Response(null, { status: 416, headers: { ...CORS, 'Content-Range': `bytes */${c.size}` } });
  }
  if (!o) return erro('arquivo não encontrado', 404);
  const h = new Headers(CORS); o.writeHttpMetadata(h);
  h.set('Accept-Ranges', 'bytes'); h.set('ETag', o.httpEtag); h.set('X-Content-Type-Options', 'nosniff');
  if (!range) { h.set('Content-Length', o.size); return new Response(o.body, { headers: h }); }
  const ini = range.suffix ? Math.max(0, o.size - range.suffix) : range.offset;
  const n = Math.min(range.suffix || range.length || Infinity, o.size - ini);
  h.set('Content-Range', `bytes ${ini}-${ini + n - 1}/${o.size}`); h.set('Content-Length', n);
  return new Response(o.body, { status: 206, headers: h });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), q = u.searchParams, rota = u.pathname.slice(1);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!env.BALDE || !env.SENHA) return erro('falta ligar o BALDE ou a SENHA no worker', 500);
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (!rota) return resp({ ok: true, info: 'obpc-nuvem' });
      if (rota === 'uso') return resp({ gb: Math.round((await usado(env)) / 1e7) / 100, limite: LIMITE / 1e9 });
      let chave;
      try { chave = decodeURIComponent(rota); } catch (e) { return erro('endereço inválido', 400); }
      return entrega(req, env, chave);
    }
    if (req.method !== 'POST') return erro('não aceito', 405);
    if (!await mesmaSenha(req.headers.get('X-Senha') || '', encodeURIComponent(env.SENHA))) return erro('senha da nuvem errada', 401);

    const pronto = (chave, bytes) => resp({ secure_url: `${u.origin}/${chave}`, bytes });
    if (rota === 'confere') return resp({ ok: true });
    if (rota === 'apaga') {
      const urls = ((await req.json().catch(() => ({}))).urls || []).slice(0, 500);
      const chaves = urls.map(x => String(x)).filter(x => x.startsWith(u.origin + '/')).map(x => decodeURIComponent(x.slice(u.origin.length + 1).split('?')[0]));
      if (chaves.length) await env.BALDE.delete(chaves);
      total = null;
      return resp({ resultado: urls.map(url => ({ url, ok: String(url).startsWith(u.origin + '/') })) });
    }
    if (rota === 'junta') {
      const partes = await req.json().catch(() => []);
      const o = await env.BALDE.resumeMultipartUpload(q.get('chave'), q.get('id')).complete(partes.map(p => ({ partNumber: p.n, etag: p.etag })));
      total = null;
      return pronto(o.key, o.size);
    }
    if (!['envia', 'partes', 'parte'].includes(rota)) return erro('não aceito', 404);

    const tam = +req.headers.get('Content-Length') || 0;
    if (await usado(env) + tam > LIMITE) return erro('a nuvem está cheia: apague algum vídeo ou música antes', 507);
    if (rota === 'parte') {
      const p = await env.BALDE.resumeMultipartUpload(q.get('chave'), q.get('id')).uploadPart(+q.get('n'), req.body);
      total += tam;
      return resp({ n: p.partNumber, etag: p.etag });
    }
    const chave = novaChave(q);
    if (!chave) return erro('tipo de arquivo não aceito', 415);
    if (rota === 'partes') return resp({ chave, id: (await env.BALDE.createMultipartUpload(chave, opcoes(chave))).uploadId });
    if (!tam) return erro('arquivo vazio', 400);
    const o = await env.BALDE.put(chave, req.body, opcoes(chave));
    total += o.size;
    return pronto(chave, o.size);
  },
};
