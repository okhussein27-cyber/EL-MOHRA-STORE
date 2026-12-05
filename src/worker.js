// المهرة أوريجينال: Cloudflare Worker (API + static assets) backed by D1.
const enc = new TextEncoder();
const SEC_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
};
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
const fail = (msg, status = 400) => json({ error: msg }, status);

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
async function safeEqual(a, b) {
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const A = new Uint8Array(x), B = new Uint8Array(y); let d = 0;
  for (let i = 0; i < A.length; i++) d |= A[i] ^ B[i];
  return d === 0;
}
const getCookie = (req, name) => (req.headers.get('Cookie') || '').split(/;\s*/).map(c => c.split('=')).find(c => c[0] === name)?.[1];
const PBKDF_ITER = 100000;
async function pbkdf(pw, salt, iter) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256));
}
async function hashPw(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `${PBKDF_ITER}:${b64u(salt)}:${await pbkdf(pw, salt, PBKDF_ITER)}`; }
async function checkPw(env, pw) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='admin_pw_hash'").first();
  if (row && row.value) { const [it, s, h] = row.value.split(':'); return safeEqual(await pbkdf(pw, unb64u(s), +it), h); }
  return env.ADMIN_PASSWORD ? safeEqual(pw, env.ADMIN_PASSWORD) : false;
}
async function pwEpoch(env) { const r = await env.DB.prepare("SELECT value FROM settings WHERE key='admin_pw_epoch'").first(); return r ? Number(r.value) || 0 : 0; }
async function makeSession(env) {
  const p = b64u(enc.encode(JSON.stringify({ iat: Date.now(), exp: Date.now() + 12 * 3600e3 })));
  return `${p}.${await hmac(env.SESSION_SECRET, p)}`;
}
async function isAdmin(req, env) {
  const tok = getCookie(req, 'debo_s'); if (!tok || !env.SESSION_SECRET) return false;
  const [p, sig] = tok.split('.'); if (!p || !sig) return false;
  if (!(await safeEqual(sig, await hmac(env.SESSION_SECRET, p)))) return false;
  try { const d = JSON.parse(new TextDecoder().decode(unb64u(p))); return d.exp > Date.now() && (d.iat || 0) >= await pwEpoch(env); } catch { return false; }
}
const cookie = (v, maxAge) => `debo_s=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const ip = req => req.headers.get('CF-Connecting-IP') || 'local';

async function limited(env, bucket, req, max, windowSec) {
  const now = Math.floor(Date.now() / 1000), who = ip(req);
  const r = await env.DB.prepare('SELECT COUNT(*) c FROM rate_limits WHERE bucket=? AND ip=? AND ts>?').bind(bucket, who, now - windowSec).first();
  return r.c >= max;
}
async function hit(env, bucket, req) {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO rate_limits(bucket,ip,ts) VALUES(?,?,?)').bind(bucket, ip(req), now),
    env.DB.prepare('DELETE FROM rate_limits WHERE ts<?').bind(now - 86400),
  ]);
}
const normPhone = v => String(v ?? '').replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x0660).replace(/[\u06F0-\u06F9]/g, c => c.charCodeAt(0) - 0x06F0).replace(/[^\d]/g, '').slice(0, 20);
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
const int = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };

async function settings(env) {
  const rows = (await env.DB.prepare('SELECT key,value FROM settings').all()).results;
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}
const PUBLIC_KEYS = ['store_name', 'whatsapp', 'shipping', 'free_ship_over', 'tagline', 'about', 'wallet_number', 'instapay', 'pickup_note'];

async function productList(env, onlyActive) {
  const where = onlyActive ? 'WHERE active=1' : '';
  const ps = (await env.DB.prepare(`SELECT id,name,category,price,old_price,size,description,in_stock,active,stock FROM products ${where} ORDER BY id DESC`).all()).results;
  const imgs = (await env.DB.prepare('SELECT id,product_id FROM product_images ORDER BY position,id').all()).results;
  const by = {}; imgs.forEach(i => (by[i.product_id] ||= []).push(i.id));
  return ps.map(p => ({ ...p, images: by[p.id] || [] }));
}

function sniff(bytes) {
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}
const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

function parseProduct(b) {
  const name = clean(b.name, 120) || 'منتج جديد', category = clean(b.category, 40) || 'عطور';
  const price = int(b.price, 0, 1000000); const old = b.old_price === '' || b.old_price == null ? null : int(b.old_price, 0, 1000000);
  const isActive = !(b.active === false || b.active === 0); if (price == null) return null;
  return { name, category, price, old_price: old && old > price ? old : null, size: clean(b.size, 40), description: clean(b.description, 3000), in_stock: b.in_stock ? 1 : 0, stock: b.stock === '' || b.stock == null ? null : int(b.stock, 0, 100000), active: b.active === false || b.active === 0 ? 0 : 1 };
}

async function api(req, env, url) {
  const path = url.pathname, m = req.method;
  // ---- public
  if (path === '/api/config' && m === 'GET') {
    const s = await settings(env); return json(Object.fromEntries(PUBLIC_KEYS.map(k => [k, s[k] ?? ''])), 200, { 'Cache-Control': 'public, max-age=60' });
  }
  if (path === '/api/products' && m === 'GET') return json(await productList(env, true), 200, { 'Cache-Control': 'no-store' });
  let mm;
  if ((mm = path.match(/^\/api\/products\/(\d+)$/)) && m === 'GET') {
    const p = (await productList(env, true)).find(x => x.id === +mm[1]); return p ? json(p) : fail('not found', 404);
  }
  if (path === '/api/orders' && m === 'POST') {
    if (!(req.headers.get('Content-Type') || '').includes('application/json')) return fail('bad type', 415);
    let b; try { b = await req.json(); } catch { return fail('bad json'); }
    if (b.hp) return json({ ok: true, id: 0 }); // honeypot
    if (await limited(env, 'order', req, 15, 3600)) return fail('محاولات كتير، جرب بعد شوية', 429);
    const pickup = b.delivery === 'pickup'; const name = clean(b.name, 80), phone = normPhone(b.phone), gov = pickup ? 'استلام من المحل' : clean(b.governorate, 40), address = pickup ? '-' : clean(b.address, 300), notes = clean(b.notes, 300);
    if (name.length < 2) return fail('اكتبي الاسم');
    if (!/^(20|0)?1[0125]\d{8}$/.test(phone)) return fail('رقم الموبايل مش مظبوط. اكتبيه زي 01012345678');
    if (!gov) return fail('اختاري المحافظة');
    if (!pickup && address.length < 4) return fail('اكتبي العنوان بالتفصيل');
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) return fail('السلة فاضية');
    const ids = [...new Set(b.items.map(i => int(i.id, 1, 1e9)))]; if (ids.includes(null)) return fail('منتج غير صالح');
    const rows = (await env.DB.prepare(`SELECT id,name,price,in_stock,active,stock FROM products WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results;
    const map = Object.fromEntries(rows.map(r => [r.id, r])); const lines = [];
    for (const it of b.items) {
      const p = map[int(it.id, 1, 1e9)], qty = int(it.qty, 1, 20);
      if (!p || !p.active || !p.in_stock || !qty || p.price < 1) return fail('منتج مش متاح دلوقتي: ' + (p ? p.name : ''));
      lines.push({ id: p.id, name: p.name, price: p.price, qty });
    }
    const need = {}; for (const l of lines) need[l.id] = (need[l.id] || 0) + l.qty;
    for (const id of Object.keys(need)) { const p = map[id]; if (p.stock != null && need[id] > p.stock) return fail(p.stock <= 0 ? `${p.name} خلص من المخزون` : `المتاح من ${p.name} ${p.stock} بس، قلّلي الكمية`); }
    const s = await settings(env); const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
    const free = int(s.free_ship_over, 0, 1e7), ship = int(s.shipping, 0, 1e5) ?? 0; const shipping = pickup || (free && subtotal >= free) ? 0 : ship;
    const total = subtotal + shipping;
    const token = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    const payment = b.payment === 'transfer' ? 'transfer' : 'cod'; if (payment === 'transfer' && !s.wallet_number && !s.instapay) return fail('التحويل مش متاح دلوقتي');
    const taken = [];
    const giveBack = async () => { for (const [id, q] of taken) await env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id=? AND stock IS NOT NULL').bind(q, id).run(); };
    for (const id of Object.keys(need)) {
      if (map[id].stock == null) continue;
      const rr = await env.DB.prepare('UPDATE products SET stock = stock - ? WHERE id=? AND stock IS NOT NULL AND stock >= ?').bind(need[id], id, need[id]).run();
      if (!rr.meta.changes) { await giveBack(); return fail(`المتاح من ${map[id].name} اتغيّر، حدّثي الصفحة وجرّبي تاني`, 409); }
      taken.push([id, need[id]]);
    }
    let r;
    try { r = await env.DB.prepare('INSERT INTO orders(name,phone,governorate,address,notes,subtotal,shipping,total,payment,delivery,proof_token) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(name, phone, gov, address, notes, subtotal, shipping, total, payment, pickup ? 'pickup' : 'delivery', token).run(); } catch (e) { await giveBack(); throw e; }
    const oid = r.meta.last_row_id;
    try { await env.DB.batch(lines.map(l => env.DB.prepare('INSERT INTO order_items(order_id,product_id,name,price,qty) VALUES(?,?,?,?,?)').bind(oid, l.id, l.name, l.price, l.qty))); } catch (e) { await env.DB.prepare('DELETE FROM orders WHERE id=?').bind(oid).run(); await giveBack(); throw e; }
    await hit(env, 'order', req);
    return json({ ok: true, id: oid, subtotal, shipping, total, payment, delivery: pickup ? 'pickup' : 'delivery', proof_token: payment === 'transfer' ? token : '', items: lines });
  }
  if (path === '/api/orders/proof' && m === 'POST') {
    if (req.headers.get('X-Debo') !== '1') return fail('forbidden', 403);
    if (await limited(env, 'proof', req, 20, 3600)) return fail('محاولات كتير، جرب بعد شوية', 429);
    const oid = int(url.searchParams.get('order_id'), 1, 1e9), tok = url.searchParams.get('token') || '';
    const o = oid && await env.DB.prepare('SELECT proof_token,payment FROM orders WHERE id=?').bind(oid).first();
    if (!o || !o.proof_token || o.payment !== 'transfer' || !(await safeEqual(tok, o.proof_token))) return fail('not found', 404);
    const buf = new Uint8Array(await req.arrayBuffer()); if (buf.length < 100 || buf.length > 800 * 1024) return fail('حجم الصورة غير مناسب');
    const mime = sniff(buf); if (!mime) return fail('نوع الصورة غير مدعوم (JPG أو PNG أو WebP)');
    await env.DB.prepare('INSERT INTO order_proofs(order_id,mime,data) VALUES(?,?,?) ON CONFLICT(order_id) DO UPDATE SET mime=excluded.mime,data=excluded.data').bind(oid, mime, toB64(buf)).run();
    await hit(env, 'proof', req);
    return json({ ok: true });
  }
  // ---- admin auth
  if (path === '/api/admin/login' && m === 'POST') {
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return fail('not configured', 503);
    if (await limited(env, 'login', req, 8, 900)) return fail('محاولات كتير. استنى 15 دقيقة.', 429);
    let b; try { b = await req.json(); } catch { return fail('bad json'); }
    if (!(await checkPw(env, String(b.password || '')))) { await hit(env, 'login', req); return fail('كلمة السر غلط', 401); }
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(await makeSession(env), 43200) });
  }
  if (path.startsWith('/api/admin/')) {
    if (!(await isAdmin(req, env))) return fail('unauthorized', 401);
    if (m !== 'GET') { // CSRF: custom header + same-origin
      if (req.headers.get('X-Debo') !== '1') return fail('forbidden', 403);
      const o = req.headers.get('Origin'); if (o && new URL(o).host !== url.host) return fail('forbidden', 403);
    }
    if (path === '/api/admin/password' && m === 'POST') {
      if (await limited(env, 'pwchange', req, 5, 900)) return fail('محاولات كتير. استنى 15 دقيقة.', 429);
      const b = await req.json().catch(() => ({})); const cur = String(b.current || ''), nxt = String(b.next || '');
      if (!(await checkPw(env, cur))) { await hit(env, 'pwchange', req); return fail('كلمة السر الحالية غلط', 403); }
      if (nxt.length < 8 || nxt.length > 128) return fail('كلمة السر الجديدة لازم تكون 8 حروف أو أكتر');
      if (nxt === cur) return fail('كلمة السر الجديدة لازم تختلف عن الحالية');
      const h = await hashPw(nxt), now = Date.now();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO settings(key,value) VALUES('admin_pw_hash',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(h),
        env.DB.prepare("INSERT INTO settings(key,value) VALUES('admin_pw_epoch',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String(now)),
      ]);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie(await makeSession(env), 43200) });
    }
    if (path === '/api/admin/logout') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    if (path === '/api/admin/me') return json({ ok: true });
    if (path === '/api/admin/products' && m === 'GET') return json(await productList(env, false));
    if (path === '/api/admin/products' && m === 'POST') {
      const p = parseProduct(await req.json().catch(() => ({}))); if (!p) return fail('الاسم والسعر مطلوبين');
      const r = await env.DB.prepare('INSERT INTO products(name,category,price,old_price,size,description,in_stock,active,stock) VALUES(?,?,?,?,?,?,?,?,?)').bind(p.name, p.category, p.price, p.old_price, p.size, p.description, p.in_stock, p.active, p.stock).run();
      return json({ ok: true, id: r.meta.last_row_id });
    }
    if ((mm = path.match(/^\/api\/admin\/products\/(\d+)$/))) {
      const id = +mm[1];
      if (m === 'PUT') {
        const p = parseProduct(await req.json().catch(() => ({}))); if (!p) return fail('الاسم والسعر مطلوبين');
        await env.DB.prepare('UPDATE products SET name=?,category=?,price=?,old_price=?,size=?,description=?,in_stock=?,active=?,stock=? WHERE id=?').bind(p.name, p.category, p.price, p.old_price, p.size, p.description, p.in_stock, p.active, p.stock, id).run();
        return json({ ok: true });
      }
      if (m === 'DELETE') { await env.DB.batch([env.DB.prepare('DELETE FROM product_images WHERE product_id=?').bind(id), env.DB.prepare('DELETE FROM products WHERE id=?').bind(id)]); return json({ ok: true }); }
    }
    if (path === '/api/admin/images' && m === 'POST') {
      const pid = int(url.searchParams.get('product_id'), 1, 1e9); if (!pid) return fail('bad product');
      if (!(await env.DB.prepare('SELECT id FROM products WHERE id=?').bind(pid).first())) return fail('not found', 404);
      const cnt = (await env.DB.prepare('SELECT COUNT(*) c FROM product_images WHERE product_id=?').bind(pid).first()).c; if (cnt >= 6) return fail('الحد الأقصى 6 صور للمنتج');
      const buf = new Uint8Array(await req.arrayBuffer()); if (buf.length < 100 || buf.length > 800 * 1024) return fail('حجم الصورة غير مناسب');
      const mime = sniff(buf); if (!mime) return fail('نوع الصورة غير مدعوم (JPG أو PNG أو WebP)');
      const pos = (await env.DB.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM product_images WHERE product_id=?').bind(pid).first()).p;
      const r = await env.DB.prepare('INSERT INTO product_images(product_id,position,mime,data) VALUES(?,?,?,?)').bind(pid, pos, mime, toB64(buf)).run();
      return json({ ok: true, id: r.meta.last_row_id });
    }
    if ((mm = path.match(/^\/api\/admin\/images\/(\d+)$/))) {
      const id = +mm[1];
      if (m === 'DELETE') { await env.DB.prepare('DELETE FROM product_images WHERE id=?').bind(id).run(); return json({ ok: true }); }
      if (m === 'PUT') { // make main
        const row = await env.DB.prepare('SELECT product_id FROM product_images WHERE id=?').bind(id).first(); if (!row) return fail('not found', 404);
        const mn = (await env.DB.prepare('SELECT MIN(position) p FROM product_images WHERE product_id=?').bind(row.product_id).first()).p;
        await env.DB.prepare('UPDATE product_images SET position=? WHERE id=?').bind(mn - 1, id).run(); return json({ ok: true });
      }
    }
    const pm = path.match(/^\/api\/admin\/orders\/(\d+)\/proof$/);
    if (pm && m === 'GET') {
      const row = await env.DB.prepare('SELECT mime,data FROM order_proofs WHERE order_id=?').bind(+pm[1]).first();
      return row ? new Response(Uint8Array.from(atob(row.data), c => c.charCodeAt(0)), { headers: { 'Content-Type': row.mime, 'Cache-Control': 'private, no-store' } }) : fail('not found', 404);
    }
    if (path === '/api/admin/orders' && m === 'GET') {
      const os = (await env.DB.prepare('SELECT id,name,phone,governorate,address,notes,subtotal,shipping,total,payment,delivery,status,created_at,(SELECT 1 FROM order_proofs p WHERE p.order_id=orders.id) has_proof FROM orders ORDER BY id DESC LIMIT 200').all()).results;
      const its = (await env.DB.prepare('SELECT order_id,name,price,qty FROM order_items WHERE order_id IN (SELECT id FROM orders ORDER BY id DESC LIMIT 200)').all()).results;
      const by = {}; its.forEach(i => (by[i.order_id] ||= []).push(i)); return json(os.map(o => ({ ...o, items: by[o.id] || [] })));
    }
    if ((mm = path.match(/^\/api\/admin\/orders\/(\d+)$/)) && m === 'PUT') {
      const b = await req.json().catch(() => ({})); if (!['new', 'confirmed', 'shipped', 'delivered', 'cancelled'].includes(b.status)) return fail('bad status');
      const oid = +mm[1], cur = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(oid).first(); if (!cur) return fail('not found', 404);
      const its = (await env.DB.prepare('SELECT product_id,qty FROM order_items WHERE order_id=?').bind(oid).all()).results;
      if (cur.status !== 'cancelled' && b.status === 'cancelled') for (const i of its) await env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id=? AND stock IS NOT NULL').bind(i.qty, i.product_id).run();
      if (cur.status === 'cancelled' && b.status !== 'cancelled') {
        const done = [];
        for (const i of its) { const rr = await env.DB.prepare('UPDATE products SET stock = stock - ? WHERE id=? AND stock IS NOT NULL AND stock >= ?').bind(i.qty, i.product_id, i.qty).run(); const t = await env.DB.prepare('SELECT stock FROM products WHERE id=?').bind(i.product_id).first(); if (!rr.meta.changes && t && t.stock != null) { for (const d of done) await env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id=? AND stock IS NOT NULL').bind(d.qty, d.product_id).run(); return fail('المخزون مش كفاية لإرجاع الطلب ده'); } done.push(i); }
      }
      await env.DB.prepare('UPDATE orders SET status=? WHERE id=?').bind(b.status, oid).run(); return json({ ok: true });
    }
    if ((mm = path.match(/^\/api\/admin\/orders\/(\d+)$/)) && m === 'DELETE') {
      const oid = +mm[1], cur = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(oid).first(); if (!cur) return fail('not found', 404);
      if (cur.status !== 'cancelled') { const its = (await env.DB.prepare('SELECT product_id,qty FROM order_items WHERE order_id=?').bind(oid).all()).results; for (const i of its) await env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id=? AND stock IS NOT NULL').bind(i.qty, i.product_id).run(); }
      await env.DB.batch([env.DB.prepare('DELETE FROM order_proofs WHERE order_id=?').bind(oid), env.DB.prepare('DELETE FROM order_items WHERE order_id=?').bind(oid), env.DB.prepare('DELETE FROM orders WHERE id=?').bind(oid)]);
      return json({ ok: true });
    }
    if (path === '/api/admin/settings' && m === 'GET') { const s = await settings(env); return json(Object.fromEntries(PUBLIC_KEYS.map(k => [k, s[k] ?? '']))); }
    if (path === '/api/admin/settings' && m === 'PUT') {
      const b = await req.json().catch(() => ({})); const st = [];
      for (const k of PUBLIC_KEYS) if (k in b) {
        let v = clean(b[k], k === 'about' ? 1000 : k === 'pickup_note' ? 300 : 120);
        if (k === 'whatsapp') { v = v.replace(/[^\d]/g, ''); if (v.startsWith('01')) v = '2' + v; if (v && !/^20\d{10}$/.test(v)) return fail('رقم الواتساب لازم يكون مصري زي 01012345678'); }
        if (k === 'wallet_number') { v = v.replace(/[^\d]/g, ''); if (v.startsWith('201')) v = '0' + v.slice(1); if (v && !/^01[0125]\d{8}$/.test(v)) return fail('رقم المحفظة لازم يكون 11 رقم زي 01012345678'); }
        if (k === 'shipping' || k === 'free_ship_over') { const n = int(v, 0, 1e6); if (n == null) return fail('رقم غير صالح'); v = String(n); }
        st.push(env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, v));
      }
      if (st.length) await env.DB.batch(st); return json({ ok: true });
    }
    return fail('not found', 404);
  }
  return fail('not found', 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    let res;
    try {
      if (url.pathname.startsWith('/api/')) res = await api(req, env, url);
      else if ((url.pathname.match(/^\/img\/(\d+)$/)) && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT mime,data FROM product_images WHERE id=?').bind(+url.pathname.slice(5)).first();
        res = row ? new Response(Uint8Array.from(atob(row.data), c => c.charCodeAt(0)), { headers: { 'Content-Type': row.mime, 'Cache-Control': 'public, max-age=31536000, immutable' } }) : new Response('Not found', { status: 404 });
      } else if (url.pathname === '/admin') res = Response.redirect(url.origin + '/admin/', 301);
      else if (req.method === 'GET' || req.method === 'HEAD') res = await env.ASSETS.fetch(req);
      else res = new Response('Method not allowed', { status: 405 });
    } catch (e) {
      console.error(e); res = json({ error: 'server error' }, 500);
    }
    res = new Response(res.body, res);
    for (const [k, v] of Object.entries(SEC_HEADERS)) res.headers.set(k, v);
    if (url.pathname.startsWith('/admin')) res.headers.set('Cache-Control', 'no-store');
    return res;
  },
};
