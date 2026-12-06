'use strict';
const BELGE_AD = { ...EK_AD, genel: 'Genel evrak', sozlesme: 'Sözleşme', servis: 'Servis formu', diger: 'Diğer' };
const GENEL_TUR = { genel: 'Genel evrak', sozlesme: 'Sözleşme', servis: 'Servis formu', fatura: 'Fatura', diger: 'Diğer' };
const DONEM = { yillik: 'Yıllık', aylik: 'Aylık', toplam: 'Tüm süre için toplam' };
const sozDurum = s => { const k = kalanGun(s.bitis); return k < 0 ? { m: 'Süresi doldu', c: 'acil', k } : k <= 30 ? { m: k + ' gün kaldı', c: 'acil', k } : k <= 90 ? { m: k + ' gün kaldı', c: 'sari', k } : { m: 'Devam ediyor', c: 'yesil', k }; };
const sozEtiket = s => { const d = sozDurum(s); return `<span class="etiket ${d.c}">${d.m}</span>`; };

function sozFormu(s, firmalar) {
  const v = a => s ? s[a] : '';
  return `<form id="szf" class="kart"><div class="izgara"><label>Firma<select name="firma" required>${firmalar.map(f => `<option value="${f.id}" ${s && s.firma === f.id ? 'selected' : ''}>${e(f.unvan)}</option>`).join('')}</select></label>${alan('konu', 'Sözleşme konusu', v('konu'), 'required maxlength="200"')}<label>Hizmeti alan birim<select name="birim" required>${birimSecenek(v('birim'))}</select></label>${alan('baslangic', 'Başlangıç tarihi', v('baslangic'), 'type="date" required')}${alan('bitis', 'Bitiş tarihi', v('bitis'), 'type="date" required')}${alan('bedel', 'Bedel (KDV hariç)', s ? tlBicim(s.bedel / 100) : '', 'class="tl" inputmode="decimal" placeholder="0,00 ₺"')}<label>Bedelin dönemi<select name="bedel_donem">${secenek(DONEM, v('bedel_donem') || 'yillik')}</select></label>${alan('sozlesme_no', 'Sözleşme no', v('sozlesme_no'))}${alan('ekap_no', 'EKAP kayıt no', v('ekap_no'))}</div><label>Kapsadığı cihazlar (model, seri no)<textarea name="kapsam">${e(v('kapsam'))}</textarea></label>${alan('notu', 'Not', v('notu'))}${s ? '' : `<label>Sözleşme dosyası (PDF, Word, resim; en çok 5 MB, isteğe bağlı)<input type="file" name="dosya" accept="${'.pdf,.doc,.docx,.odt,.jpg,.jpeg,.png,.txt'}"></label>`}<button>${s ? 'Kaydet' : 'Sözleşmeyi ekle'}</button></form>`;
}

SAYFA.sozlesmeler = async () => {
  const [l, firmalar] = await Promise.all([api('sozlesmeler'), api('firmalar')]);
  const aktif = l.filter(s => kalanGun(s.bitis) >= 0), kutu = (n, ad) => `<div class="kart sayac"><b>${n}</b>${ad}</div>`;
  const sec = { '': 'Tümü', devam: 'Devam eden', yakin: '90 gün içinde bitecek', doldu: 'Süresi dolan' };
  const gider = Object.entries(aktif.reduce((o, s) => (o[s.unvan] = (o[s.unvan] || 0) + s.yillik, o), {})).sort((a, b) => b[1] - a[1]);
  $('#ana').innerHTML = `<h1>Bakım onarım sözleşmeleri</h1><div class="izgara">${kutu(aktif.length, 'Devam eden')}${kutu(aktif.filter(s => kalanGun(s.bitis) <= 90).length, '90 günde bitecek')}${kutu(l.length - aktif.length, 'Süresi dolan')}${kutu(para(aktif.reduce((a, s) => a + s.yillik, 0)), 'Yıllık gider (devam edenler, KDV hariç)')}</div>
  <details class="kart" ${l.length ? '' : 'open'}><summary>+ Yeni sözleşme</summary>${firmalar.length ? sozFormu(null, firmalar) : '<div class="uyari">Önce Firmalar sayfasından firmayı ekleyin.</div>'}</details>
  <div class="kart"><div class="izgara"><label>Ara (konu, firma, birim, no)<input id="sa"></label><label>Durum<select id="sd">${secenek(sec)}</select></label></div><div id="st"></div><button class="ikincil" id="sx">Excel (CSV) indir</button></div>
  <div class="kart"><h2>Firmaya göre yıllık bakım gideri (devam edenler, KDV hariç)</h2>${tablo(['Firma', 'Yıllık gider'], gider.map(([f, t]) => `<tr><td>${e(f)}</td><td class="s">${para(t)}</td></tr>`))}</div>`;
  let gorunen = l;
  const ciz = () => {
    const a = $('#sa').value.toLocaleLowerCase('tr'), d = $('#sd').value;
    gorunen = l.filter(s => { const k = kalanGun(s.bitis); return (!d || (d === 'devam' ? k >= 0 : d === 'yakin' ? k >= 0 && k <= 90 : k < 0)) && `${s.konu} ${s.unvan} ${s.birim} ${s.sozlesme_no}`.toLocaleLowerCase('tr').includes(a); })
      .sort((x, y) => (kalanGun(x.bitis) < 0) - (kalanGun(y.bitis) < 0) || (kalanGun(x.bitis) < 0 ? y.bitis.localeCompare(x.bitis) : x.bitis.localeCompare(y.bitis)));
    $('#st').innerHTML = tablo(['Sözleşme', 'Birim', 'Bitiş', 'Durum', 'Yıllık gider'], gorunen.map(s => `<tr><td><a href="#sozlesme/${s.id}">${e(s.konu)}</a><br><small>${e(s.unvan)}${s.sozlesme_no ? ' · ' + e(s.sozlesme_no) : ''}</small></td><td>${e(s.birim)}</td><td>${gun(s.bitis)}</td><td>${sozEtiket(s)}</td><td class="s">${para(s.yillik)}</td></tr>`));
  };
  $('#sa').oninput = $('#sd').onchange = ciz; ciz();
  tikla('#sx', () => csv('sozlesmeler', [['Konu', 'Firma', 'Birim', 'Başlangıç', 'Bitiş', 'Durum', 'Bedel (KDV hariç)', 'Bedel dönemi', 'Yıllık gider (KDV hariç)', 'Sözleşme no', 'EKAP no', 'Kapsam'], ...gorunen.map(s => [s.konu, s.unvan, s.birim, gun(s.baslangic), gun(s.bitis), sozDurum(s).m, s.bedel / 100, DONEM[s.bedel_donem], s.yillik / 100, s.sozlesme_no, s.ekap_no, s.kapsam])]));
  if ($('#szf')) $('#szf').onsubmit = dene(async () => {
    const f = $('#szf').elements.dosya?.files[0]; if (f && f.size > 5 * 1024 * 1024) throw new Error('Dosya 5 MB altında olmalı');
    const { dosya, ...v } = form($('#szf')), r = await api('sozlesmeler', v);
    if (f) { try { await api('genel', { ad: f.name, tur: 'sozlesme', aciklama: 'Sözleşme', sozlesme: r.id, veri: await dosyaOku(f) }); } catch (x) { bildir('Sözleşme eklendi ancak dosya yüklenemedi: ' + x.message); git('sozlesme/' + r.id); return; } }
    bildir('Sözleşme eklendi'); git('sozlesme/' + r.id);
  });
};

SAYFA.sozlesme = async id => {
  const [d, firmalar] = await Promise.all([api('sozlesmeler/' + id), api('firmalar')]);
  const s = d.sozlesme, bekle = a => -kalanGun(a.bildirim);
  $('#ana').innerHTML = `<h1>${e(s.konu)}</h1><div class="kart">${sozEtiket(s)} · ${e(s.unvan)} · ${e(s.birim)}<p>${gun(s.baslangic)} – ${gun(s.bitis)}${s.sozlesme_no ? ' · Sözleşme no: ' + e(s.sozlesme_no) : ''}${s.ekap_no ? ' · EKAP: ' + e(s.ekap_no) : ''}<br>Bedel: ${para(s.bedel)} (${DONEM[s.bedel_donem].toLocaleLowerCase('tr')}) · Yıllık gider: <b>${para(s.yillik)}</b></p>${s.kapsam ? `<p><b>Kapsam:</b><br>${e(s.kapsam).replace(/\n/g, '<br>')}</p>` : ''}${s.notu ? `<p>Not: ${e(s.notu)}</p>` : ''}
  ${s.yenileme_talep ? `<p><a href="#talep/${s.yenileme_talep}">Yenileme talebine git →</a></p>` : '<button id="yen">Yenileme talebi aç</button>'}<button class="tehlike" id="ssil">Sözleşmeyi sil</button></div>
  <details class="kart"><summary>Sözleşmeyi düzenle</summary>${sozFormu(s, firmalar)}</details>
  <div class="kart"><h2>Arıza ve bakım kayıtları</h2>${tablo(['Bildirim', 'Arıza', 'Müdahale', ''], d.arizalar.map(a => `<tr><td>${gun(a.bildirim)}</td><td>${e(a.aciklama)}</td><td>${a.mudahale ? `${gun(a.mudahale)}<br><small>${e(a.yapilan)}<br>Yanıt süresi: ${Math.round((new Date(a.mudahale) - new Date(a.bildirim)) / 864e5)} gün</small>` : `<span class="etiket ${bekle(a) > 3 ? 'acil' : 'sari'}">Bekliyor (${bekle(a)} gün)</span><input type="date" data-m="${a.id}" aria-label="Müdahale tarihi" value="${bugun()}"><input data-y="${a.id}" placeholder="Yapılan işlem" aria-label="Yapılan işlem"><button data-ak="${a.id}">Kapat</button>`}</td><td><button class="tehlike" data-asil="${a.id}">Sil</button></td></tr>`))}
  <form id="arf" class="izgara">${alan('bildirim', 'Bildirim tarihi', bugun(), 'type="date" required')}${alan('aciklama', 'Arıza / talep', '', 'required maxlength="1000"')}<div><button>Kayıt ekle</button></div></form></div>
  <div class="kart"><h2>Belgeler</h2>${tablo(['Dosya', 'Tür', 'Yükleyen', ''], d.ekler.map(x => `<tr><td><a href="/api/genel/${x.id}" download>${e(x.ad)}</a>${x.aciklama ? '<br><small>' + e(x.aciklama) + '</small>' : ''}</td><td>${GENEL_TUR[x.tur]}</td><td>${e(x.yukleyen)}<br><small>${gun(x.zaman)}</small></td><td><button class="tehlike" data-gsil="${x.id}">Sil</button></td></tr>`))}
  <form id="gdf" class="izgara"><label>Tür<select name="tur">${secenek(GENEL_TUR, 'sozlesme')}</select></label>${alan('aciklama', 'Açıklama (isteğe bağlı)')}<label>Dosya (en çok 5 MB)<input type="file" name="dosya" accept=".pdf,.doc,.docx,.odt,.jpg,.jpeg,.png,.xlsx,.txt" required></label><div><button>Yükle</button></div></form></div>`;
  const yenile = async m => { bildir(m); await SAYFA.sozlesme(id); };
  $('#szf').onsubmit = dene(async () => { await api('sozlesmeler', { ...form($('#szf')), id }); await yenile('Kaydedildi'); });
  $('#arf').onsubmit = dene(async () => { await api(`sozlesmeler/${id}/ariza`, form($('#arf'))); await yenile('Kayıt eklendi'); });
  $('#gdf').onsubmit = dene(async () => {
    const f = $('#gdf').elements.dosya.files[0]; if (!f || f.size > 5 * 1024 * 1024) throw new Error('5 MB altında bir dosya seçin');
    await api('genel', { ad: f.name, tur: $('#gdf').elements.tur.value, aciklama: $('#gdf').elements.aciklama.value, sozlesme: id, veri: await dosyaOku(f) }); await yenile('Dosya yüklendi');
  });
  tikla('[data-ak]', async b => { const k = b.dataset.ak; await api('ariza/' + k, { mudahale: $(`[data-m="${k}"]`).value, yapilan: $(`[data-y="${k}"]`).value }); await yenile('Kaydedildi'); });
  tikla('[data-asil]', async b => { if (confirm('Kayıt silinsin mi?')) { await api(`ariza/${b.dataset.asil}/sil`, {}); await yenile('Silindi'); } });
  tikla('[data-gsil]', async b => { if (confirm('Dosya silinsin mi?')) { await api(`genel/${b.dataset.gsil}/sil`, {}); await yenile('Silindi'); } });
  tikla('#yen', async () => { const r = await api(`sozlesmeler/${id}/yenile`, {}); bildir('Yenileme talebi açıldı'); git('talep/' + r.id); });
  tikla('#ssil', async () => { if (confirm('Sözleşme, arıza kayıtları ve belgeleri silinecek. Emin misiniz?')) { await api(`sozlesmeler/${id}/sil`, {}); bildir('Silindi'); git('sozlesmeler'); } });
};

// Belgeler: talep ekleri + genel evrak tek listede.
SAYFA.belgeler = async () => {
  const [talepEk, genel, soz] = await Promise.all([api('belgeler'), api('genel'), api('sozlesmeler')]);
  const l = [
    ...talepEk.map(x => ({ href: '/api/ek/' + x.id, ad: x.ad, tur: x.tur, alt: x.unvan || '', yer: `<a href="#talep/${x.talep}">${x.yil}/${x.talep} ${e(x.konu)}</a><br><small>${e(x.birim)}</small>`, zaman: x.zaman, aranan: `${x.konu} ${x.birim} ${x.unvan || ''}` })),
    ...genel.map(x => ({ href: '/api/genel/' + x.id, ad: x.ad, tur: x.tur, alt: x.aciklama || '', yer: x.sozlesme ? `<a href="#sozlesme/${x.sozlesme}">Sözleşme: ${e(x.sozlesme_konu)}</a>` : 'Genel evrak', zaman: x.zaman, gid: x.id, aranan: `${x.sozlesme_konu || ''} ${x.aciklama}` }))
  ].sort((a, b) => b.zaman.localeCompare(a.zaman));
  $('#ana').innerHTML = `<h1>Evrak</h1><details class="kart"><summary>+ Evrak ekle (talebe bağlı olmayan)</summary><form id="gbf" class="izgara"><label>Tür<select name="tur">${secenek(GENEL_TUR)}</select></label><label>Bağlı sözleşme (isteğe bağlı)<select name="sozlesme"><option value="">Yok</option>${soz.map(s => `<option value="${s.id}">${e(s.konu)} — ${e(s.unvan)}</option>`).join('')}</select></label>${alan('aciklama', 'Açıklama (isteğe bağlı)')}<label>Dosya (en çok 5 MB)<input type="file" name="dosya" accept=".pdf,.doc,.docx,.odt,.jpg,.jpeg,.png,.xlsx,.txt" required></label><div><button>Yükle</button></div></form></details>
  <div class="kart"><div class="izgara"><label>Ara (dosya, firma, konu, birim)<input id="ba"></label><label>Tür<select id="bt"><option value="">Tümü</option>${secenek(BELGE_AD)}</select></label></div><div id="bl"></div></div>`;
  const ciz = () => {
    const a = $('#ba').value.toLocaleLowerCase('tr'), tur = $('#bt').value;
    $('#bl').innerHTML = tablo(['Dosya', 'Tür', 'Bağlı olduğu', 'Tarih', ''], l.filter(x => (!tur || x.tur === tur) && `${x.ad} ${x.aranan} ${x.alt}`.toLocaleLowerCase('tr').includes(a)).map(x => `<tr><td><a href="${x.href}" download>${e(x.ad)}</a>${x.alt ? '<br><small>' + e(x.alt) + '</small>' : ''}</td><td>${BELGE_AD[x.tur]}</td><td>${x.yer}</td><td>${gun(x.zaman)}</td><td>${x.gid ? `<button class="tehlike" data-gs="${x.gid}">Sil</button>` : ''}</td></tr>`));
    tikla('[data-gs]', async b => { if (confirm('Dosya silinsin mi?')) { await api(`genel/${b.dataset.gs}/sil`, {}); bildir('Silindi'); await SAYFA.belgeler(); } });
  };
  $('#ba').oninput = $('#bt').onchange = ciz; ciz();
  $('#gbf').onsubmit = dene(async () => {
    const f = $('#gbf').elements.dosya.files[0]; if (!f || f.size > 5 * 1024 * 1024) throw new Error('5 MB altında bir dosya seçin');
    const k = $('#gbf').elements;
    await api('genel', { ad: f.name, tur: k.tur.value, sozlesme: k.sozlesme.value, aciklama: k.aciklama.value, veri: await dosyaOku(f) }); bildir('Evrak eklendi'); await SAYFA.belgeler();
  });
};

// Ana ekran: bitmek üzere olan sözleşmeler.
const anaSayfa2 = SAYFA.ana;
SAYFA.ana = async () => {
  await anaSayfa2();
  if (ben.rol !== 'satinalma') return;
  const y = (await api('sozlesmeler')).filter(s => kalanGun(s.bitis) <= 90 && kalanGun(s.bitis) >= -30);
  if (y.length) $('#ana').insertAdjacentHTML('beforeend', `<div class="kart"><h2>Sözleşme uyarıları</h2>${tablo(['Sözleşme', 'Firma', 'Bitiş', ''], y.map(s => `<tr><td><a href="#sozlesme/${s.id}">${e(s.konu)}</a></td><td>${e(s.unvan)}</td><td>${gun(s.bitis)}</td><td>${sozEtiket(s)}</td></tr>`))}</div>`);
};
