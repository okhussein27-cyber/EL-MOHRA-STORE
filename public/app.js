(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EGP = n => Number(n).toLocaleString('ar-EG') + ' ج.م';
const GOVS = ['القاهرة','الجيزة','الإسكندرية','القليوبية','الشرقية','الدقهلية','الغربية','المنوفية','البحيرة','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','شمال سيناء','جنوب سيناء','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح'];
let CFG = { store_name: 'المهرة أوريجينال', whatsapp: '', shipping: '60', free_ship_over: '1500', tagline: '' }, P = [], cat = 'الكل';
let cart = []; try { cart = JSON.parse(localStorage.getItem('mh.cart') || '[]'); } catch {}
const save = () => { localStorage.setItem('mh.cart', JSON.stringify(cart)); bar(); };
const api = async (u, o) => { const r = await fetch(u, o); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'حصل خطأ'); return d; };
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 1800); };
const totals = (del = false) => { const sub = cart.reduce((a, l) => { const p = P.find(x => x.id === l.id); return a + (p ? p.price * l.qty : 0); }, 0); const free = +CFG.free_ship_over, ship = +CFG.shipping || 0; const s = del && sub && !(free && sub >= free) ? ship : 0; return { sub, ship: s, total: sub + s }; };
const sold = p => !p.in_stock || p.stock === 0;
const hint = p => p.stock != null && p.stock > 0 && p.stock <= 3 ? `<span class="lowst">متبقي ${p.stock.toLocaleString('ar-EG')}</span>` : '';
const bar = () => { cart = cart.filter(l => P.find(p => p.id === l.id && !sold(p) && p.price > 0)); cart.forEach(l => { const p = P.find(x => x.id === l.id); if (p.stock != null && l.qty > p.stock) l.qty = p.stock; });; const n = cart.reduce((a, l) => a + l.qty, 0); $('#cartbar').hidden = !n; $('#cn').textContent = n.toLocaleString('ar-EG'); $('#ct').textContent = n ? '· ' + EGP(totals().total) : ''; };
const glyph = `<svg width="56" height="56" viewBox="0 0 64 64" fill="none" stroke="#d4788f" stroke-width="2.4" stroke-linecap="round"><rect x="20" y="26" width="24" height="28" rx="7"/><rect x="27" y="17" width="10" height="9" rx="2"/><path d="M32 12v5M26 12h12"/></svg>`;
const img = (p, i = 0) => p.images && p.images[i] ? `<img src="/img/${p.images[i]}" alt="${esc(p.name || 'منتج جديد')}" loading="lazy">` : glyph;
const ask = p => `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent('أهلاً، عايزة أسأل عن سعر ' + p.name + (p.size ? ' (' + p.size + ')' : '') + ' من ' + CFG.store_name)}`;
const norm = t => String(t || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
let qs = '';
const shown = () => { const q = norm(qs).trim().split(/\s+/).filter(Boolean); return P.filter(p => (cat === 'الكل' || p.category === cat) && q.every(w => norm(p.name + ' ' + p.size + ' ' + p.description + ' ' + p.category).includes(w))); };
const gridHtml = () => { const list = shown(); return list.map((p, i) => { const off = p.price > 0 && p.old_price ? Math.round((1 - p.price / p.old_price) * 100) : 0; return `<article class="card" style="animation-delay:${Math.min(i, 8) * 60}ms"><div class="im" data-o="${p.id}">${img(p)}${off ? `<span class="off">خصم ${off.toLocaleString('ar-EG')}٪</span>` : ''}</div><div class="cb"><h3>${esc(p.name || 'منتج جديد')}</h3>${p.size ? `<span class="sz">${esc(p.size)}</span>` : ''}<div class="pr">${p.price > 0 ? EGP(p.price) : '<span class="ask">اسألي عن السعر</span>'}${p.price > 0 && p.old_price ? `<s>${EGP(p.old_price)}</s>` : ''}${hint(p)}</div>${p.price < 1 ? `<a class="add" target="_blank" rel="noopener" href="${ask(p)}">اسألي عن السعر</a>` : !sold(p) ? `<button class="add" data-a="${p.id}">أضيفي للسلة</button>` : `<div class="add out">نفدت الكمية</div>`}</div></article>`; }).join('') || '<p class="empty">مفيش منتجات دلوقتي</p>'; };
function bindGrid() { document.querySelectorAll('[data-o]').forEach(b => b.onclick = () => detail(+b.dataset.o)); document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { add(+b.dataset.a); }); }
function home() {
  const cats = ['الكل', ...new Set(P.map(p => p.category))];
  $('#view').innerHTML = `<section class="hero"><h1>${esc(CFG.tagline || 'عطور وعناية أصلية بين إيديكي')}</h1><p>اختاري اللي يعجبك واطلبي في دقيقة. الدفع عند الاستلام</p></section>
  <div class="sr"><input id="q" type="search" placeholder="دوري على عطر أو ماركة..." value="${esc(qs)}" autocomplete="off" enterkeyhint="search"></div>
  <div class="cats">${cats.map(c => `<button class="pill ${c === cat ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <div class="grid" id="gr">${gridHtml()}</div>
  <footer class="foot">${CFG.whatsapp ? `عندك سؤال؟ <a target="_blank" rel="noopener" href="https://wa.me/${esc(CFG.whatsapp)}">كلمينا على واتساب</a>` : ''}<br>المهرة أوريجينال</footer>`;
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; home(); });
  bindGrid();
  $('#q').oninput = e => { qs = e.target.value; $('#gr').innerHTML = gridHtml(); bindGrid(); };
}
function add(id, q = 1) { const pp = P.find(x => x.id === id), l = cart.find(x => x.id === id); if (pp && pp.stock != null && (l ? l.qty : 0) + q > pp.stock) { toast('المتاح ' + pp.stock.toLocaleString('ar-EG') + ' بس'); return; } if (l) l.qty = Math.min(20, l.qty + q); else cart.push({ id, qty: q }); save(); toast('تمت الإضافة للسلة ✓'); }
const open = h => { $('#sheet').innerHTML = `<button class="xb" data-x aria-label="إغلاق">×</button>` + h; $('#sw').hidden = false; $('#sheet').scrollTop = 0; document.body.style.overflow = 'hidden'; };
const close = () => { $('#sw').hidden = true; document.body.style.overflow = ''; };
function detail(id) {
  const p = P.find(x => x.id === id); if (!p) return;
  open(`<div class="pic">${img(p)}</div><h2>${esc(p.name || 'منتج جديد')}</h2><div class="pr" style="font-size:22px">${p.price > 0 ? EGP(p.price) : '<span class="ask">اسألي عن السعر</span>'}${p.price > 0 && p.old_price ? `<s>${EGP(p.old_price)}</s>` : ''}${hint(p)}</div>${p.size ? `<p class="sz" style="color:var(--mut)">${esc(p.size)}</p>` : ''}<p style="margin-top:8px">${esc(p.description || '')}</p>${p.price < 1 ? `<a class="btn" target="_blank" rel="noopener" href="${ask(p)}">اسألي عن السعر على واتساب</a>` : !sold(p) ? `<button class="btn" id="da">أضيفي للسلة</button>` : ''}`);
  const b = $('#da'); if (b) b.onclick = () => { add(p.id); close(); };
}
function cartView() {
  if (!cart.length) { close(); return; }
  const t = totals();
  open(`<h2>سلة الطلب</h2>${cart.map(l => { const p = P.find(x => x.id === l.id); return `<div class="line"><div class="t">${esc(p.name || 'منتج جديد')}<small>${EGP(p.price)}</small></div><div class="q"><button data-m="${p.id}">−</button><span>${l.qty.toLocaleString('ar-EG')}</span><button data-p="${p.id}">+</button></div></div>`; }).join('')}
  <div class="sum" style="margin-top:8px"><span>المنتجات</span><span>${EGP(t.sub)}</span></div><div class="sum big"><span>الإجمالي</span><span>${EGP(t.total)}</span></div>
  <button class="btn" id="go">كمّلي الطلب</button>`);
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const l = cart.find(x => x.id === +b.dataset.m); l.qty--; if (l.qty < 1) cart = cart.filter(x => x !== l); save(); cartView(); });
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const l = cart.find(x => x.id === +b.dataset.p); { const pp = P.find(x => x.id === l.id); if (pp.stock != null && l.qty >= pp.stock) { toast('المتاح ' + pp.stock.toLocaleString('ar-EG') + ' بس'); return; } } l.qty = Math.min(20, l.qty + 1); save(); cartView(); });
  $('#go').onclick = form;
}
async function shrinkImg(file) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [.8, .65, .5]) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (b && b.size < 700 * 1024) return b; }
  throw new Error('الصورة كبيرة قوي');
}
async function sendProof(o, file) {
  const blob = await shrinkImg(file);
  const r = await fetch('/api/orders/proof?order_id=' + o.id + '&token=' + encodeURIComponent(o.proof_token), { method: 'POST', headers: { 'X-Debo': '1', 'Content-Type': 'image/jpeg' }, body: blob });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'مارفعتش الصورة');
}
const payBox = () => `<div class="tr">${CFG.wallet_number ? `<div class="cp"><span>محفظة: <b dir="ltr">${esc(CFG.wallet_number)}</b></span><button type="button" data-cp="${esc(CFG.wallet_number)}">نسخ</button></div>` : ''}${CFG.instapay ? `<div class="cp"><span>إنستا باي: <b dir="ltr">${esc(CFG.instapay)}</b></span><button type="button" data-cp="${esc(CFG.instapay)}">نسخ</button></div>` : ''}<p>حوّلي إجمالي الطلب وابعتي صورة التحويل على واتساب بعد تأكيد الطلب.</p></div>`;
const sumHtml = del => { const t = totals(del); return `<div class="sum"><span>المنتجات</span><span>${EGP(t.sub)}</span></div>${del ? `<div class="sum"><span>الشحن</span><span>${t.ship ? EGP(t.ship) : 'مجاني'}</span></div>` : ''}<div class="sum big"><span>الإجمالي</span><span>${EGP(t.total)}</span></div>`; };
function form() {
  const t = totals();
  open(`<h2>بيانات الطلب</h2><form class="f" id="f" novalidate><label>الاسم<input name="name" required autocomplete="name" maxlength="80"></label><label>رقم الموبايل<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx" dir="ltr" style="text-align:right"></label><div class="pm"><b>طريقة الاستلام</b><label class="po"><input type="radio" name="delivery" value="delivery" checked><span>توصيل</span></label><label class="po"><input type="radio" name="delivery" value="pickup"><span>استلام من المحل</span></label><div class="tr" id="pk" hidden>${esc(CFG.pickup_note || '')}</div></div><div id="dl"><label>المحافظة<select name="governorate" required>${GOVS.map(g => `<option>${g}</option>`).join('')}</select></label><label>العنوان بالتفصيل<textarea name="address" rows="2" required maxlength="300"></textarea></label></div>${CFG.wallet_number || CFG.instapay ? `<div class="pm"><b>طريقة الدفع</b><label class="po"><input type="radio" name="payment" value="cod" checked><span>الدفع عند الاستلام</span></label><label class="po"><input type="radio" name="payment" value="transfer"><span>تحويل (محفظة / إنستا باي)</span></label><div id="tb" hidden>${payBox()}<div class="pf"><b>ارفعي صورة التحويل</b> <small>(اختياري)</small><label class="btn line addph" for="pi">📷 ارفعي صورة التحويل</label><input type="file" id="pi" accept="image/*" style="display:none"><div id="pp"></div></div></div></div>` : '<p class="note">الدفع عند الاستلام</p>'}<input class="hp" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><div id="e"></div><div id="sm">${sumHtml(true)}</div><button class="btn" id="sb" type="submit">تأكيد الطلب</button></form>`);
  document.querySelectorAll('[name=delivery]').forEach(r => r.onchange = () => { const del = $('[name=delivery]:checked').value === 'delivery'; $('#dl').hidden = !del; $('#dl').querySelectorAll('select,textarea').forEach(x => x.disabled = !del); $('#pk').hidden = del || !CFG.pickup_note; $('#sm').innerHTML = sumHtml(del); });
  document.querySelectorAll('[name=payment]').forEach(r => r.onchange = () => { const t = $('#tb'); if (t) t.hidden = $('[name=payment]:checked').value !== 'transfer'; });
  document.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(b.dataset.cp).then(() => toast('تم النسخ ✓')).catch(() => toast(b.dataset.cp)); });
  const pi = $('#pi'); if (pi) pi.onchange = () => { const f = pi.files[0]; $('#pp').innerHTML = f ? `<div class="pv"><img src="${URL.createObjectURL(f)}" alt=""><span>جاهزة للإرسال مع الطلب</span></div>` : ''; };
  $('#f').onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const b = $('#sb'); b.disabled = true; $('#e').innerHTML = '';
    try { const r = await api('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...d, items: cart.map(l => ({ id: l.id, qty: l.qty })) }) }); cart = []; save(); const pf = $('#pi') && $('#pi').files[0]; let proof = false; if (r.proof_token && pf) { try { await sendProof(r, pf); proof = true; } catch {} } done({ ...r, ...d, proof }); }
    catch (er) { $('#e').innerHTML = `<div class="err">${esc(er.message)}</div>`; b.disabled = false; }
  };
}
function wa(o) {
  const lines = (o.items || []).map(i => `• ${i.name} × ${i.qty} = ${i.price * i.qty} ج.م`).join('\n');
  const pick = o.delivery === 'pickup';
  const msg = `طلب جديد #${o.id} من ${CFG.store_name}\n${lines}\n${pick ? 'الاستلام: من المحل' : 'الشحن: ' + (o.shipping ? o.shipping + ' ج.م' : 'مجاني')}\nالإجمالي: ${o.total} ج.م\nالدفع: ${o.payment === 'transfer' ? (o.proof ? 'تحويل (رفعت صورة التحويل في الموقع وهبعتها هنا كمان)' : 'تحويل (هبعت صورة التحويل)') : 'عند الاستلام'}\n\nالاسم: ${o.name}\nالموبايل: ${String(o.phone).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776)}${pick ? '' : `\nالمحافظة: ${o.governorate}\nالعنوان: ${o.address}`}`;
  return `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(msg)}`;
}
function done(o) {
  open(`<div class="ok"><div class="ck">✓</div><h2>استلمنا طلبك</h2><p>رقم الطلب <b>#${o.id}</b> · الإجمالي ${EGP(o.total)}</p>${o.delivery === 'pickup' ? `<p style="margin-top:6px"><b>استلام من المحل</b>${CFG.pickup_note ? '<br>' + esc(CFG.pickup_note) : ''}</p>` : ''}<p style="color:var(--mut);margin-top:6px">اضغطي الزر تحت لإرسال الطلب على واتساب وهنأكده معاكي.</p>${o.payment === 'transfer' ? `<div class="tr" style="text-align:right"><b>الدفع بالتحويل</b>${payBox()}<div id="pfd">${o.proof ? '<p><b>✓ صورة التحويل اتحفظت مع الطلب.</b></p>' : (o.proof_token ? '<label class="btn line addph" for="pi2">📷 ارفعي صورة التحويل</label><input type="file" id="pi2" accept="image/*" style="display:none"><div id="pm2"></div>' : '')}</div><p style="margin-top:8px"><b>مهم:</b> لينك واتساب مبيرفعش الصور لوحده. بعد ما تضغطي زر واتساب تحت، ابعتي نفس صورة التحويل في الشات.</p></div>` : ''}${CFG.whatsapp ? `<a class="btn wa" target="_blank" rel="noopener" href="${wa(o)}">إرسال الطلب على واتساب</a>` : '<p class="err">رقم واتساب المتجر لسه متضافش.</p>'}<button class="btn" style="background:var(--blush);color:var(--deep);box-shadow:none" data-x>رجوع للمتجر</button></div>`);
  const p2 = $('#pi2'); if (p2) p2.onchange = async () => { const f = p2.files[0]; if (!f) return; $('#pm2').textContent = 'جاري الرفع...'; try { await sendProof(o, f); o.proof = true; $('#pfd').innerHTML = '<p><b>✓ صورة التحويل اتحفظت مع الطلب.</b></p>'; const w = $('a.wa'); if (w) w.href = wa(o); } catch (er) { $('#pm2').textContent = er.message || 'مارفعتش الصورة، جرّبي تاني'; } };
}
document.addEventListener('click', e => { if (e.target.closest('[data-x]')) close(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
$('#open').onclick = cartView;
(async () => {
  try { const [c, p] = await Promise.all([api('/api/config'), api('/api/products')]); CFG = { ...CFG, ...c }; P = p; } catch { $('#view').innerHTML = '<p class="empty">تعذر تحميل المنتجات، جرّبي تاني</p>'; return; }
  home(); bar();
})();
})();
