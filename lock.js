// Private models. Each one is stored as p/<name>.enc: a random AES-256-GCM key encrypts the page, and that key is
// wrapped with an RSA-OAEP public key. The RSA private key sits in locked.json, encrypted with a key derived from
// the passphrase (PBKDF2). So a page can be (re)encrypted with the public key alone, but opening needs the passphrase.
const Lock = (() => {
  const S = crypto.subtle, KEY = 'shisho-key', RSA = { name: 'RSA-OAEP', hash: 'SHA-256' }, ITER = 600000;
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const b64 = async buf => { const u = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ng; r.readAsDataURL(new Blob([buf])); }); return u.slice(u.indexOf(',') + 1); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const passKey = async (pw, salt, iter) => S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    await S.importKey('raw', new TextEncoder().encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  // sealed data: [2 bytes wrapped-key length][wrapped key][12 bytes iv][ciphertext]
  async function seal(pubB64, data) {
    const pub = await S.importKey('spki', un64(pubB64), RSA, false, ['encrypt']), raw = rnd(32), iv = rnd(12);
    const w = new Uint8Array(await S.encrypt(RSA, pub, raw)), k = await S.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const c = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, k, data)), out = new Uint8Array(2 + w.length + 12 + c.length);
    out[0] = w.length >> 8; out[1] = w.length & 255; out.set(w, 2); out.set(iv, 2 + w.length); out.set(c, 14 + w.length);
    return out;
  }
  async function open(privB64, buf) {
    const b = new Uint8Array(buf), n = b[0] << 8 | b[1], priv = await S.importKey('pkcs8', un64(privB64), RSA, false, ['decrypt']);
    const k = await S.importKey('raw', await S.decrypt(RSA, priv, b.subarray(2, 2 + n)), 'AES-GCM', false, ['decrypt']);
    return S.decrypt({ name: 'AES-GCM', iv: b.subarray(2 + n, 14 + n) }, k, b.subarray(14 + n));
  }
  async function create(pw) {   // new key pair, private half under the passphrase
    const kp = await S.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
    const salt = rnd(16), iv = rnd(12), priv = await S.exportKey('pkcs8', kp.privateKey);
    const wrapped = await S.encrypt({ name: 'AES-GCM', iv }, await passKey(pw, salt, ITER), priv);
    return { priv: await b64(priv), head: { v: 1, iter: ITER, salt: await b64(salt), iv: await b64(iv), key: await b64(wrapped), pub: await b64(await S.exportKey('spki', kp.publicKey)) } };
  }
  const privOf = async (L, pw) => b64(await S.decrypt({ name: 'AES-GCM', iv: un64(L.iv) }, await passKey(pw, un64(L.salt), L.iter), un64(L.key)));
  // the opened key is kept for this tab, or on this device when asked; it is tied to the public key it belongs to
  const keep = (L, priv, dev) => { forget(); (dev ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ pub: L.pub, priv })); };
  const forget = () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); };
  const kept = L => { try { const k = JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY)); return k && L.pub && k.pub === L.pub ? k.priv : null; } catch (e) { return null; } };
  return {
    b64, un64, seal, open, create, privOf, keep, forget, kept,
    encPath: f => 'p/' + f.replace(/\.html$/, '') + '.enc',
    json: async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); },
    unlock: async (L, pw, dev) => { const p = await privOf(L, pw); keep(L, p, dev); return p; },
    list: async L => { const p = kept(L); return p && L.list ? JSON.parse(new TextDecoder().decode(await open(p, un64(L.list)))) : null; }   // null = still locked
  };
})();
