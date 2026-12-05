(() => {
const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EGP = n => Number(n).toLocaleString('ar-EG') + ' ج.م';
let tm; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tm); tm = setTimeout(() => t.classList.remove('show'), 2200); };
const call = async (u, method = 'GET', body, raw) => {
  const h = method === 'GET' ? {} : { 'X-Debo': '1' }; if (body && !raw) h['Content-Type'] = 'application/json';
  const r = await fetch(u, { method, headers: h, body: raw ? body : body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const d = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(d.error || 'خطأ'); e.status = r.status; throw e; } return d;
};
const STATUS = { new: 'جديد', confirmed: 'مؤكد', shipped: 'اتشحن', delivered: 'اتسلّم', cancelled: 'ملغي' };
let tab = 'products', products = [];

function login(msg) {
  app.innerHTML = `<form class="card login" id="f"><h1>المهرة أوريجينال</h1><p style="color:var(--mut);margin-bottom:12px">لوحة التحكم</p>${msg ? `<div class="err">${esc(msg)}</div>` : ''}<label>كلمة السر<input type="password" id="pw" autocomplete="current-password" required></label><button class="btn" style="width:100%">دخول</button></form>`;
  $('#f').onsubmit = async e => { e.preventDefault(); try { await call('/api/admin/login', 'POST', { password: $('#pw').value }); start(); } catch (er) { login(er.message); } };
}
async function start() {
  try { await call('/api/admin/me'); } catch { return login(); }
  shell(); show();
}
function shell() {
  app.innerHTML = `<div class="top"><b>المهرة أوريجينال</b><span class="row"><a href="/" target="_blank" style="color:inherit;font-size:14px">المتجر ↗</a><button class="btn sm line" id="out" style="color:var(--paper);border-color:var(--paper)">خروج</button></span></div><div class="wrap"><div class="tabs">${[['products', 'المنتجات'], ['orders', 'الطلبات'], ['settings', 'الإعدادات'], ['password', 'كلمة السر']].map(([k, v]) => `<button class="tab" data-t="${k}">${v}</button>`).join('')}</div><div id="body"></div></div>`;
  $('#out').onclick = async () => { await call('/api/admin/logout', 'POST'); login(); };
  app.querySelectorAll('.tab').forEach(b => b.onclick = () => { tab = b.dataset.t; show(); });
}
async function show() {
  app.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  try { await ({ products: pView, orders: oView, settings: sView, password: wView }[tab])(); } catch (e) { if (e.status === 401) login('الجلسة انتهت'); else toast(e.message); }
}
async function pView() {
  products = await call('/api/admin/products');
  $('#body').innerHTML = `<div class="row" style="margin-bottom:14px"><button class="btn" id="new">+ منتج جديد</button><span style="color:var(--mut)">${products.length} منتج</span></div>${products.map(p => `<div class="card pr"><div class="th">${p.images[0] ? `<img src="/img/${p.images[0]}" alt="">` : ''}</div><div class="grow"><b>${esc(p.name || 'منتج جديد')}</b><div>${p.price > 0 ? EGP(p.price) : '<span class="tag r">بدون سعر</span>'} <span class="tag">${esc(p.category)}</span> ${p.in_stock && p.stock !== 0 ? '<span class="tag g">متوفر</span>' : '<span class="tag r">نفد</span>'}${p.stock != null ? ` <span class="tag">كمية: ${p.stock}</span>` : ''} ${p.active ? '' : '<span class="tag">مخفي</span>'}</div></div><button class="btn sm line" data-e="${p.id}">تعديل</button></div>`).join('') || '<div class="card">مفيش منتجات. اضغط منتج جديد.</div>'}`;
  $('#new').onclick = () => edit(null); app.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(products.find(p => p.id === +b.dataset.e)));
}
// resize in browser so uploads stay small (< ~300KB)
async function shrink(file) {
  const bmp = await createImageBitmap(file); const max = 1400, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [.85, .75, .65, .5]) { const b = await new Promise(r => c.toBlob(r, 'image/webp', q)); if (b && b.type === 'image/webp' && b.size < 700 * 1024) return b; const j = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (j.size < 700 * 1024) return j; }
  throw new Error('الصورة كبيرة قوي');
}
function edit(p) {
  const isNew = !p; p = p || { name: '', category: 'عطور', price: '', old_price: '', size: '', description: '', in_stock: 1, active: 1, images: [] };
  const cats = [...new Set(products.map(x => x.category))];
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="box" id="pf"><h2 style="margin-bottom:14px">${isNew ? 'منتج جديد' : 'تعديل المنتج'}</h2><div id="pe"></div><label>الاسم<input name="name" maxlength="120" value="${esc(p.name)}"></label><div class="two"><label>القسم<input name="category" list="cl" maxlength="40" value="${esc(p.category)}"><datalist id="cl">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label><label>الحجم (مثلاً 100 مل)<input name="size" maxlength="40" value="${esc(p.size)}"></label></div><div class="two"><label>السعر (ج.م) - 0 = اسألي عن السعر<input name="price" type="number" min="0" placeholder="سيبيه فاضي لو مفيش سعر" value="${esc(p.price)}"></label><label>السعر قبل الخصم (اختياري)<input name="old_price" type="number" min="0" value="${esc(p.old_price ?? '')}"></label></div><label>الوصف<textarea name="description" maxlength="3000">${esc(p.description)}</textarea></label><label>الكمية المتاحة (اختياري، فاضي = بدون عدّ)<input name="stock" type="number" min="0" inputmode="numeric" value="${p.stock == null ? '' : esc(p.stock)}"></label><div class="two"><label>الحالة<select name="in_stock"><option value="1" ${p.in_stock ? 'selected' : ''}>متوفر</option><option value="0" ${p.in_stock ? '' : 'selected'}>نفد</option></select></label><label>الظهور في المتجر<select name="active"><option value="1" ${p.active ? 'selected' : ''}>ظاهر</option><option value="0" ${p.active ? '' : 'selected'}>مخفي</option></select></label></div>
  <div><b>الصور</b> <span style="color:var(--mut);font-size:13px">(أول صورة هي الرئيسية، حتى 6 صور)</span><div class="imgs" id="imgs"></div><div id="upz"></div></div>
  <div class="row" style="margin-top:14px"><button class="btn">حفظ</button><button type="button" class="btn line" id="cx">إغلاق</button>${isNew ? '' : '<button type="button" class="btn red" id="del" style="margin-right:auto">حذف المنتج</button>'}</div></form>`;
  document.body.appendChild(m); let pid = p.id, imgs = [...p.images], staged = [];
  const close = () => { m.remove(); pView(); };
  const drawImgs = () => { $('#imgs', m).innerHTML = imgs.map((id, i) => `<div class="im ${i ? '' : 'main'}"><img src="/img/${id}" alt="">${i ? `<button type="button" data-m="${id}">اجعلها رئيسية</button>` : '<small>رئيسية</small>'}<button type="button" data-d="${id}" style="color:var(--clay)">حذف</button></div>`).join('');
    $('#upz', m).innerHTML = (imgs.length + staged.length < 6 ? '<label class="btn line addph" for="fi">📷 إضافة صورة</label><input type="file" id="fi" accept="image/*" multiple style="display:none">' : '') + (staged.length ? '<div class="imgs">' + staged.map((s, i) => `<div class="im ${imgs.length + i ? '' : 'main'}"><img src="${s.url}" alt=""><small>جاهزة للحفظ</small><button type="button" data-sx="${i}" style="color:var(--clay)">شيل</button></div>`).join('') + '</div>' : '') + (!pid && !staged.length ? '<small style="color:var(--mut);display:block;margin-top:6px">اختاري صورة من الجاليري أو صوّري، وهتتحفظ مع المنتج.</small>' : '');
    m.querySelectorAll('[data-sx]').forEach(b => b.onclick = () => { URL.revokeObjectURL(staged[+b.dataset.sx].url); staged.splice(+b.dataset.sx, 1); drawImgs(); });
    const fi = $('#fi', m); if (fi) fi.onchange = async () => { if (!pid) { for (const f of fi.files) { if (imgs.length + staged.length >= 6) break; staged.push({ file: f, url: URL.createObjectURL(f) }); } drawImgs(); return; } for (const f of fi.files) { if (imgs.length >= 6) break; try { toast('جاري الرفع...'); const b = await shrink(f); const r = await call('/api/admin/images?product_id=' + pid, 'POST', b, true); imgs.push(r.id); drawImgs(); } catch (er) { toast(er.message || 'فشل رفع الصورة'); } } };
    m.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { await call('/api/admin/images/' + b.dataset.d, 'DELETE'); imgs = imgs.filter(x => x !== +b.dataset.d); drawImgs(); });
    m.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { await call('/api/admin/images/' + b.dataset.m, 'PUT'); imgs = [+b.dataset.m, ...imgs.filter(x => x !== +b.dataset.m)]; drawImgs(); }); };
  drawImgs();
  $('#cx', m).onclick = close;
  const del = $('#del', m); if (del) del.onclick = async () => { if (!del.dataset.s) { del.dataset.s = 1; del.textContent = 'اضغط تاني للتأكيد'; return; } await call('/api/admin/products/' + pid, 'DELETE'); toast('اتحذف'); close(); };
  $('#pf', m).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const body = { ...d, in_stock: d.in_stock === '1', active: d.active === '1' };
    if (!pid && !staged.length && !imgs.length && !['name', 'size', 'description', 'price', 'old_price'].some(k => String(d[k] || '').trim())) { $('#pe', m).innerHTML = '<div class="err">اكتبي أي حاجة عن المنتج أو ضيفي صورة، وبعدين احفظي.</div>'; return; }
    $('#pe', m).innerHTML = '';
    try { if (pid) { await call('/api/admin/products/' + pid, 'PUT', body); toast('اتحفظ'); } else { const r = await call('/api/admin/products', 'POST', body); pid = r.id; $('h2', m).textContent = 'تعديل المنتج'; const sg = staged; staged = []; let bad = 0; for (const s of sg) { try { toast('جاري رفع الصورة...'); const bl = await shrink(s.file); const ir = await call('/api/admin/images?product_id=' + pid, 'POST', bl, true); imgs.push(ir.id); } catch { bad++; } URL.revokeObjectURL(s.url); } drawImgs(); toast(bad ? 'اتحفظ المنتج لكن في صورة مارفعتش، جرّبي تاني' : 'اتحفظ المنتج' + (sg.length ? ' مع الصور' : '')); } }
    catch (er) { $('#pe', m).innerHTML = `<div class="err">${esc(er.message)}</div>`; } };
}
async function oView() {
  const os = await call('/api/admin/orders'); const rev = os.filter(o => o.status !== 'cancelled').reduce((a, o) => a + o.total, 0);
  $('#body').innerHTML = `<div class="sum"><div><b>${os.length}</b>طلب</div><div><b>${os.filter(o => o.status === 'new').length}</b>جديد</div><div><b>${EGP(rev)}</b>إجمالي</div></div>${os.map(o => `<div class="card ord"><div class="row"><b>#${o.id}</b><span class="tag">${new Date(o.created_at.replace(' ', 'T') + 'Z').toLocaleString('ar-EG')}</span><select data-o="${o.id}" style="width:auto;margin-right:auto">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === o.status ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn sm line" data-od="${o.id}" type="button">حذف</button></div><div style="margin:6px 0"><b>${esc(o.name)}</b> · <a href="tel:${esc(o.phone)}" dir="ltr">${esc(o.phone)}</a><br>${o.delivery === 'pickup' ? '<span class="tag g">استلام من المحل</span>' : esc(o.governorate) + '، ' + esc(o.address)}${o.notes ? `<br><i>ملاحظة: ${esc(o.notes)}</i>` : ''}<br><span class="tag ${o.payment === 'transfer' ? 'g' : ''}">${o.payment === 'transfer' ? 'تحويل' : 'عند الاستلام'}</span>${o.payment === 'transfer' ? (o.has_proof ? `<div style="margin-top:6px"><b>صورة التحويل:</b><br><a href="/api/admin/orders/${o.id}/proof" target="_blank"><img src="/api/admin/orders/${o.id}/proof" alt="" style="max-width:160px;max-height:200px;border-radius:10px;margin-top:4px"></a></div>` : '<div class="it" style="margin-top:4px">لسه مفيش صورة تحويل على الموقع (ممكن تتبعت على واتساب)</div>') : ''}</div>${o.items.map(i => `<div class="it">${esc(i.name)} × ${i.qty} = ${EGP(i.price * i.qty)}</div>`).join('')}<div style="margin-top:4px"><b>الإجمالي ${EGP(o.total)}</b> <span class="it">(شحن ${o.shipping ? EGP(o.shipping) : 'مجاني'})</span></div></div>`).join('') || '<div class="card">مفيش طلبات لسه.</div>'}`;
  app.querySelectorAll('[data-od]').forEach(b => b.onclick = async () => { if (!b.dataset.s) { b.dataset.s = 1; b.textContent = 'تأكيد الحذف'; return; } try { await call('/api/admin/orders/' + b.dataset.od, 'DELETE'); toast('اتحذف الطلب ورجعت الكميات'); oView(); } catch (e) { toast(e.message); } });
  app.querySelectorAll('[data-o]').forEach(s => s.onchange = async () => { await call('/api/admin/orders/' + s.dataset.o, 'PUT', { status: s.value }); toast('اتحدّثت الحالة'); });
}
async function wView() {
  $('#body').innerHTML = `<form class="card" id="wf"><h2 style="margin-bottom:10px">تغيير كلمة السر</h2><div id="we"></div><label>كلمة السر الحالية<input name="current" type="password" required autocomplete="current-password"></label><label>كلمة السر الجديدة (8 حروف أو أكتر)<input name="next" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label><label>تأكيد كلمة السر الجديدة<input name="again" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label><button class="btn" type="submit">تغيير كلمة السر</button><p style="color:var(--mut);margin-top:8px;font-size:14px">بعد التغيير هتفضلي داخلة، وأي جهاز تاني متسجل بالكلمة القديمة هيطلب تسجيل دخول من جديد.</p></form>`;
  $('#wf').onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    if (d.next !== d.again) { $('#we').innerHTML = '<div class="err">التأكيد مش مطابق للكلمة الجديدة</div>'; return; }
    try { await call('/api/admin/password', 'POST', { current: d.current, next: d.next }); e.target.reset(); $('#we').innerHTML = ''; toast('اتغيّرت كلمة السر'); }
    catch (er) { $('#we').innerHTML = `<div class="err">${esc(er.message)}</div>`; }
  };
}
async function sView() {
  const s = await call('/api/admin/settings');
  $('#body').innerHTML = `<form class="card" id="sf"><div id="se"></div><label>اسم المتجر<input name="store_name" maxlength="60" value="${esc(s.store_name)}"></label><label>الشعار (سطر تحت الاسم)<input name="tagline" maxlength="120" value="${esc(s.tagline)}"></label><label>رقم واتساب لاستقبال الطلبات (مثال 01012345678)<input name="whatsapp" inputmode="tel" dir="ltr" style="text-align:right" value="${esc(s.whatsapp.replace(/^20/, '0'))}"></label><div class="two"><label>سعر الشحن (ج.م)<input name="shipping" type="number" min="0" value="${esc(s.shipping)}"></label><label>شحن مجاني فوق (ج.م، 0 لإلغاءه)<input name="free_ship_over" type="number" min="0" value="${esc(s.free_ship_over)}"></label></div><div class="two"><label>رقم محفظة التحويل (11 رقم)<input name="wallet_number" inputmode="tel" dir="ltr" style="text-align:right" value="${esc(s.wallet_number)}"></label><label>يوزر إنستا باي (اختياري)<input name="instapay" dir="ltr" style="text-align:right" maxlength="60" value="${esc(s.instapay)}"></label></div><label>ملاحظة الاستلام من المحل (عنوان / مواعيد، اختياري)<textarea name="pickup_note" maxlength="300">${esc(s.pickup_note)}</textarea></label><label>نبذة عن المتجر<textarea name="about" maxlength="1000">${esc(s.about)}</textarea></label><button class="btn">حفظ</button></form>`;
  $('#sf').onsubmit = async e => { e.preventDefault(); try { await call('/api/admin/settings', 'PUT', Object.fromEntries(new FormData(e.target))); toast('اتحفظت الإعدادات'); $('#se').innerHTML = ''; } catch (er) { $('#se').innerHTML = `<div class="err">${esc(er.message)}</div>`; } };
}
start();
})();
