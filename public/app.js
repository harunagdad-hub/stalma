'use strict';
const $ = s => document.querySelector(s), $$ = (s, k = document) => [...k.querySelectorAll(s)];
const e = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const para = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
const num = n => Number(n).toLocaleString('tr-TR');
const gun = s => s ? new Date(s).toLocaleDateString('tr-TR') : '';
const bugun = () => new Date().toLocaleDateString('sv-SE');
const DURUM = { gonderildi: 'Gönderildi', degerlendirme: 'Değerlendirmede', sartname: 'Teknik şartname', teklif: 'Teklif toplama', onay: 'Onay', siparis: 'Sipariş', kabul: 'Muayene kabul', tamamlandi: 'Tamamlandı', iade: 'Birime iade', red: 'Reddedildi', birlestirildi: 'Birleştirildi' };
const SD = { yok: '-', hazirlaniyor: 'Hazırlanıyor', incelemede: 'İncelemede', onaylandi: 'Onaylandı' };
const USUL = { '22d': 'Doğrudan temin 22/d', '21f': 'Pazarlık 21/f', ihale: 'İhale', dmo: 'DMO' };
let ben, ayar;

// Kaynak: ebyu.edu.tr/akademik ve ebyu.edu.tr/idari (30.11.2026)
const ek = (liste, son) => liste.split(',').map(x => x.trim() + son);
const BIRIMLER = {
  'Rektörlük ve idari birimler': ['Rektörlük', 'Genel Sekreterlik', ...ek('Bilgi İşlem, İdari ve Mali İşler, Kütüphane ve Dokümantasyon, Öğrenci İşleri, Personel, Sağlık Kültür ve Spor, Strateji Geliştirme, Yapı İşleri ve Teknik', ' Daire Başkanlığı'), 'Hukuk Müşavirliği', 'Döner Sermaye İşletme Müdürlüğü', 'Bakım, Onarım ve İşletme Birimi', 'Konukevi', 'Afet ve Acil Durum Arama-Kurtarma Birimi', 'AÖF Sınav Koordinatörlüğü', 'ÖSYM Sınav Koordinatörlüğü'],
  'Fakülteler': [...ek('Diş Hekimliği, Eczacılık, Eğitim, Fen Edebiyat, Güzel Sanatlar, Hukuk, İktisadi ve İdari Bilimler, İlahiyat, Mühendislik-Mimarlık, Sağlık Bilimleri, Tıp, Spor Bilimleri, Yabancı Diller ve Turizm', ' Fakültesi')],
  'Enstitüler': ek('Fen Bilimleri, Sağlık Bilimleri, Sosyal Bilimler, Deprem Teknolojileri', ' Enstitüsü'),
  'Yüksekokullar': ek('Ali Cavit Çelebioğlu Sivil Havacılık, Kemaliye Hacı Ali Akın Uygulamalı Bilimler, Yabancı Diller', ' Yüksekokulu'),
  'Meslek Yüksekokulları': ['Meslek Yüksekokulu', ...ek('Çayırlı, İliç Dursun Yıldırım, Kemah, Kemaliye Hacı Ali Akın, Refahiye, Refahiye Bahar Yıldırım Sağlık Hizmetleri, Sağlık Hizmetleri, Tercan, Turizm ve Otelcilik, Üzümlü', ' Meslek Yüksekokulu')],
  'Uygulama ve Araştırma Merkezleri': ['Bilgisayar Bilimleri Araştırma ve Uygulama Merkezi (BAUM)', 'Ebu Sehl Numan Efendi Araştırma ve Uygulama Merkezi', ...ek('Atatürk İlkeleri ve İnkılap Tarihi; Bölgesel Stratejik Araştırmalar; Çevre, Kent ve Bölgesel Kalkınma; Deney Hayvanları; Gıda ve Tarımsal Üretim; İş Sağlığı ve Güvenliği; Kadın ve Aile Çalışmaları; Kariyer Geliştirme; Otizm; Öğrenme ve Öğretme; Ölçme ve Değerlendirme; Rehberlik ve Psikolojik Danışmanlık; Sürekli Eğitim; Temel Bilimler; Türkçe Öğretimi; Teknoloji Transfer Ofisi; Uzaktan Eğitim'.replace(/,/g, '¸').replace(/;/g, ','), ' Uygulama ve Araştırma Merkezi').map(x => x.replace(/¸/g, ','))]
};
const birimSecenek = secili => {
  const tum = Object.values(BIRIMLER).flat();
  return `<option value="">Birim seçin</option>` + (secili && !tum.includes(secili) ? `<option selected>${e(secili)}</option>` : '') +
    Object.entries(BIRIMLER).map(([g, l]) => `<optgroup label="${e(g)}">${l.map(b => `<option ${b === secili ? 'selected' : ''}>${e(b)}</option>`).join('')}</optgroup>`).join('');
};

// [ad, ölçü birimi]. Marka yazılmaz.
const adet = s => s.split(';').map(x => [x.trim(), 'Adet']);
const lisans = s => s.split(';').map(x => [x.trim(), 'Lisans']);
const KATALOG = {
  'Donanım': {
    'Bilgisayar': adet('Masaüstü bilgisayar; Dizüstü bilgisayar; Hepsi bir arada bilgisayar; İş istasyonu; Tablet; Monitör'),
    'Çevre birimleri': adet('Klavye; Fare; Kulaklık-mikrofon; Web kamerası; Hoparlör; Barkod okuyucu; Elektronik imza kart okuyucu'),
    'Yazıcı ve sarf': adet('Lazer yazıcı; Çok fonksiyonlu yazıcı; Tarayıcı; Etiket yazıcısı; Toner; Drum ünitesi; Kartuş'),
    'Ağ': [...adet('Ağ anahtarı (switch); PoE ağ anahtarı; Yönlendirici (router); Kablosuz erişim noktası; Güvenlik duvarı cihazı; SFP modül; Patch panel; Patch kablo; Kabinet; IP telefon'), ['Ağ kablosu (CAT6)', 'Metre'], ['Fiber optik kablo', 'Metre']],
    'Sunucu ve depolama': adet('Sunucu; Veri depolama ünitesi; NAS cihazı; Yedekleme cihazı; Sunucu diski; SSD disk; Harici disk; USB bellek; Bellek (RAM); Kesintisiz güç kaynağı (UPS); UPS aküsü'),
    'Sunum ve güvenlik': adet('Projeksiyon cihazı; Projeksiyon perdesi; Etkileşimli ekran; Video konferans sistemi; Güvenlik kamerası; Kamera kayıt cihazı; Turnike / geçiş kontrol cihazı')
  },
  'Yazılım': {
    'Temel': lisans('İşletim sistemi lisansı; Sunucu işletim sistemi lisansı; Ofis yazılımı lisansı; PDF düzenleme yazılımı'),
    'Güvenlik ve altyapı': lisans('Antivirüs / uç nokta güvenliği; Güvenlik duvarı lisans yenileme; Yedekleme yazılımı; Sanallaştırma yazılımı; Veritabanı yönetim sistemi lisansı; Ağ izleme yazılımı; Log yönetimi (5651) yazılımı; SSL sertifikası; Uzak destek yazılımı'),
    'Akademik ve tasarım': lisans('İstatistik analiz yazılımı; Matematik ve mühendislik yazılımı; Bilgisayar destekli tasarım (CAD) yazılımı; Grafik tasarım yazılımı; Video düzenleme yazılımı; İntihal tespit yazılımı; Uzaktan eğitim yazılımı; Video konferans lisansı'),
    'Hizmet': [['Yazılım bakım ve destek hizmeti', 'Yıl'], ['Web barındırma / alan adı', 'Yıl'], ['Özel yazılım geliştirme', 'Hizmet']]
  }
};

function bildir(m) { const d = $('#mesaj'); d.textContent = m; d.style.display = 'block'; clearTimeout(bildir.z); bildir.z = setTimeout(() => d.style.display = 'none', 4500); }
async function api(yol, govde, yontem) {
  const r = await fetch('/api/' + yol, govde ? { method: yontem || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) } : {});
  const j = await r.json();
  if (!r.ok) { if (r.status === 401 && yol !== 'giris') girisEkrani(); throw new Error(j.hata); }
  return j;
}
const dene = fn => async ev => { ev?.preventDefault(); try { await fn(ev); } catch (x) { bildir(x.message); } };
const tikla = (s, fn) => $$(s).forEach(b => b.onclick = dene(() => fn(b)));
const tlBicim = n => n === '' || n == null || !Number.isFinite(Number(n)) ? '' : Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
const tlSayi = s => { s = String(s ?? '').replace(/[₺\s]/g, '').replace(/\./g, '').replace(',', '.'); return s === '' || !Number.isFinite(Number(s)) ? '' : s; };
const form = f => { const o = Object.fromEntries(new FormData(f)); f.querySelectorAll('input.tl[name]').forEach(i => { o[i.name] = tlSayi(i.value); }); return o; };
// Para alanları: yazarken binlik nokta ve ondalık virgül, alandan çıkınca “1.234,50 ₺”.
(() => {
  const canli = v => { v = v.replace(/[^\d.,]/g, '').replace(/\./g, ''); const i = v.indexOf(','); let tam = (i < 0 ? v : v.slice(0, i)).replace(/,/g, '').replace(/^0+(?=\d)/, ''); const ond = i < 0 ? null : v.slice(i + 1).replace(/,/g, '').slice(0, 2); tam = tam.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return ond === null ? tam : (tam || '0') + ',' + ond; };
  document.addEventListener('focusin', ev => { const i = ev.target; if (i.classList?.contains('tl')) { i.value = i.value.replace(/\s*₺/, '').replace(/,00$/, ''); i._nk = false; } });
  document.addEventListener('input', ev => {
    const i = ev.target; if (!i.classList?.contains('tl')) return;
    let v = i.value, pos = i.selectionStart ?? v.length;
    if (ev.data === '.' && pos > 0) { v = v.slice(0, pos - 1) + ',' + v.slice(pos); i._nk = true; }
    // Nokta binlik ayracı olarak yazıldıysa (1.250 gibi) üç hane gelince ondalık sayma.
    else if (i._nk && /^\d$/.test(ev.data || '') && /,\d{3}$/.test(v.replace(/\./g, ''))) { v = v.replace(/\./g, '').replace(/,(\d{3})$/, '$1'); pos = v.length; i._nk = false; }
    const say = (v.slice(0, pos).match(/[\d,]/g) || []).length, yeni = canli(v); i.value = yeni;
    let k = 0, c = 0; while (k < yeni.length && c < say) { if (/[\d,]/.test(yeni[k])) c++; k++; }
    try { i.setSelectionRange(k, k); } catch { /* bazı tarayıcılarda gerekmez */ }
  });
  document.addEventListener('focusout', ev => { const i = ev.target; if (i.classList?.contains('tl')) { const n = tlSayi(i.value); i.value = n === '' ? '' : tlBicim(n); } });
})();
const tablo = (bas, satirlar) => `<table><thead><tr>${bas.map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody>${satirlar.join('') || `<tr><td colspan="${bas.length}">Kayıt yok</td></tr>`}</tbody></table>`;
const secenek = (o, secili) => Object.entries(o).map(([k, v]) => `<option value="${e(k)}" ${String(k) === String(secili) ? 'selected' : ''}>${e(v)}</option>`).join('');
const alan = (ad, etiket, deger = '', ek = '') => `<label>${etiket}<input name="${ad}" value="${e(deger)}" ${ek}></label>`;

// CSV: Türkçe Excel için ; ayraç, virgüllü ondalık, formül enjeksiyonuna karşı koruma.
function csv(ad, satirlar) {
  const h = v => { if (typeof v === 'number') return String(v).replace('.', ','); let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + satirlar.map(r => r.map(h).join(';')).join('\r\n')], { type: 'text/csv' }));
  a.download = ad + '.csv'; a.click(); URL.revokeObjectURL(a.href);
}

function girisEkrani() {
  ben = null; $('#ust').innerHTML = '';
  $('#ana').innerHTML = `<form class="kart" id="g" style="max-width:360px;margin:60px auto"><h1>EBYÜ Satın Alma Yönetim Sistemi (SAYS)</h1>${alan('kadi', 'Kullanıcı adı', '', 'required autocomplete="username"')}${alan('parola', 'Parola', '', 'type="password" required autocomplete="current-password"')}<button>Giriş</button></form>`;
  $('#g').onsubmit = dene(async () => { await api('giris', form($('#g'))); await basla(); });
}
async function basla() {
  const r = await api('ben'); ben = r.kullanici; ayar = r.ayar;
  const sa = ben.rol === 'satinalma';
  const menu = [['ana', 'Ana ekran'], ['liste', 'Talepler'], ...(ben.rol !== 'teknik' ? [['yeni', 'Yeni talep']] : []), ...(sa ? [['sozlesmeler', 'Sözleşmeler'], ['belgeler', 'Evrak'], ['yonetim', 'Yönetim']] : ben.rol === 'teknik' ? [['sablonlar', 'Şablonlar'], ['parola', 'Parola']] : [['parola', 'Parola']]), ['yardim', 'Yardım']];
  if (ben.demo && !$('.demo')) $('#ust').insertAdjacentHTML('beforebegin', '<div class="demo">DENEME SÜRÜMÜ — gerçek kayıt girmeyin, veriler örnek amaçlıdır.</div>');
  $('#ust').innerHTML = `<b>EBYÜ SAYS</b>${menu.map(([k, v]) => `<button data-git="${k}">${v}</button>`).join('')}<span class="sag">${e(ben.ad)} · ${e(ben.birim)}</span><button id="cikis">Çıkış</button>`;
  tikla('[data-git]', b => git(b.dataset.git));
  tikla('#cikis', async () => { await api('cikis', {}); location.hash = ''; girisEkrani(); });
  ben.degistirmeli ? git('parola') : yonlendir();
}
const git = h => { if (location.hash === '#' + h) yonlendir(); else location.hash = h; };
const yonlendir = dene(async () => {
  if (!ben) return;
  const [s, id] = location.hash.slice(1).split('/');
  if (ben.degistirmeli) return SAYFA.parola();
  await (SAYFA[s] || SAYFA.ana)(id);
});
window.onhashchange = yonlendir;

const SAYFA = {};
SAYFA.parola = () => {
  $('#ana').innerHTML = `<form class="kart" id="p" style="max-width:420px"><h2>Parola değiştir</h2>${ben.degistirmeli ? '<div class="uyari">İlk girişte parolanızı değiştirmeniz gerekir.</div>' : ''}${alan('eski', 'Mevcut parola', '', 'type="password" required')}${alan('yeni', 'Yeni parola (en az 8 karakter)', '', 'type="password" minlength="8" required')}<button>Kaydet</button></form>`;
  $('#p').onsubmit = dene(async () => { await api('parola', form($('#p'))); bildir('Parola değişti'); location.hash = 'liste'; await basla(); });
};
SAYFA.liste = async () => {
  const l = await api('talepler'), sa = ben.rol === 'satinalma';
  $('#ana').innerHTML = `<h1>Talepler</h1><div class="kart"><div class="izgara"><label>Ara<input id="ara" placeholder="konu, birim, firma"></label>${ben.rol !== 'birim' ? `<label>Birim<select id="fb"><option value="">Tüm birimler</option>${[...new Set(l.map(t => t.birim))].sort((a, b) => a.localeCompare(b, 'tr')).map(b => `<option>${e(b)}</option>`).join('')}</select></label>` : ''}<label>Durum<select id="fd"><option value="">Tümü</option>${secenek(DURUM)}</select></label></div><div id="t"></div>${sa ? '<button class="ikincil" id="x">Excel (CSV) indir</button>' : ''}</div>`;
  let gorunen = l;
  const ciz = () => {
    const a = $('#ara').value.toLocaleLowerCase('tr'), d = $('#fd').value, br = $('#fb')?.value;
    gorunen = l.filter(t => (!d || t.durum === d) && (!br || t.birim === br) && `${t.konu} ${t.birim} ${t.firma || ''}`.toLocaleLowerCase('tr').includes(a));
    $('#t').innerHTML = tablo(['No', 'Tarih', 'Birim', 'Konu', 'Durum', 'Şartname', ...(sa ? ['Yaklaşık maliyet'] : [])], gorunen.map(t => `<tr><td>${t.yil}/${t.id}</td><td>${gun(t.tarih)}</td><td>${e(t.birim)}</td><td><a href="#talep/${t.id}">${e(t.konu)}</a> ${t.oncelik === 'Acil' ? '<span class="etiket acil">Acil</span>' : ''}</td><td><span class="etiket">${DURUM[t.durum]}</span></td><td>${SD[t.sartname_durum]}</td>${sa ? `<td class="s">${t.yaklasik ? para(t.yaklasik) : '-'}</td>` : ''}</tr>`));
  };
  $('#ara').oninput = $('#fd').onchange = ciz; if ($('#fb')) $('#fb').onchange = ciz; ciz();
  tikla('#x', () => csv('talepler', [['No', 'Tarih', 'Birim', 'Konu', 'Durum', 'Usul', 'EKAP DT No', 'Firma', 'Yaklaşık maliyet (KDV hariç)', 'Seçilen KDV hariç', 'Seçilen KDV dahil'], ...gorunen.map(t => [`${t.yil}/${t.id}`, gun(t.tarih), t.birim, t.konu, DURUM[t.durum], USUL[t.usul], t.ekap_no, t.firma, t.yaklasik / 100, t.net / 100, t.toplam / 100])]));
};

// Öneri TKYS kodları (yayımlanmış Taşınır Kod Listesi'nden). Emin olunamayan kalemler bilerek boş.
const TKYS = {
  'Masaüstü bilgisayar': '255.02.01.01.01', 'Dizüstü bilgisayar': '255.02.01.01.02', 'Tablet': '255.02.01.01.03', 'Monitör': '255.02.01.01.01.03',
  'Klavye': '150.13.04.01.01', 'Fare': '150.13.04.01.01', 'Web kamerası': '255.02.05.04.01.17', 'Barkod okuyucu': '255.02.02.01.13',
  'Lazer yazıcı': '255.02.02.01.03', 'Çok fonksiyonlu yazıcı': '255.02.02.01.08', 'Etiket yazıcısı': '255.02.02.01.11', 'Tarayıcı': '255.02.02.02',
  'Toner': '150.01.04.01', 'Kartuş': '150.01.04.02', 'Drum ünitesi': '150.13.04.02.02',
  'Ağ anahtarı (switch)': '255.02.04.03.02', 'PoE ağ anahtarı': '255.02.04.03.02', 'Yönlendirici (router)': '255.02.04.03.04', 'Güvenlik duvarı cihazı': '255.02.04.03.08',
  'Sunucu': '255.02.01.02', 'Kabinet': '255.02.01.02.04', 'Yedekleme cihazı': '255.02.02.04', 'Kesintisiz güç kaynağı (UPS)': '253.02.05.07',
  'USB bellek': '150.01.08.01.05', 'Bellek (RAM)': '150.13.04.01.05', 'Sunucu diski': '150.13.04.01.03', 'SSD disk': '150.13.04.01.03',
  'Projeksiyon cihazı': '255.02.05.01.01', 'Etkileşimli ekran': '255.02.05.01.04', 'Projeksiyon perdesi': '255.02.05.01.07', 'Video konferans sistemi': '255.02.05.03.04.02',
  'Güvenlik kamerası': '255.10.02.05', 'Kamera kayıt cihazı': '255.10.02.05.01', 'Turnike / geçiş kontrol cihazı': '255.10.02.02.01'
};

function talepFormu(kutu, t, kalemler, kaydet) {
  const birimSec = !t && ben.rol === 'satinalma';
  kutu.innerHTML = `<form id="tf" class="kart"><h2>${t ? 'Talebi düzenle' : 'İhtiyaç talebi'}</h2>${birimSec ? `<label>İhtiyaç sahibi birim<select name="birim" required>${birimSecenek(ben.birim)}</select></label>` : `<p>Birim: <b>${e(t ? t.birim : ben.birim)}</b></p>`}
  ${alan('konu', 'Konu', t?.konu, 'required maxlength="200"')}<label>Gerekçe<textarea name="gerekce" required>${e(t?.gerekce)}</textarea></label><label>Öncelik<select name="oncelik">${secenek({ Normal: 'Normal', Acil: 'Acil' }, t?.oncelik)}</select></label>
  <h2>Ne lazım?</h2><div class="turler">${Object.keys(KATALOG).map(x => `<button type="button" class="ikincil" data-tur="${x}" aria-pressed="false">${x}</button>`).join('')}</div><div id="katalog"></div>
  <h2>Seçilen kalemler (<span id="say">0</span>)</h2><table class="kalemler"><thead><tr><th>Malzeme / hizmet</th><th>Miktar</th><th>Ölçü</th><th>TKYS taşınır kodu</th><th>Açıklama</th><th></th></tr></thead><tbody id="ks"></tbody></table><button type="button" class="ikincil" id="ke">+ Listede yok, elle ekle</button> <button>Gönder</button></form>`;
  let acik = '';
  const satir = ad => $$('#ks tr').find(tr => tr.querySelector('[data-a=ad]').value === ad);
  const say = () => { $('#say').textContent = $$('#ks tr').length; $$('#katalog input').forEach(c => c.checked = !!satir(c.value)); };
  const ekle = (k = {}) => {
    const tr = document.createElement('tr');
    tr.dataset.tur = k.tur || '';
    const h = (a, etiket, ek) => `<td data-e="${etiket}"><input data-a="${a}" aria-label="${etiket}" ${ek}></td>`;
    tr.innerHTML = h('ad', 'Malzeme / hizmet', `value="${e(k.ad)}" required`) + h('miktar', 'Miktar', `type="number" step="0.001" min="0.001" value="${e(k.miktar ?? 1)}" required`) + h('birim', 'Ölçü', `value="${e(k.birim || 'Adet')}" required`) + h('tkys_kodu', 'TKYS kodu (isteğe bağlı)', `value="${e(k.tkys_kodu)}"`) + h('aciklama', 'Açıklama', `value="${e(k.aciklama)}"`) + '<td><button type="button" class="tehlike">Sil</button></td>';
    tr.querySelector('button').onclick = () => { tr.remove(); say(); };
    $('#ks').append(tr); say();
  };
  $$('[data-tur]', kutu).forEach(b => { if (b.tagName !== 'BUTTON') return; b.onclick = () => {
    acik = acik === b.dataset.tur ? '' : b.dataset.tur;
    $$('.turler button').forEach(x => { const s = x.dataset.tur === acik; x.classList.toggle('ikincil', !s); x.setAttribute('aria-pressed', s); });
    $('#katalog').innerHTML = !acik ? '' : Object.entries(KATALOG[acik]).map(([g, l]) => `<fieldset><legend>${e(g)}</legend>${l.map(([ad]) => `<label class="secim"><input type="checkbox" value="${e(ad)}">${e(ad)}</label>`).join('')}</fieldset>`).join('');
    $$('#katalog input').forEach(c => c.onchange = () => {
      if (!c.checked) satir(c.value)?.remove();
      else ekle({ tur: acik, ad: c.value, tkys_kodu: TKYS[c.value], birim: Object.values(KATALOG[acik]).flat().find(x => x[0] === c.value)[1] });
      say();
    });
    say();
  }; });
  kalemler.forEach(ekle); $('#ke').onclick = () => ekle({ tur: acik });
  $('#tf').onsubmit = dene(() => kaydet({ ...form($('#tf')), kalemler: $$('#ks tr').map(tr => ({ tur: tr.dataset.tur, ...Object.fromEntries($$('input', tr).map(i => [i.dataset.a, i.value])) })) }));
}
SAYFA.yeni = () => talepFormu($('#ana'), null, [], async v => { const r = await api('talepler', v); bildir('Talep gönderildi'); git('talep/' + r.id); });

SAYFA.talep = async id => {
  const d = await api('talepler/' + id), t = d.talep, sa = ben.rol === 'satinalma';
  const [firmalar, kisiler] = sa ? await Promise.all([api('firmalar'), api('kullanicilar')]) : [[], []];
  const yap = async (yol, v, m = 'Kaydedildi') => { await api(`talepler/${id}/${yol}`, v); bildir(m); await SAYFA.talep(id); };
  let h = `<h1>${t.yil}/${t.id} — ${e(t.konu)}</h1><div class="kart"><span class="etiket">${DURUM[t.durum]}</span> · ${e(t.birim)} · ${gun(t.tarih)}<p>${e(t.gerekce)}</p>${tablo(['Malzeme', 'Miktar', 'TKYS kodu', 'Açıklama'], d.kalemler.map(k => `<tr><td>${e(k.ad)}</td><td>${num(k.miktar)} ${e(k.birim)}</td><td>${e(k.tkys_kodu)}</td><td>${e(k.aciklama)}</td></tr>`))}
  ${t.sartname ? '<button class="ikincil" data-belge="sartname">Teknik şartname çıktısı</button>' : ''}${sa ? '<button class="ikincil" data-belge="form">Boş teklif formu</button><button class="ikincil" id="formx">Teklif formu (Excel)</button>' : ''}</div>`;
  if (sa) {
    h += `<div class="kart"><h2>Değerlendirme</h2><label>Not (iade ve ret için zorunlu, birim görür)<input id="not"></label>${d.gecisler.map(g => `<button data-durum="${g}" class="${g === 'red' ? 'tehlike' : g === 'iade' ? 'ikincil' : ''}">${DURUM[g]}</button>`).join('') || 'Süreç kapandı.'}</div>
    <form class="kart" id="rf"><h2>Resmi sistem bilgileri</h2><div class="izgara"><label>Alım usulü<select name="usul">${secenek(USUL, t.usul)}</select></label>${alan('ekap_no', 'EKAP doğrudan temin / kayıt no', t.ekap_no)}${alan('tif_no', 'TKYS taşınır işlem fişi no', t.tif_no)}${alan('mys_no', 'MYS ödeme emri no', t.mys_no)}${alan('dmo_no', 'DMO sipariş no', t.dmo_no)}</div><button>Kaydet</button></form>`;
  }
  if (t.durum === 'sartname' && ben.rol === 'teknik' && t.sartname_durum === 'hazirlaniyor')
    h += `<div class="kart"><h2>Teknik şartname</h2><div class="uyari">Marka / model belirtmeyin, rekabeti engellemeyen ölçülebilir özellikler yazın.</div><textarea id="sm" style="min-height:260px">${e(t.sartname)}</textarea><button data-s="kaydet" class="ikincil">Taslağı kaydet</button><button data-s="gonder">İncelemeye gönder</button></div>`;
  else if (t.sartname || (sa && ['degerlendirme', 'sartname'].includes(t.durum))) {
    h += `<div class="kart"><h2>Teknik şartname — ${SD[t.sartname_durum]}</h2><pre style="white-space:pre-wrap;font:inherit">${e(t.sartname)}</pre>`;
    if (sa && t.durum === 'sartname' && t.sartname_durum === 'incelemede') h += `<input id="sn" placeholder="Düzeltme notu"><button data-s="onayla">Onayla</button><button data-s="iade" class="ikincil">Düzeltmeye gönder</button>`;
    if (sa && ['degerlendirme', 'sartname'].includes(t.durum)) h += `<div class="izgara"><label>İlgili teknik personel<select id="tk">${kisiler.filter(k => k.rol === 'teknik' && k.aktif).map(k => `<option value="${k.id}" ${k.id === t.teknik ? 'selected' : ''}>${e(k.ad)} — ${e(k.birim)}</option>`).join('')}</select></label><div><button id="ata">Şartname için ata</button></div></div>`;
    h += '</div>';
  }
  if (sa && (d.teklifler.length || t.durum === 'teklif')) {
    const limit = Number(ayar.limit_22d) * 100;
    h += `<div class="kart"><h2>Teklif karşılaştırma (KDV hariç birim fiyat)</h2>${t.usul === '22d' && d.yaklasik > limit ? `<div class="uyari">Yaklaşık maliyet 22/d limitini (${para(limit)}) aşıyor.</div>` : ''}
    <table><thead><tr><th>Kalem</th>${d.teklifler.map(x => `<th class="s">${e(x.unvan)}</th>`).join('')}</tr></thead><tbody>${d.kalemler.map(k => `<tr><td>${e(k.ad)}</td>${d.teklifler.map(x => `<td class="s">${x.fiyatlar[k.id] ? para(x.fiyatlar[k.id].birim_fiyat) : '—'}</td>`).join('')}</tr>`).join('')}
    ${[['Toplam (KDV hariç)', 'net'], ['KDV', 'kdvTutar'], ['Genel toplam', 'toplam']].map(([a, k]) => `<tr><th>${a}</th>${d.teklifler.map(x => `<td class="s">${para(x[k])}</td>`).join('')}</tr>`).join('')}
    <tr><th>Durum</th>${d.teklifler.map(x => `<td class="s">${!x.tam ? 'Eksik teklif' : x.id === d.enDusuk ? '<b>En düşük</b>' : ''}${x.id === t.secilen ? ' ✔ Seçili' : ''}</td>`).join('')}</tr></tbody></table>
    <p><b>Yaklaşık maliyet (tam tekliflerin ortalaması): ${para(d.yaklasik)}</b></p>
    ${['teklif', 'onay'].includes(t.durum) && d.teklifler.length ? `<div class="izgara"><label>Seçilen teklif<select id="sec">${d.teklifler.map(x => `<option value="${x.id}" ${x.id === (t.secilen || d.enDusuk) ? 'selected' : ''}>${e(x.unvan)}</option>`).join('')}</select></label>${alan('', 'Yasaklılık teyit tarihi (EKAP)', d.teklifler.find(x => x.id === (t.secilen || d.enDusuk))?.yasak_teyit, 'type="date" id="teyit"')}<div><button id="secb">Seçimi kaydet</button></div></div>` : ''}
    <button class="ikincil" data-belge="tutanak">Piyasa fiyat araştırması tutanağı</button><button class="ikincil" data-belge="maliyet">Yaklaşık maliyet cetveli</button></div>`;
    if (t.durum === 'teklif') h += `<form class="kart" id="te"><h2>Teklif gir / güncelle</h2>${firmalar.length ? '' : '<div class="uyari">Önce Firmalar sayfasından firma ekleyin.</div>'}<div class="izgara"><label>Firma<select name="firma" id="tfirma">${firmalar.map(f => `<option value="${f.id}">${e(f.unvan)}</option>`).join('')}</select></label>${alan('tarih', 'Teklif tarihi', bugun(), 'type="date" required')}${alan('yasak_teyit', 'Yasaklılık teyit tarihi', '', 'type="date"')}${alan('notu', 'Not')}</div>
    <table><thead><tr><th>Kalem</th><th>Birim fiyat (₺, KDV hariç)</th><th>KDV %</th></tr></thead><tbody>${d.kalemler.map(k => `<tr data-k="${k.id}"><td>${e(k.ad)} (${num(k.miktar)} ${e(k.birim)})</td><td><input type="text" inputmode="decimal" placeholder="0,00 ₺" class="bf tl"></td><td><input type="number" step="1" min="0" max="100" value="20" class="kdv"></td></tr>`).join('')}</tbody></table><label>Firmanın teklif dosyası (isteğe bağlı: PDF, Word, resim, Excel; en çok 5 MB)<input type="file" id="tdosya" accept=".pdf,.doc,.docx,.odt,.jpg,.jpeg,.png,.xlsx,.txt"></label><button>Teklifi kaydet</button></form>`;
  }
  h += `<div class="kart"><h2>İşlem geçmişi</h2>${tablo(['Zaman', 'Kişi', 'İşlem'], d.gecmis.map(g => `<tr><td>${new Date(g.zaman).toLocaleString('tr-TR')}</td><td>${e(g.kim)}</td><td>${e(g.ne.replace(/^Durum: (\w+)/, (_, k) => 'Durum: ' + DURUM[k]))}</td></tr>`))}</div><div id="duzen"></div>`;
  $('#ana').innerHTML = h;
  if (ben.rol !== 'teknik' && (t.durum === 'iade' || (ben.rol === 'birim' && t.durum === 'gonderildi')))
    talepFormu($('#duzen'), t, d.kalemler, async v => { await api('talepler/' + id, v, 'PUT'); bildir('Güncellendi'); await SAYFA.talep(id); });
  tikla('[data-durum]', b => yap('durum', { durum: b.dataset.durum, not: $('#not').value }));
  tikla('[data-s]', b => yap('sartname', { islem: b.dataset.s, sartname: $('#sm')?.value, not: $('#sn')?.value }));
  tikla('#ata', () => yap('ata', { teknik: $('#tk')?.value }));
  tikla('#secb', () => yap('sec', { teklif: $('#sec').value, yasak_teyit: $('#teyit').value }));
  if ($('#sec')) $('#sec').onchange = () => $('#teyit').value = d.teklifler.find(x => x.id == $('#sec').value).yasak_teyit;
  if ($('#rf')) $('#rf').onsubmit = dene(() => yap('resmi', form($('#rf'))));
  if ($('#te')) {
    const doldur = () => {
      const x = d.teklifler.find(x => x.firma == $('#tfirma').value);
      for (const a of ['tarih', 'yasak_teyit', 'notu']) $('#te').elements[a].value = x ? x[a] : a === 'tarih' ? bugun() : '';
      $$('#te tr[data-k]').forEach(tr => { const f = x?.fiyatlar[tr.dataset.k]; tr.querySelector('.bf').value = f ? tlBicim(f.birim_fiyat / 100) : ''; tr.querySelector('.kdv').value = f ? f.kdv : 20; });
    };
    $('#tfirma').onchange = () => { doldur(); $('#tdosya').value = ''; }; doldur();
    $('#te').onsubmit = dene(async () => yap('teklif', { dosya: await teklifDosyasi(), ...form($('#te')), fiyatlar: $$('#te tr[data-k]').map(tr => ({ kalem: Number(tr.dataset.k), fiyat: tlSayi(tr.querySelector('.bf').value), kdv: tr.querySelector('.kdv').value })) }));
  }
  tikla('[data-belge]', b => belge(b.dataset.belge, d));
  tikla('#formx', () => csv(`teklif-formu-${t.yil}-${t.id}`, [['Teklif formu', `Talep ${t.yil}/${t.id}`, t.konu, 'Yalnız ikinci sütundaki firma bilgilerini ve Birim fiyat / KDV sütunlarını doldurun'], ['Firma unvanı', ''], ['Vergi dairesi / no', ''], ['Adres', ''], ['Yetkili', ''], ['Telefon', ''], ['E-posta', ''], ['Teklif tarihi (GG.AA.YYYY)', ''], [], ['Sıra', 'Malzeme', 'Açıklama', 'Miktar', 'Ölçü', 'Birim fiyat (KDV hariç)', 'KDV %', 'Tutar'], ...d.kalemler.map((k, i) => [i + 1, k.ad, k.aciklama, k.miktar, k.birim, '', '', ''])]));
};

// Yazdırılabilir taslaklar (tarayıcıdan "PDF olarak kaydet").
function belgeHtml(tur, d) {
  const t = d.talep, bas = { form: 'FİYAT TEKLİF FORMU', tutanak: 'PİYASA FİYAT ARAŞTIRMASI TUTANAĞI (TASLAK)', maliyet: 'YAKLAŞIK MALİYET CETVELİ (TASLAK)', sartname: 'TEKNİK ŞARTNAME', onaybelgesi: 'ONAY BELGESİ (TASLAK)', muayene: 'MUAYENE VE KABUL KOMİSYONU TUTANAĞI (TASLAK)', luzum: 'İHTİYAÇ (LÜZUM) ONAYI (TASLAK)', davet: 'TEKLİF İSTEME (DAVET) YAZISI (TASLAK)', yasak: 'YASAKLILIK TEYİT TUTANAĞI (TASLAK)', sozlesme: 'MAL / HİZMET ALIMI SÖZLEŞMESİ (TASLAK)', siparis: 'SİPARİŞ YAZISI' }[tur];
  const secili = d.teklifler?.find(x => x.id === t.secilen) || (d.teklifler?.length === 1 ? d.teklifler[0] : null), bos = '........................';
  const fv = (x, k) => (x && x[k] ? e(x[k]) : bos), fbilgi = x => x ? `${e(x.unvan)}<br>Adres: ${fv(x, 'adres')}<br>Vergi dairesi / no: ${fv(x, 'vergi')}<br>Yetkili: ${fv(x, 'yetkili')} · Tel: ${fv(x, 'telefon')} · E-posta: ${fv(x, 'eposta')}` : bos;
  const ROL = { 'Harcama yetkilisi': ['harcama'], 'Harcama Yetkilisi': ['harcama'], 'İdare adına': ['harcama'], 'Gerçekleştirme görevlisi': ['gerceklestirme'], 'Gerçekleştirme Görevlisi': ['gerceklestirme'], 'Komisyon başkanı': ['komisyon_baskan'], 'Üye': ['komisyon_uye1', 'komisyon_uye2'], 'Piyasa fiyat araştırması görevlisi': ['fiyat1', 'fiyat2'], 'Görevli': ['fiyat1', 'fiyat2', 'fiyat3'] };
  const kisi = (rol, n = 0) => (ayar[(ROL[rol] || [])[n]] || '').trim();
  const adBlok = (rol, n = 0) => kisi(rol, n) ? `<b>${e(kisi(rol, n))}</b>` : `<b>${bos}</b>`;
  const imza = a => { const say = {}; return `<div class="imza">${a.map(x => { const n = say[x] = (say[x] ?? -1) + 1, ad = kisi(x, n); return `<div>${x}<br><br>${ad ? `<b>${e(ad)}</b>` : 'Ad Soyad / İmza'}</div>`; }).join('')}</div>`; };
  const kt = (ek, huc) => `<table><thead><tr><th>Sıra</th><th>Malzeme / hizmet</th><th>Miktar</th>${ek.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${d.kalemler.map((k, i) => `<tr><td>${i + 1}</td><td>${e(k.ad)}<br><small>${e(k.aciklama)}</small></td><td>${k.miktar === '' ? '' : num(k.miktar)} ${e(k.birim)}</td>${huc(k)}</tr>`).join('')}</tbody></table>`;
  let g = '', ozel = false;
  const baslikCase = s => String(s || '').toLocaleLowerCase('tr').replace(/(^|\s)(\S)/g, (m, x, y) => x + y.toLocaleUpperCase('tr'));
  const yazi = (muhatap, metin, kapanis, imza1, ek) => { ozel = true; return `<div class="yz-satir"><span>Sayı&nbsp;&nbsp;&nbsp;: ${bos}</span><span>${gun(new Date())}</span></div><div>Konu&nbsp;&nbsp;: ${e(baslikCase(t.konu))}</div><div class="yz-muhatap">${muhatap}</div><div class="yz-metin">${metin}<p>${kapanis}</p></div><div class="yz-imza">${imza1}</div>${ek}<div class="yz-alt">Talep no: ${t.yil}/${t.id}</div>`; };
  if (tur === 'form') g = `<p>Aşağıdaki alım için KDV hariç birim fiyat teklifinizi bildirmenizi rica ederiz.</p>${kt(['Birim fiyat (KDV hariç)', 'KDV %', 'Tutar'], () => '<td></td><td></td><td></td>')}<p>Toplam (KDV hariç): ........................ &nbsp; KDV: ........................ &nbsp; Genel toplam: ........................</p><p>Son teklif tarihi/saati: ........................<br>Teslim süresi: ........................<br>Teklif geçerlilik süresi: ........................<br>Firma unvanı: ........................<br>Vergi dairesi / no: ........................<br>Adres, telefon, e-posta: ........................</p>${t.sartname ? '<p>Ekteki teknik şartname teklifin ayrılmaz parçasıdır.</p>' : ''}${imza(['Firma yetkilisi (kaşe)'])}`;
  if (tur === 'sartname') g = `${t.sartname_durum === 'onaylandi' ? '' : '<p><b>TASLAK — henüz onaylanmadı</b></p>'}<pre>${e(t.sartname)}</pre>${imza(['Hazırlayan', 'Kontrol eden', 'Onaylayan'])}`;
  if (tur === 'onaybelgesi') g = `<p>İşin tanımı: ${e(t.konu)}<br>Gerekçe: ${e(t.gerekce)}<br>Alım usulü: ${USUL[t.usul]}<br>EKAP kayıt no: ${e(t.ekap_no) || bos}<br>Yaklaşık maliyet (KDV hariç): ${d.yaklasik ? para(d.yaklasik) : bos}<br>Avans ve fiyat farkı şartları: ${bos}<br>Piyasa fiyat araştırması görevlileri: ${[ayar.fiyat1, ayar.fiyat2, ayar.fiyat3].filter(Boolean).map(e).join(', ') || bos}<br>Muayene ve kabul görevlileri: ${[ayar.komisyon_baskan, ayar.komisyon_uye1, ayar.komisyon_uye2].filter(Boolean).map(e).join(', ') || bos}<br>Kullanılabilir ödenek: ${bos}<br>Bütçe tertibi: ${e(ayar.butce_tertip) || bos}<br>Görevlendirilen kişiler: ${bos}</p>${kt([], () => '')}<p style="text-align:center">OLUR</p>${imza(['Gerçekleştirme görevlisi', 'Harcama yetkilisi'])}`;
  if (tur === 'muayene') g = `<p>Yüklenici firma: ${secili ? e(secili.unvan) : bos}${secili?.vergi ? ' · Vergi no: ' + e(secili.vergi) : ''}<br>Fatura tarih / no: ${bos}<br>Teslim tarihi: ${bos}<br>DMO sipariş no: ${e(t.dmo_no) || '-'}</p>${kt(['Teslim edilen', 'Uygun / Uygun değil'], () => '<td></td><td></td>')}<p>Yapılan muayenede yukarıdaki mal / hizmetin ........................ olduğu görülmüştür.<br>Açıklama: ${bos}</p>${imza(['Komisyon başkanı', 'Üye', 'Üye'])}`;
  if (tur === 'luzum') g = yazi(`${e(ayar.kurum).toLocaleUpperCase('tr')} REKTÖRLÜĞÜNE<br>(Harcama Yetkilisine)`, `<p>Birimimizin aşağıda belirtilen ihtiyacı ${e(t.gerekce) || bos} gerekçesiyle zorunlu olup, söz konusu mal / hizmetin ilgili mevzuata göre (${USUL[t.usul] || bos}) temin edilmesi hususunda gereğini arz ederim.</p>${kt([], () => '')}<p>Tahmini bedel (KDV hariç): ${d.yaklasik ? para(d.yaklasik) : bos}<br>Kullanılabilir ödenek / bütçe tertibi: ${e(ayar.butce_tertip) || bos}<br>Talep eden birim: ${e(t.birim) || bos}</p>`, 'Gereğini arz ederim.', '<b>' + bos + '</b><br>Birim Yetkilisi', `<div style="text-align:center;margin-top:2em">OLUR<br>${gun(new Date())}<br><br>${adBlok('Harcama Yetkilisi')}<br>Harcama Yetkilisi</div>`);
  if (tur === 'davet') g = yazi(secili ? e(secili.unvan).toLocaleUpperCase('tr') + ' YETKİLİSİNE' : bos, `<p>Aşağıda cinsi ve miktarı belirtilen mal / hizmet için KDV hariç birim fiyat teklifinizin en geç <b>${bos}</b> tarih ve saatine kadar ${bos} adresine veya ${bos} e-posta adresine iletilmesini rica ederiz.</p>${kt(['Birim fiyat (KDV hariç)', 'Tutar'], () => '<td></td><td></td>')}<p>Teklif geçerlilik süresi: ${bos}<br>Teslim yeri ve süresi: ${bos}<br>Ödeme koşulları: ${bos}<br>Garanti süresi: ${bos}</p>${t.sartname ? '<p>Ekteki teknik şartname teklifin ayrılmaz parçasıdır.</p>' : ''}<p>Teklifinizle birlikte kamu ihalelerine katılmaktan yasaklı olmadığınıza dair beyanınızı da sunmanız gerekmektedir.</p>`, 'Bilgilerinizi ve gereğini rica ederim.', adBlok('Gerçekleştirme Görevlisi') + '<br>Gerçekleştirme Görevlisi', t.sartname ? '<div class="yz-ek">Ek: Teknik şartname</div>' : '');
  if (tur === 'yasak') { const l = d.teklifler || []; g = `<p>Aşağıda unvanı yazılı firma(lar) hakkında Kamu İhale Kurumu (EKAP) yasaklılar listesinde sorgulama yapılmış, ilgili tarihte kamu ihalelerine katılmaktan yasaklı olmadığı görülmüştür.</p>${tablo(['Firma', 'Vergi no', 'Sorgu tarihi', 'Sonuç'], (l.length ? l : [{}]).map(x => `<tr><td>${e(x.unvan) || bos}</td><td>${fv(x, 'vergi')}</td><td>${x.yasak_teyit ? gun(x.yasak_teyit) : bos}</td><td>Yasaklı değil</td></tr>`))}${imza(['Sorguyu yapan', 'Gerçekleştirme görevlisi'])}`; }
  if (tur === 'sozlesme') g = `<p><b>Madde 1 – Taraflar</b><br>İdare: ${e(ayar.kurum)} ${e(ayar.daire)}, adres: ${e(ayar.idare_adres) || bos}<br>Yüklenici: ${fbilgi(secili)}</p>
<p><b>Madde 2 – İşin adı, niteliği, türü ve miktarı</b><br>${e(t.konu)}</p>${kt(['Birim fiyat (KDV hariç)', 'Tutar'], k => { const f = secili?.fiyatlar?.[k.id]; return f ? `<td class="s">${para(f.birim_fiyat)}</td><td class="s">${para(f.birim_fiyat * k.miktar)}</td>` : '<td></td><td></td>'; })}
<p><b>Madde 3 – Sözleşme bedeli, türü ve süresi</b><br>Bedel (KDV hariç): ${secili ? para(secili.net) : bos} · Sözleşme türü: götürü bedel / birim fiyat (uygun olanı bırakın) · Süre: ${bos} ile ${bos} arası</p>
<p><b>Madde 4 – Ödeme yeri, şartları ve avans</b><br>${bos}</p><p><b>Madde 5 – Fiyat farkı</b><br>${bos}</p><p><b>Madde 6 – Vergi, resim, harç ve sigorta giderleri</b><br>Ulaşım, sigorta, vergi, resim ve harç giderlerinin bedele dahil olup olmadığı ve kimin ödeyeceği: ${bos}</p>
<p><b>Madde 7 – Montaj, işletmeye alma, eğitim, bakım-onarım ve yedek parça şartları</b><br>${bos}</p><p><b>Madde 8 – Kesin teminat</b><br>Miktarı ve iadesi: ${bos}</p><p><b>Madde 9 – Garanti süresi ve şartları</b><br>${bos}</p><p><b>Madde 10 – İşin yapılma yeri, teslim şekli ve şartları</b><br>${bos}</p>
<p><b>Madde 11 – Gecikme halinde alınacak cezalar</b><br>${bos}</p><p><b>Madde 12 – Mücbir sebepler, süre uzatımı, iş artışı ve eksilişi</b><br>${bos}</p><p><b>Madde 13 – Denetim, muayene ve kabul</b><br>${bos}</p><p><b>Madde 14 – Alt yüklenici</b><br>${bos}</p><p><b>Madde 15 – Sözleşmede değişiklik</b><br>${bos}</p><p><b>Madde 16 – Sözleşmenin feshi</b><br>${bos}</p><p><b>Madde 17 – Yüklenicinin personeline ilişkin sorumluluklar</b><br>${bos}</p><p><b>Madde 18 – Sözleşme ekleri</b><br>İhale / teklif dokümanı, teknik şartname ve teklif mektubu sözleşmenin ekidir.</p><p><b>Madde 19 – Anlaşmazlıkların çözümü</b><br>${bos}</p>
<p><small>Bu taslak, 4735 sayılı Kanun md. 7'deki zorunlu hususlara göre sıralanmıştır. Tip sözleşme / genel şartname hükümleri ve hukuk müşavirliği görüşüyle tamamlanmalıdır.</small></p>${imza(['İdare adına', 'Yüklenici adına'])}`;
  if (tur === 'siparis') g = yazi(secili ? e(secili.unvan).toLocaleUpperCase('tr') + ' YETKİLİSİNE' : bos, `<p>${secili?.tarih ? gun(secili.tarih) + ' tarihli teklifiniz' : 'Teklifiniz'} uyarınca aşağıda belirtilen mal / hizmetin siparişi verilmiştir.</p>${kt(['Birim fiyat (KDV hariç)', 'KDV %', 'Tutar (KDV hariç)'], k => { const f = secili?.fiyatlar?.[k.id]; return f ? `<td class="s">${para(f.birim_fiyat)}</td><td>${f.kdv}</td><td class="s">${para(Math.round(f.birim_fiyat * k.miktar))}</td>` : '<td></td><td></td><td></td>'; })}<p>Toplam (KDV hariç): <b>${secili ? para(secili.net) : bos}</b>, KDV dahil: <b>${secili ? para(secili.toplam) : bos}</b>.</p><p>Teslim yeri: ${e(t.birim) || bos}, ${e(ayar.kurum)}.<br>Teslim süresi: ${bos}<br>Garanti süresi: ${bos}</p><p>Fatura, ${e(ayar.kurum)} ${e(ayar.daire)} adına${ayar.idare_vergi ? ' (' + e(ayar.idare_vergi) + ')' : ''} düzenlenecek; muayene ve kabul işlemlerini takiben ödeme yapılacaktır.${secili?.iban ? ' Ödeme hesabı (IBAN): ' + e(secili.iban) + '.' : ''}${t.dmo_no ? ' DMO sipariş no: ' + e(t.dmo_no) + '.' : ''}</p><p>Firma bilgileri: ${fbilgi(secili)}</p>`, 'Gereğini rica ederim.', adBlok('Harcama Yetkilisi') + '<br>Harcama Yetkilisi', '');
  if (tur === 'tutanak' || tur === 'maliyet') {
    const l = d.teklifler;
    g = kt(l.map(x => e(x.unvan) + ' (birim fiyat)'), k => l.map(x => `<td class="s">${x.fiyatlar[k.id] ? para(x.fiyatlar[k.id].birim_fiyat) : '—'}</td>`).join(''));
    g += `<p>${l.map(x => `${e(x.unvan)}: ${para(x.net)} (KDV hariç)${x.tam ? '' : ' — eksik teklif'}`).join('<br>')}</p>`;
    if (tur === 'maliyet') g += `<p><b>Yaklaşık maliyet (KDV hariç): ${para(d.yaklasik)}</b><br>Yöntem: tüm kalemlere fiyat veren tekliflerin kalem bazında ortalaması.</p>${imza(['Görevli', 'Görevli', 'Görevli'])}`;
    else { const s = l.find(x => x.id === t.secilen); g += `<p>Uygun görülen: <b>${s ? e(s.unvan) + ' — ' + para(s.net) + ' (KDV hariç)' : '........................'}</b></p>${imza(['Piyasa fiyat araştırması görevlisi', 'Piyasa fiyat araştırması görevlisi', 'Harcama yetkilisi'])}`; }
  }
  const antet = `<p class="antet">T.C.<br>${e(ayar.kurum).toLocaleUpperCase('tr')}<br>${e(ayar.daire)}</p>`;
  if (ozel) return `<div class="belge yazi">${antet}${g}</div>`;
  return `<div class="belge">${antet}<p class="bas"><b>${bas}</b></p><p>Talep no: ${t.yil}/${t.id}<br>Konu: ${e(t.konu)}<br>Tarih: ${gun(new Date())}</p>${g}</div>`;
}
function belge(tur, d) {
  const t = d.talep;
  $('#ana').innerHTML = `<div class="yazdirma"><button id="geri" class="ikincil">← Geri</button><button id="yaz">Yazdır / PDF</button><button id="wordx" class="ikincil">Word olarak indir</button><button id="kopya" class="ikincil">Metni kopyala (EBYS)</button></div>${belgeHtml(tur, d)}`;
  tikla('#geri', () => t.id === '....' ? SAYFA.belgeler() : SAYFA.talep(t.id));
  tikla('#yaz', () => window.print());
  // Word'ün anlayacağı sade yapı: flex yerleşimleri tabloya çevrilir.
  const wordIcerik = () => {
    const k = document.querySelector('.belge').cloneNode(true), tb = (satir, hiza = '') => { const x = document.createElement('table'); x.setAttribute('width', '100%'); x.style.border = 'none'; x.innerHTML = `<tr>${satir.map(h => `<td style="border:none;${hiza}">${h}</td>`).join('')}</tr>`; return x; };
    k.querySelectorAll('.yz-satir').forEach(x => { const c = [...x.children].map(y => y.innerHTML); x.replaceWith(tb([c[0], c[1]], 'text-align:left')); });
    k.querySelectorAll('.imza').forEach(x => x.replaceWith(tb([...x.children].map(y => y.innerHTML), 'text-align:center')));
    k.querySelectorAll('.yz-imza').forEach(x => x.replaceWith(tb(['', x.innerHTML], 'text-align:center')));
    return k.innerHTML;
  };
  const wordCss = '@page{size:21cm 29.7cm;margin:2.5cm 2cm}body{font-family:"Times New Roman",serif;font-size:12pt;text-align:justify}table{border-collapse:collapse}th,td{border:1px solid #000;padding:3px;text-align:left}.antet,.bas{text-align:center}.yz-metin p{text-indent:1.25cm;margin:0 0 6pt}.yz-muhatap{text-align:center;margin:12pt 0}.yz-alt{font-size:9pt}';
  tikla('#wordx', () => {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${e(t.konu)}</title><style>${wordCss}</style></head><body>${wordIcerik()}</body></html>`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' })); a.download = `${tur}-${t.yil}-${t.id}.doc`.replace(/[^\w.\-]/g, '_'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  tikla('#kopya', async () => {
    const html = wordIcerik(), duz = document.querySelector('.belge').innerText;
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([duz], { type: 'text/plain' }) })]); bildir('Kopyalandı. EBYS\'de yapıştırın'); }
    catch { try { await navigator.clipboard.writeText(duz); bildir('Düz metin kopyalandı'); } catch { bildir('Kopyalanamadı; Word olarak indirin'); } }
  });
}

SAYFA.rapor = async () => {
  const l = await api('talepler');
  const yillar = [...new Set([new Date().getFullYear(), ...l.map(t => t.yil)])].sort((a, b) => b - a);
  $('#ana').innerHTML = `<h1>Rapor</h1><label style="max-width:160px">Talep yılı<select id="yil">${yillar.map(y => `<option>${y}</option>`).join('')}</select></label><div id="r"></div>`;
  const ciz = () => {
    const y = Number($('#yil').value), yl = l.filter(t => t.yil === y);
    const alim = yl.filter(t => ['siparis', 'kabul', 'tamamlandi'].includes(t.durum));
    const grup = (liste, anahtar) => Object.entries(liste.reduce((o, t) => { const g = o[anahtar(t)] ||= { n: 0, net: 0, toplam: 0 }; g.n++; g.net += t.net; g.toplam += t.toplam; return o; }, {})).sort((a, b) => b[1].toplam - a[1].toplam);
    const gt = (ad, a) => `<div class="kart"><h2>${ad} (sipariş ve sonrası)</h2>${tablo([ad, 'Adet', 'KDV hariç', 'KDV dahil'], grup(alim, a).map(([k, v]) => `<tr><td>${e(k)}</td><td>${v.n}</td><td class="s">${para(v.net)}</td><td class="s">${para(v.toplam)}</td></tr>`))}</div>`;
    const on = alim.filter(t => ['22d', '21f'].includes(t.usul)).reduce((a, t) => a + t.net, 0), tavan = Number(ayar.odenek) * 10;
    const ih = {};
    for (const t of yl.filter(t => t.durum !== 'red' && !t.birlesik)) for (const k of t.kalemler) { const a = JSON.stringify([t.birim, k.tur || 'Diğer', k.ad, k.birim]); ih[a] = (ih[a] || 0) + k.miktar; }
    const ihtiyac = Object.entries(ih).map(([a, m]) => [...JSON.parse(a), m]).sort((a, b) => a[0].localeCompare(b[0], 'tr') || a[2].localeCompare(b[2], 'tr'));
    $('#r').innerHTML = `<div class="kart"><h2>Birimlere göre ihtiyaçlar (reddedilenler hariç)</h2>${tablo(['Birim', 'Tür', 'Malzeme', 'Miktar'], ihtiyac.map(([b, tur, ad, olcu, m]) => `<tr><td>${e(b)}</td><td>${e(tur)}</td><td>${e(ad)}</td><td>${num(m)} ${e(olcu)}</td></tr>`))}<button class="ikincil yazdirma" id="ix">Excel (CSV) indir</button></div><div class="kart"><h2>%10 takibi (21/f + 22/d)</h2><p>Bu sistemde kayıtlı: <b>${para(on)}</b> (KDV hariç)</p>${tavan ? `<p>Ödeneğin %10'u: ${para(tavan)} · Kullanım: <b>%${(on / tavan * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</b></p>${on > tavan * 0.8 ? '<div class="uyari">%10 sınırının %80\'i aşıldı. Strateji birimiyle kontrol edin.</div>' : ''}` : '<div class="uyari">Ayarlar sayfasında yıllık ödeneği girin.</div>'}<small>Resmi hesap, kurumun tüm alımları ve ödenek türleri üzerinden yapılır; bu yalnız ön takiptir.</small></div>
    <div class="kart"><h2>Duruma göre talepler</h2>${tablo(['Durum', 'Adet'], grup(yl, t => DURUM[t.durum]).map(([k, v]) => `<tr><td>${k}</td><td>${v.n}</td></tr>`))}</div>${gt('Birim', t => t.birim)}${gt('Firma', t => t.firma)}${gt('Ay (talep tarihi)', t => new Date(t.tarih).toLocaleDateString('tr-TR', { month: 'long' }))}<button class="yazdirma" id="yaz">Yazdır / PDF</button>`;
    tikla('#yaz', () => window.print());
    tikla('#ix', () => csv(`ihtiyaclar-${y}`, [['Birim', 'Tür', 'Malzeme', 'Ölçü', 'Miktar'], ...ihtiyac]));
  };
  $('#yil').onchange = ciz; ciz();
};
SAYFA.firmalar = async () => {
  const l = await api('firmalar'), A = { unvan: 'Unvan', yetkili: 'Yetkili', telefon: 'Telefon', eposta: 'E-posta', adres: 'Adres', vergi: 'Vergi dairesi / no', iban: 'IBAN' };
  $('#ana').innerHTML = `<h1>Firmalar</h1><form class="kart" id="ff"><input type="hidden" name="id"><div class="izgara">${Object.entries(A).map(([k, v]) => alan(k, v, '', k === 'unvan' ? 'required' : '')).join('')}</div><button>Kaydet</button><button type="reset" class="ikincil" id="temiz">Yeni</button></form><div class="kart">${tablo(['Unvan', 'Yetkili', 'Telefon', 'E-posta', ''], l.map(f => `<tr><td>${e(f.unvan)}</td><td>${e(f.yetkili)}</td><td>${e(f.telefon)}</td><td>${e(f.eposta)}</td><td><button data-f="${f.id}" class="ikincil">Düzenle</button></td></tr>`))}</div>`;
  $('#temiz').onclick = () => $('#ff').elements.id.value = '';
  tikla('[data-f]', b => { const f = l.find(x => x.id == b.dataset.f); for (const k of ['id', ...Object.keys(A)]) $('#ff').elements[k].value = f[k]; window.scrollTo(0, 0); });
  $('#ff').onsubmit = dene(async () => { await api('firmalar', form($('#ff'))); bildir('Kaydedildi'); await SAYFA.firmalar(); });
};
SAYFA.kullanicilar = async () => {
  const l = await api('kullanicilar'), R = { birim: 'Birim (talep girer)', teknik: 'Teknik (şartname yazar)', satinalma: 'Satın alma yetkilisi' };
  $('#ana').innerHTML = `<h1>Kullanıcılar</h1><form class="kart" id="kf"><div class="izgara">${alan('ad', 'Ad soyad', '', 'required')}${alan('kadi', 'Kullanıcı adı', '', 'required')}<label>Birim<select name="birim" required>${birimSecenek()}</select></label><label>Rol<select name="rol">${secenek(R)}</select></label>${alan('parola', 'Geçici parola', '', 'type="password" minlength="8" required autocomplete="new-password"')}</div><button>Ekle</button></form><div class="kart">${tablo(['Ad', 'Kullanıcı adı', 'Birim', 'Rol', ''], l.map(k => `<tr><td>${e(k.ad)}</td><td>${e(k.kadi)}</td><td><select data-birim="${k.id}" aria-label="Birim">${birimSecenek(k.birim)}</select></td><td>${R[k.rol]}</td><td>${k.id === ben.id ? '' : `<button data-a="${k.id}" data-v="${k.aktif ? 0 : 1}" class="ikincil">${k.aktif ? 'Kapat' : 'Aç'}</button><button data-p="${k.id}" class="ikincil">Parola sıfırla</button>`}</td></tr>`))}</div>`;
  $('#kf').onsubmit = dene(async () => { await api('kullanicilar', form($('#kf'))); bildir('Eklendi'); await SAYFA.kullanicilar(); });
  $$('[data-birim]').forEach(x => x.onchange = dene(async () => { await api('kullanicilar/' + x.dataset.birim, { birim: x.value }); if (Number(x.dataset.birim) === ben.id) await basla(); bildir('Birim güncellendi'); }));
  tikla('[data-a]', async b => { await api('kullanicilar/' + b.dataset.a, { aktif: Number(b.dataset.v) }); await SAYFA.kullanicilar(); });
  tikla('[data-p]', async b => { const p = prompt('Yeni geçici parola (en az 8 karakter)'); if (p) { await api('kullanicilar/' + b.dataset.p, { parola: p }); bildir('Parola sıfırlandı'); } });
};
SAYFA.ayarlar = async () => {
  ayar = (await api('ben')).ayar;
  $('#ana').innerHTML = `<h1>Ayarlar</h1><form class="kart" id="af" style="max-width:520px">${alan('kurum', 'Kurum adı', ayar.kurum)}${alan('daire', 'Daire başkanlığı', ayar.daire)}${alan('limit_22d', '22/d limiti (her alım için, KDV hariç)', tlBicim(ayar.limit_22d), 'class="tl" inputmode="decimal"')}${alan('limit_donem', 'Limit dönemi', ayar.limit_donem)}<div class="uyari">2026 dönemi: büyükşehir dışı 340.391 ₺, büyükşehir 1.021.827 ₺. Her 1 Şubat'ta güncelleyin.</div>${alan('odenek', "İlgili yıllık ödenek — %10 takibi için", tlBicim(ayar.odenek), 'class="tl" inputmode="decimal"')}<h2>Belgelerde otomatik yazılacak bilgiler</h2><small>Boş bırakılan alanlar belgede nokta nokta kalır. İsim ve unvanı birlikte yazın (ör. Prof. Dr. Ad Soyad).</small>${alan('harcama', 'Harcama yetkilisi', ayar.harcama)}${alan('gerceklestirme', 'Gerçekleştirme görevlisi', ayar.gerceklestirme)}${alan('komisyon_baskan', 'Muayene kabul komisyonu başkanı', ayar.komisyon_baskan)}${alan('komisyon_uye1', 'Komisyon üyesi 1', ayar.komisyon_uye1)}${alan('komisyon_uye2', 'Komisyon üyesi 2', ayar.komisyon_uye2)}${alan('fiyat1', 'Piyasa fiyat araştırması / yaklaşık maliyet görevlisi 1', ayar.fiyat1)}${alan('fiyat2', 'Görevli 2', ayar.fiyat2)}${alan('fiyat3', 'Görevli 3', ayar.fiyat3)}${alan('butce_tertip', 'Bütçe tertibi (ör. 03.2.5.00 - 02)', ayar.butce_tertip)}${alan('idare_adres', 'İdare adresi', ayar.idare_adres)}${alan('idare_vergi', 'Fatura için vergi dairesi / no', ayar.idare_vergi)}<button>Kaydet</button></form>`;
  $('#af').onsubmit = dene(async () => { await api('ayar', form($('#af'))); ayar = (await api('ben')).ayar; bildir('Kaydedildi'); });
};
