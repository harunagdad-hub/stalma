'use strict';
const EK_AD = { talep: 'Talep eki', sartname: 'Şartname eki', teklif: 'Firma teklifi', fatura: 'Fatura', imzali: 'İmzalı belge', luzum: 'İhtiyaç / lüzum onayı', onay: 'Onay belgesi', fiyat: 'Piyasa fiyat araştırması', sozlesme: 'Sözleşme', muayene: 'Muayene kabul tutanağı' };
const gunFarki = t => Math.floor((Date.now() - new Date(t)) / 864e5);
const kalanGun = t => Math.round((new Date(t) - new Date(bugun())) / 864e5);
const kapali = ['tamamlandi', 'red', 'birlestirildi'];
const garantiSatiri = g => { const k = kalanGun(g.bitis); return `<span class="etiket ${k <= 30 ? 'acil' : ''}">${k < 0 ? 'Süresi doldu' : k + ' gün kaldı'}</span>`; };

SAYFA.ana = async () => {
  const l = await api('talepler'), garanti = ben.rol === 'satinalma' ? (await api('garantiler')).filter(g => kalanGun(g.bitis) <= 90) : [];
  const acik = l.filter(t => !kapali.includes(t.durum)).map(t => ({ ...t, bekleme: gunFarki(t.durum_tarih || t.tarih) }))
    .sort((a, b) => (b.oncelik === 'Acil') - (a.oncelik === 'Acil') || b.bekleme - a.bekleme);
  const kutu = (n, ad) => `<div class="kart sayac"><b>${n}</b>${ad}</div>`;
  $('#ana').innerHTML = `<h1>Ana ekran</h1><div class="izgara">${kutu(acik.length, 'Açık talep')}${kutu(acik.filter(t => t.oncelik === 'Acil').length, 'Acil')}${kutu(acik.filter(t => t.bekleme >= 7).length, '7 gündür bekleyen')}${ben.rol === 'satinalma' ? kutu(garanti.length, '90 günde biten garanti/lisans') : ''}</div>
  <div class="kart"><h2>Bekleyen işler</h2>${tablo(['Talep', 'Birim', 'Durum', 'Bekleme'], acik.map(t => `<tr><td><a href="#talep/${t.id}">${t.yil}/${t.id} ${e(t.konu)}</a> ${t.oncelik === 'Acil' ? '<span class="etiket acil">Acil</span>' : ''}</td><td>${e(t.birim)}</td><td>${DURUM[t.durum]}</td><td>${t.bekleme} gün</td></tr>`))}</div>
  ${garanti.length ? `<div class="kart"><h2>Garanti ve lisans uyarıları</h2>${tablo(['Açıklama', 'Talep', 'Bitiş', ''], garanti.map(g => `<tr><td>${e(g.aciklama)}</td><td><a href="#talep/${g.talep}">${e(g.konu)}</a></td><td>${gun(g.bitis)}</td><td>${garantiSatiri(g)}</td></tr>`))}</div>` : ''}`;
};

const listeSayfasi = SAYFA.liste;
SAYFA.liste = async () => {
  await listeSayfasi();
  if (ben.rol !== 'satinalma') return;
  const uygun = (await api('talepler')).filter(t => ['gonderildi', 'degerlendirme'].includes(t.durum) && t.sartname_durum === 'yok' && !t.birlesik);
  if (uygun.length < 2) return;
  $('#ana').insertAdjacentHTML('beforeend', `<form class="kart" id="bf"><h2>Talepleri birleştir</h2><div class="uyari">Aynı nitelikteki ihtiyaçları birlikte değerlendirin. Toplam tutar 22/d limitini aşarsa alım usulünü yeniden belirleyin; alım limit altında kalmak için parçalara bölünemez.</div>${uygun.map(t => `<label class="secim"><input type="checkbox" value="${t.id}">${t.yil}/${t.id} — ${e(t.birim)} — ${e(t.konu)}</label>`).join('')}${alan('konu', 'Birleşik talebin konusu', '', 'required')}<button>Seçilenleri birleştir</button></form>`);
  $('#bf').onsubmit = dene(async () => { const r = await api('birlestir', { konu: $('#bf').elements.konu.value, idler: $$('#bf input[type=checkbox]:checked').map(c => Number(c.value)) }); bildir('Birleştirildi'); git('talep/' + r.id); });
};

const dosyaOku = f => new Promise((ok, red) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => red(new Error('Dosya okunamadı')); r.readAsDataURL(f); });

async function teklifDosyasi() {
  const f = $('#tdosya').files[0];
  if (!f) return undefined;
  if (f.size > 5 * 1024 * 1024) throw new Error('5 MB altında bir dosya seçin');
  return { ad: f.name, veri: await dosyaOku(f) };
}
SAYFA.belgeler = async () => {
  const l = await api('belgeler');
  $('#ana').innerHTML = `<h1>Belgeler</h1><div class="kart"><div class="izgara"><label>Ara (dosya, firma, konu, birim)<input id="ba"></label><label>Tür<select id="bt"><option value="">Tümü</option>${secenek(EK_AD)}</select></label></div><div id="bl"></div></div>`;
  const ciz = () => {
    const a = $('#ba').value.toLocaleLowerCase('tr'), tur = $('#bt').value;
    const g = l.filter(x => (!tur || x.tur === tur) && `${x.ad} ${x.unvan || ''} ${x.konu} ${x.birim}`.toLocaleLowerCase('tr').includes(a));
    $('#bl').innerHTML = tablo(['Dosya', 'Tür / firma', 'Talep', 'Tarih'], g.map(x => `<tr><td><a href="/api/ek/${x.id}" download>${e(x.ad)}</a></td><td>${EK_AD[x.tur]}${x.unvan ? '<br><small>' + e(x.unvan) + '</small>' : ''}</td><td><a href="#talep/${x.talep}">${x.yil}/${x.talep} ${e(x.konu)}</a><br><small>${e(x.birim)}</small></td><td>${gun(x.zaman)}</td></tr>`));
  };
  $('#ba').oninput = $('#bt').onchange = ciz; ciz();
};

const talepSayfasi = SAYFA.talep;
SAYFA.talep = async id => {
  await talepSayfasi(id);
  const d = await api('talepler/' + id), t = d.talep, sa = ben.rol === 'satinalma';
  const yenile = async m => { bildir(m); await SAYFA.talep(id); };
  const ana = $('#ana'), ekle = h => ana.insertAdjacentHTML('beforeend', h);
  if (d.bagli) ana.querySelector('h1').insertAdjacentHTML('afterend', `<div class="uyari">Bu talep ${d.bagli.yil}/${d.bagli.id} numaralı birleşik talebe alındı. Güncel durum: <b>${DURUM[d.bagli.durum]}</b></div>`);
  if (d.kaynaklar?.length) ana.querySelector('h1').insertAdjacentHTML('afterend', `<div class="uyari">Birleşik talep: ${d.kaynaklar.map(k => `<a href="#talep/${k.id}">${k.yil}/${k.id} ${e(k.birim)}</a>`).join(' · ')}</div>`);
  const firmalar = sa ? await api('firmalar') : [];
  const turler = sa ? Object.keys(EK_AD) : ben.rol === 'teknik' ? ['talep', 'sartname'] : ['talep'];
  ekle(`<form class="kart" id="ekf"><h2>Dosya ekleri</h2>${tablo(['Dosya', 'Tür', 'Yükleyen', ''], d.ekler.map(x => `<tr><td><a href="/api/ek/${x.id}" download>${e(x.ad)}</a><br><small>${Math.ceil(x.boyut / 1024)} KB</small></td><td>${EK_AD[x.tur]}${x.unvan ? '<br><small>' + e(x.unvan) + '</small>' : ''}</td><td>${e(x.yukleyen)}<br><small>${gun(x.zaman)}</small></td><td>${sa ? `<button type="button" class="tehlike" data-eksil="${x.id}">Sil</button>` : ''}</td></tr>`))}<div class="izgara"><label>Tür<select name="tur">${turler.map(x => `<option value="${x}">${EK_AD[x]}</option>`).join('')}</select></label>${sa ? `<label id="ekfirma" hidden>Firma<select name="firma"><option value="">Belirtilmedi</option>${firmalar.map(f => `<option value="${f.id}">${e(f.unvan)}</option>`).join('')}</select></label>` : ''}<label>Dosya (PDF, Word, resim, Excel; en çok 5 MB)<input type="file" name="dosya" accept=".pdf,.doc,.docx,.odt,.jpg,.jpeg,.png,.xlsx,.txt" required></label></div><button>Yükle</button></form>`);
  if (sa) $('#ekf').elements.tur.onchange = () => $('#ekfirma').hidden = $('#ekf').elements.tur.value !== 'teklif';
  if (sa) $('#ekf').elements.tur.onchange();
  $('#ekf').onsubmit = dene(async () => {
    const f = $('#ekf').elements.dosya.files[0];
    if (!f || f.size > 5 * 1024 * 1024) throw new Error('5 MB altında bir dosya seçin');
    await api(`talepler/${id}/ek`, { ad: f.name, tur: $('#ekf').elements.tur.value, firma: $('#ekf').elements.firma?.value, veri: await dosyaOku(f) }); await yenile('Dosya yüklendi');
  });
  tikla('[data-eksil]', async b => { if (confirm('Dosya silinsin mi?')) { await api(`ek/${b.dataset.eksil}/sil`, {}); await yenile('Silindi'); } });

  // Şablon ekleme (teknik personel yazarken)
  if ($('#sm') && ben.rol === 'teknik') {
    const l = await api('sablonlar');
    $('#sm').insertAdjacentHTML('beforebegin', `<label>Hazır şablon ekle<select id="sb"><option value="">Seçin</option>${l.map(s => `<option value="${s.id}">${e(s.ad)}</option>`).join('')}</select></label>`);
    $('#sb').onchange = () => { const s = l.find(x => x.id == $('#sb').value); if (s) $('#sm').value += ($('#sm').value ? '\n\n' : '') + s.ad.toLocaleUpperCase('tr') + '\n' + s.metin; $('#sb').value = ''; };
  }
  if (!sa) return;
  if (['degerlendirme', 'sartname'].includes(t.durum) && t.sartname_durum !== 'yok') {
    ekle('<div class="kart"><button id="sgerek" class="ikincil">Şartname gerekmiyor</button></div>');
    tikla('#sgerek', async () => { if (confirm('Şartname aşaması kaldırılsın mı?')) { await api(`talepler/${id}/sartname`, { islem: 'gerekmiyor' }); await yenile('Şartname aşaması kaldırıldı'); } });
  }
  ekle('<div class="kart"><h2>Resmi belge taslakları</h2><button class="ikincil" data-yeni="onaybelgesi">Onay belgesi</button><button class="ikincil" data-yeni="muayene">Muayene kabul tutanağı</button></div>');
  tikla('[data-yeni]', b => belge(b.dataset.yeni, d));
  const adlar = new Set(d.kalemler.map(k => k.ad.toLocaleLowerCase('tr')));
  const eski = (await api('fiyatlar')).filter(f => f.talep !== t.id && adlar.has(f.ad.toLocaleLowerCase('tr'))).slice(0, 20);
  if (eski.length) ekle(`<div class="kart"><h2>Bu ürünlerin geçmiş alım fiyatları</h2>${fiyatTablosu(eski)}</div>`);
  ekle(`<form class="kart" id="gf"><h2>Garanti / lisans bitiş takibi</h2>${tablo(['Açıklama', 'Bitiş', '', ''], d.garantiler.map(g => `<tr><td>${e(g.aciklama)}</td><td>${gun(g.bitis)}</td><td>${garantiSatiri(g)}</td><td><button type="button" class="tehlike" data-gsil="${g.id}">Sil</button></td></tr>`))}<div class="izgara">${alan('aciklama', 'Ürün / lisans', '', 'required')}${alan('bitis', 'Bitiş tarihi', '', 'type="date" required')}</div><button>Ekle</button></form>`);
  $('#gf').onsubmit = dene(async () => { await api(`talepler/${id}/garanti`, form($('#gf'))); await yenile('Eklendi'); });
  tikla('[data-gsil]', async b => { await api(`garanti/${b.dataset.gsil}/sil`, {}); await yenile('Silindi'); });
};

const fiyatTablosu = l => tablo(['Tarih', 'Ürün', 'Birim fiyat (KDV hariç)', 'Miktar', 'Firma', 'Talep'], l.map(f => `<tr><td>${gun(f.tarih)}</td><td>${e(f.ad)}</td><td class="s">${para(f.birim_fiyat)}</td><td>${num(f.miktar)} ${e(f.birim)}</td><td>${e(f.unvan)}</td><td><a href="#talep/${f.talep}">${f.yil}/${f.talep}</a></td></tr>`));
SAYFA.fiyatlar = async () => {
  const l = await api('fiyatlar');
  $('#ana').innerHTML = '<h1>Fiyat geçmişi</h1><div class="kart"><label>Ürün veya firma ara<input id="fa"></label><div id="ft"></div></div>';
  const ciz = () => { const a = $('#fa').value.toLocaleLowerCase('tr'); $('#ft').innerHTML = fiyatTablosu(l.filter(f => `${f.ad} ${f.unvan}`.toLocaleLowerCase('tr').includes(a))); };
  $('#fa').oninput = ciz; ciz();
};
SAYFA.sablonlar = async () => {
  const l = await api('sablonlar');
  $('#ana').innerHTML = `<h1>Şartname şablonları</h1><form class="kart" id="sf"><label>Düzenlenecek şablon<select name="id"><option value="">Yeni şablon</option>${l.map(s => `<option value="${s.id}">${e(s.ad)}</option>`).join('')}</select></label>${alan('ad', 'Şablon adı', '', 'required')}<label>Metin (doldurulacak yerler: ____)<textarea name="metin" style="min-height:240px" required></textarea></label><button>Kaydet</button></form>`;
  const f = $('#sf').elements;
  f.id.onchange = () => { const s = l.find(x => x.id == f.id.value); f.ad.value = s?.ad || ''; f.metin.value = s?.metin || ''; };
  $('#sf').onsubmit = dene(async () => { await api('sablonlar', form($('#sf'))); bildir('Kaydedildi'); await SAYFA.sablonlar(); });
};
const kullaniciSayfasi = SAYFA.kullanicilar;
SAYFA.kullanicilar = async () => {
  await kullaniciSayfasi();
  const l = (await api('kullanicilar')).filter(k => k.rol === 'birim');
  $('#ana').insertAdjacentHTML('beforeend', `<div class="kart"><h2>Birim e-posta bildirimleri</h2><div class="uyari">E-posta yalnız sunucuda SMTP ayarı yapılınca gönderilir (README).</div>${tablo(['Kullanıcı', 'E-posta'], l.map(k => `<tr><td>${e(k.ad)}<br><small>${e(k.birim)}</small></td><td><input type="email" data-ep="${k.id}" value="${e(k.eposta)}" aria-label="E-posta"></td></tr>`))}</div>`);
  $$('[data-ep]').forEach(x => x.onchange = dene(async () => { await api('kullanicilar/' + x.dataset.ep, { eposta: x.value.trim() }); bildir('E-posta kaydedildi'); }));
};
