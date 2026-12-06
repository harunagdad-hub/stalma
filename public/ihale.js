'use strict';
// İhale / alım evrak seti: sözleşme inceleme (4735 md. 7) ve talep başına dosya kontrol listesi.
const uzanti = ad => String(ad).split('.').pop().toLowerCase();
const OKUNUR = ['docx', 'odt', 'txt'];
const KARAR = { '': 'Seçilmedi', var: 'Var', yok: 'Eksik', yok_gerekmez: 'Bu sözleşme için gerekmez' };

// ---------- Sözleşme inceleme ----------
const sozlesmeSayfasi = SAYFA.sozlesme;
SAYFA.sozlesme = async id => {
  await sozlesmeSayfasi(id);
  const [d, maddeler] = await Promise.all([api('sozlesmeler/' + id), api('sozlesme-maddeleri')]);
  const s = d.sozlesme, kayit = JSON.parse(s.kontrol || '{}'), okunur = d.ekler.filter(x => OKUNUR.includes(uzanti(x.ad)));
  const yil = Math.max(1 / 12, (new Date(s.bitis) - new Date(s.baslangic)) / 864e5 / 365.25);
  const toplam = s.bedel_donem === 'toplam' ? s.bedel : s.bedel_donem === 'aylik' ? s.bedel * 12 * yil : s.bedel * yil;
  const limit = Number(ayar.limit_22d || 0) * 100, uyari = [];
  if (!s.sozlesme_no) uyari.push('Sözleşme numarası girilmemiş.');
  if (!s.bedel) uyari.push('Sözleşme bedeli 0 görünüyor.');
  if (!s.kapsam) uyari.push('Kapsadığı cihazlar / hizmet kapsamı yazılmamış (md. 7-a: işin niteliği ve miktarı).');
  if (!s.ekap_no) uyari.push('EKAP kayıt numarası girilmemiş.');
  if (!d.ekler.some(x => x.tur === 'sozlesme')) uyari.push('Sözleşme dosyası (PDF / Word) yüklenmemiş.');
  if (limit && toplam > limit) uyari.push(`Sözleşmenin toplam bedeli (yaklaşık ${para(Math.round(toplam))}, KDV hariç) 22/d limitini (${para(limit)}) aşıyor. Alımın hangi usulle yapıldığını teyit edin.`);
  if (yil > 1.05) uyari.push('Sözleşme süresi 12 aydan uzun. Yıllara yaygın yüklenme için ödenek ve izin şartlarını teyit edin.');
  let tara = null, taranan = '';
  $('#ana').insertAdjacentHTML('beforeend', '<div class="kart" id="inc"></div>');
  const ciz = () => {
    const satir = maddeler.map(m => {
      const oto = tara?.okundu ? tara.bulunan[m.id] : null;
      return `<tr><td><b>md.7-${m.id}</b> ${e(m.ad)}</td><td>${oto === null ? '—' : oto ? '<span class="etiket yesil">Metinde geçiyor</span>' : '<span class="etiket sari">Bulunamadı</span>'}</td><td><select data-km="${m.id}" aria-label="${e(m.ad)}">${secenek(KARAR, kayit[m.id] || '')}</select></td></tr>`;
    }).join('');
    const eksik = maddeler.filter(m => kayit[m.id] === 'yok').length, bos = maddeler.filter(m => !kayit[m.id]).length;
    $('#inc').innerHTML = `<h2>Sözleşme inceleme (4735 sayılı Kanun md. 7)</h2>
    <div class="uyari">Bu bir ön kontrol listesidir, hukuki görüş yerine geçmez. Sistem yalnız Word (DOCX, ODT) ve TXT dosyalarının metnini tarayabilir; PDF ve resim dosyaları okunamaz, o zaman maddeleri kendiniz işaretleyin. “Metinde geçiyor” yalnız ilgili sözcüğün bulunduğunu gösterir, hükmün doğru olduğunu göstermez. 22/d alımlarında sözleşme zorunlu değildir; teslimi veya yapımı belli bir süre gerektiren alımlarda zorunludur (Doğrudan Temin Tebliği md. 4/5).</div>
    ${uyari.length ? `<h3>Kayıt kontrolü</h3><ul>${uyari.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : '<p><span class="etiket yesil">Kayıt bilgileri tam</span></p>'}
    <h3>Sözleşme metnini tara</h3>${okunur.length ? `<div class="izgara"><label>Dosya<select id="tdos">${okunur.map(x => `<option value="${x.id}" ${String(x.id) === String(taranan) ? 'selected' : ''}>${e(x.ad)}</option>`).join('')}</select></label><div><button id="tbtn">Metni tara</button></div></div>` : '<p>Taranabilir dosya yok. Yukarıdaki Belgeler bölümünden Word (DOCX/ODT) olarak yükleyin ya da maddeleri elle işaretleyin.</p>'}
    ${tara && !tara.okundu ? '<div class="uyari">Dosyadan metin okunamadı (eski .doc biçimi, şifreli veya boş olabilir). DOCX olarak kaydedip yükleyin ya da elle işaretleyin.</div>' : ''}
    ${tablo(['Zorunlu husus', 'Otomatik tarama', 'Sizin kararınız'], [satir, `<tr><td><b>md.4</b> İhale dokümanına (şartname, teklif) aykırı hüküm yok</td><td>—</td><td><select data-km="ihale_uyum" aria-label="İhale dokümanına uygunluk">${secenek(KARAR, kayit.ihale_uyum || '')}</select></td></tr>`])}
    <p><b>Eksik işaretlenen: ${eksik}</b> · Karar verilmemiş: ${bos}</p>`;
    tikla('#tbtn', async () => { taranan = $('#tdos').value; tara = await api(`genel/${taranan}/tara`); ciz(); });
    $$('[data-km]').forEach(x => x.onchange = dene(async () => { await api(`sozlesmeler/${id}/kontrol`, { madde: x.dataset.km, durum: x.value }); if (x.value) kayit[x.dataset.km] = x.value; else delete kayit[x.dataset.km]; ciz(); }));
  };
  ciz();
};

// ---------- İhale dosyası kontrol listesi (talep sayfası) ----------
function dosyaMaddeleri(t, d) {
  const ek = tur => d.ekler.some(x => x.tur === tur), sec = (d.teklifler || []).find(x => x.id === t.secilen);
  const M = (id, ad, z, not, o = {}) => ({ id, ad, z, not, ...o });
  const luzum = M('luzum', 'İhtiyaç (lüzum) onayı', 'Zorunlu', 'Birimin ihtiyaç yazısı ve harcama yetkilisinin ihtiyaç onayı.', { belge: 'luzum', yukle: 'luzum', oto: ek('luzum') });
  const sart = t.sartname_durum !== 'yok' ? [M('sartname', 'Teknik şartname (onaylı)', 'Zorunlu', 'Teknik personel yazar, satın alma yetkilisi onaylar.', { belge: 'sartname', yukle: 'sartname', oto: t.sartname_durum === 'onaylandi' })] : [];
  const fiyat = M('fiyat', 'Piyasa fiyat araştırması', 'Zorunlu', 'Harcama yetkilisinin görevlendirdiği kişilerce yapılır; belgeler onay belgesine eklenir (Doğrudan Temin Tebliği md. 4).', { belge: 'tutanak', yukle: 'fiyat', oto: ek('fiyat') || (d.teklifler || []).length > 0 });
  const maliyet = z => M('maliyet', 'Yaklaşık maliyet', z, z === 'Zorunlu' ? 'Hazırlanması gerekir.' : 'Doğrudan temin alımlarında idare gerekli görürse yapar.', { belge: 'maliyet', oto: d.yaklasik > 0 });
  const onay = M('onay', 'Onay belgesi', 'Zorunlu', 'Alımın konusu, miktarı, ödenek ve tertibi; harcama yetkilisi imzalar (Tebliğ md. 3/g).', { belge: 'onaybelgesi', yukle: 'onay', oto: ek('onay') });
  const ekap = M('ekap', 'EKAP kayıt numarası', 'Zorunlu', 'Alım EKAP’a kaydedilir; numara “Resmi sistem bilgileri”ne yazılır.', { no_alan: 'ekap_no', oto: !!t.ekap_no });
  const secim = M('secim', 'Firma seçimi (en uygun teklif)', 'Zorunlu', 'Teklifler sekmesinde firmaların fiyatlarını girip en uygun teklifi seçin.', { oto: !!t.secilen });
  const yasak = M('yasak', 'Yasaklılık teyidi', 'Zorunlu', 'Seçilen firmanın Kurum yasaklılar listesinde olmadığı teyit edilir (22/d alımlarında).', { belge: 'yasak', oto: !!sec?.yasak_teyit });
  const davet = M('davet', 'Teklif isteme / davet yazısı', 'İsteğe bağlı', 'Duyuru veya davet yapılırsa teklif süresi en az 24 saat olmalıdır (Tebliğ md. 6).', { belge: 'davet' });
  const siparis = M('siparis', 'Sipariş yazısı', 'Zorunlu', 'Seçilen firmaya gönderilir; firma bilgileri otomatik dolar.', { belge: 'siparis' });
  const soz = M('sozlesme', 'Sözleşme veya sipariş yazısı', 'Duruma bağlı', 'Teslimi veya yapımı belli bir süre gerektiren alımlarda zorunlu; tek seferlik teslimde gerekmez (Tebliğ md. 4/3). Sözleşme yapılırsa damga vergisi makbuzunu ödeme evrakına ekleyin.', { belge: 'sozlesme', yukle: 'sozlesme', oto: ek('sozlesme') });
  const muayene = M('muayene', 'Muayene ve kabul tutanağı', 'Zorunlu', 'Teslim alınan mal / hizmet için komisyon tutanağı.', { belge: 'muayene', yukle: 'muayene', oto: ek('muayene') });
  const fatura = M('fatura', 'Fatura', 'Zorunlu', 'Faturayı yükleyin.', { yukle: 'fatura', oto: ek('fatura') });
  const tif = M('tif', 'Taşınır işlem fişi (TKYS)', 'Zorunlu', 'Numarayı “Resmi sistem bilgileri”ne yazın.', { no_alan: 'tif_no', oto: !!t.tif_no });
  const mys = M('mys', 'Ödeme emri (MYS)', 'Zorunlu', 'Numarayı “Resmi sistem bilgileri”ne yazın.', { no_alan: 'mys_no', oto: !!t.mys_no });
  const vergi = M('vergi', 'Vergi borcu yoktur belgesi', 'Kurumunuza göre', 'Bazı üniversite harcama genelgelerinde belli tutarın üzerindeki ödemelerde istenir; kendi kurumunuzun genelgesine bakın.', {});
  const ekapsonuc = M('ekapsonuc', 'EKAP doğrudan temin sonuç belgesi', 'Kurumunuza göre', 'Bazı üniversitelerde ödeme emrine eklenmesi istenir (EKAP kaydı tamamlandıktan sonra alınır).', {});
  const sonuc = M('sonuc', 'Alım sonucunun Kuruma bildirimi', 'Zorunlu', 'Alımın yapıldığı ayı izleyen ayın en geç 10. gününe kadar (Tebliğ md. 4/9).', {});
  if (t.usul === 'dmo') return [luzum, onay, M('dmo', 'DMO sipariş numarası', 'Zorunlu', 'Numarayı “Resmi sistem bilgileri”ne yazın.', { no_alan: 'dmo_no', oto: !!t.dmo_no }), muayene, fatura, tif, mys];
  if (t.usul === 'ihale') return [luzum, ...sart, M('idari', 'İdari şartname', 'Zorunlu', 'İhale dokümanının parçası.', {}), maliyet('Zorunlu'), onay, M('ilan', 'İlan', 'Zorunlu', 'İhale usulüne göre ilan edilir.', {}), M('komisyon', 'İhale komisyonu onayı', 'Zorunlu', 'Komisyon üyelerinin görevlendirilmesi.', {}), M('karar', 'İhale kararı ve onayı', 'Zorunlu', 'Komisyon kararı ve ihale yetkilisi onayı.', {}), M('teminat', 'Kesin teminat', 'Duruma bağlı', 'İhale dokümanında isteniyorsa.', {}), soz, muayene, fatura, tif, mys];
  if (t.usul === '21f') return [luzum, ...sart, fiyat, maliyet('Zorunlu'), onay, ekap, davet, secim, siparis, soz, muayene, fatura, tif, mys];
  return [luzum, ...sart, fiyat, maliyet('İsteğe bağlı'), onay, ekap, davet, secim, yasak, siparis, soz, muayene, fatura, vergi, tif, mys, ekapsonuc, sonuc];
}


// ---------- Evrak sihirbazı: talepten ödemeye sıralı adımlar ----------
const FAZ = { luzum: '1. İhtiyaç', sartname: '2. Teknik şartname', idari: '2. Teknik şartname', fiyat: '3. Fiyat araştırması', maliyet: '3. Fiyat araştırması', onay: '4. Onay ve EKAP kaydı', ekap: '4. Onay ve EKAP kaydı', davet: '4. Onay ve EKAP kaydı', ilan: '4. Onay ve EKAP kaydı', komisyon: '4. Onay ve EKAP kaydı', secim: '5. Firma seçimi', yasak: '5. Firma seçimi', siparis: '6. Sipariş ve sözleşme', sozlesme: '6. Sipariş ve sözleşme', dmo: '6. Sipariş ve sözleşme', muayene: '7. Teslim ve kabul', fatura: '8. Ödeme', vergi: '8. Ödeme', tif: '8. Ödeme', mys: '8. Ödeme', ekapsonuc: '8. Ödeme', sonuc: '9. Sonuç bildirimi' };
function sihirbaz(l, tamam) {
  let faz = '';
  const sira = l.map((x, i) => { faz = FAZ[x.id] || faz; return { ...x, faz, no: i + 1 }; });
  const zorunlu = x => x.z === 'Zorunlu', bitti = sira.filter(x => zorunlu(x) && tamam(x)).length, toplam = sira.filter(zorunlu).length;
  const simdi = sira.find(x => !tamam(x) && zorunlu(x)), yuzde = toplam ? Math.round(bitti * 100 / toplam) : 100;
  const kart = simdi ? `<div class="sirada"><b>ŞİMDİ — ${simdi.no}. adım: ${e(simdi.ad)}</b><p>${e(simdi.not)}</p><p>${simdi.belge ? `<button data-dt="${simdi.belge}">Taslağı aç / yazdır</button>` : ''}${simdi.yukle ? `<button class="ikincil" data-dy="${simdi.yukle}">İmzalı belgeyi yükle</button>` : ''}${simdi.no_alan ? '' : simdi.oto ? '' : `<button class="ikincil" data-yap="${simdi.id}">Yaptım, sonraki adıma geç</button>`}</p>${simdi.no_alan ? `<p><label>${e(simdi.ad)}<input id="sno" data-alan="${simdi.no_alan}" autocomplete="off"></label> <button data-sno="1">Kaydet ve devam et</button></p>` : ''}</div>` : `<div class="sirada yesil"><b>Zorunlu tüm adımlar tamam.</b> İsteğe bağlı veya kurumunuza göre değişen maddeleri aşağıdan kontrol edin.</div>`;
  const gruplar = [...new Set(sira.map(x => x.faz))].map(f => `<div class="faz"><h3>${e(f)}</h3><ul class="adimliste">${sira.filter(x => x.faz === f).map(x => `<li class="${tamam(x) ? 'bitti' : simdi && x.id === simdi.id ? 'simdi' : ''}">${tamam(x) ? '✔' : simdi && x.id === simdi.id ? '▶' : '○'} ${x.no}. ${e(x.ad)}${zorunlu(x) ? '' : ' <small>(' + e(x.z) + ')</small>'}</li>`).join('')}</ul></div>`).join('');
  return `<h2>Evrak sihirbazı</h2><div class="ilerleme" role="progressbar" aria-valuenow="${yuzde}" aria-valuemin="0" aria-valuemax="100"><span style="width:${yuzde}%"></span></div><p><b>${bitti} / ${toplam}</b> zorunlu adım tamam (%${yuzde}).</p>${kart}${gruplar}`;
}

const talepSayfasi3 = SAYFA.talep;
SAYFA.talep = async id => {
  await talepSayfasi3(id);
  if (ben.rol !== 'satinalma') return;
  const d = await api('talepler/' + id), t = d.talep, elle = JSON.parse(t.dosya || '{}');
  if (t.birlesik) return;
  $('#ana').insertAdjacentHTML('beforeend', '<div class="kart" id="dkart"></div>');
  const ciz = () => {
    const l = dosyaMaddeleri(t, d), tamam = x => !!(x.oto || (!x.no_alan && elle[x.id])), sf = (d.teklifler || []).find(x => x.id === t.secilen), eksikF = sf ? ['adres', 'vergi', 'yetkili'].filter(k => !sf[k]) : [];
    const firmaUyari = eksikF.length ? `<div class="uyari">${e(sf.unvan)} için firma bilgisi eksik (${eksikF.map(k => ({ adres: 'adres', vergi: 'vergi dairesi/no', yetkili: 'yetkili' }[k])).join(', ')}). <a href="#firmalar">Firmalar</a> sayfasından tamamlayın; sipariş, sözleşme ve tutanaklara otomatik yazılır.</div>` : '';
    const ILERI = { onay: ['siparis', 'Siparişe geçir', ['siparis']], siparis: ['kabul', 'Muayene kabule geçir', ['muayene']], kabul: ['tamamlandi', 'Talebi tamamla', ['fatura', 'tif', 'mys']] }, ileri = ILERI[t.durum], hazir = ileri && ileri[2].every(k => { const x = l.find(y => y.id === k); return !x || tamam(x); });
    const asama = ileri ? `<div class="${hazir ? 'sirada' : 'uyari'}"><b>Talep aşaması: ${e(DURUM[t.durum])}.</b> Sayfanın üstündeki aşama çubuğu bu aşamaya göre ilerler; evrak adımlarını bitirdikçe aşamayı da ilerletin. ${hazir ? 'İlgili evraklar tamam görünüyor.' : 'İlgili evrakları tamamlayınca:'} <button data-asama="${ileri[0]}">${ileri[1]} →</button></div>` : '';
    $('#dkart').innerHTML = asama + sihirbaz(l, tamam) + `<details class="tum"><summary>Tüm evrak listesi (tablo ve kutucuklar) — ${USUL[t.usul]}</summary><h2>İhale dosyası kontrol listesi</h2>${firmaUyari}<p><button class="ikincil" data-ekapozet="1">EKAP giriş özeti</button><button class="ikincil" data-paket="1">Evrak paketini yazdır</button><button class="ikincil" data-ekappaket="1">Dosya arşivi (ZIP)</button></p><p><b>${l.filter(tamam).length} / ${l.length}</b> madde tamam. Sistemde bulunan maddeler otomatik işaretlenir; imzalı belgeyi yüklediğinizde de işaretlenir.</p>
    ${tablo(['', 'Evrak', 'Durum', ''], l.map(x => `<tr><td><input type="checkbox" data-dm="${x.id}" ${tamam(x) ? 'checked' : ''} ${x.oto ? 'disabled' : ''} aria-label="${e(x.ad)}"></td><td><b>${e(x.ad)}</b><br><small>${e(x.z)} · ${e(x.not)}</small></td><td>${x.oto ? '<span class="etiket yesil">Sistemde var</span>' : elle[x.id] ? '<span class="etiket yesil">İşaretlendi</span>' : x.z === 'Zorunlu' ? '<span class="etiket sari">Eksik</span>' : '<span class="etiket">—</span>'}</td><td>${x.belge ? `<button class="ikincil" data-dt="${x.belge}">Taslak</button>` : ''}${x.yukle ? `<button class="ikincil" data-dy="${x.yukle}">Yükle</button>` : ''}</td></tr>`))}
    ${t.usul === 'ihale' ? '<small>İhale usulünde süreç EKAP üzerinden yürür; bu liste yalnız evrak takibi içindir.</small>' : ''}</details>`;
    $$('[data-dm]').forEach(c => c.onchange = dene(async () => { await api(`talepler/${id}/dosya`, { madde: c.dataset.dm, yapildi: c.checked }); if (c.checked) elle[c.dataset.dm] = 1; else delete elle[c.dataset.dm]; ciz(); }));
    tikla('[data-sno]', async () => { const i = $('#sno'), v = i.value.trim(); if (!v) throw new Error('Numarayı yazın'); await api(`talepler/${id}/resmi`, { usul: t.usul, ekap_no: t.ekap_no || '', tif_no: t.tif_no || '', mys_no: t.mys_no || '', dmo_no: t.dmo_no || '', [i.dataset.alan]: v }); bildir('Kaydedildi'); SAYFA.talep(id); });
    tikla('[data-asama]', async b => { await api(`talepler/${id}/durum`, { durum: b.dataset.asama, not: '' }); bildir('Aşama ilerletildi'); SAYFA.talep(id); });
    tikla('[data-yap]', async b => { await api(`talepler/${id}/dosya`, { madde: b.dataset.yap, yapildi: true }); elle[b.dataset.yap] = 1; ciz(); });
    tikla('[data-ekapozet]', () => git('ekapozet/' + id));
    tikla('[data-paket]', () => git('paket/' + id));
    tikla('[data-ekappaket]', () => git('ekappaket/' + id));
    tikla('[data-dt]', b => belge(b.dataset.dt, d));
    tikla('[data-dy]', b => { const f = $('#ekf')?.elements.tur; if (f) { f.value = b.dataset.dy; f.onchange?.(); $('#ekf').scrollIntoView(); } });
  };
  ciz();
};

// ---------- Sözleşmeleri Excel / CSV'den toplu yükleme ----------
const TOPLU_BASLIK = ['Firma', 'Sözleşme konusu', 'Birim', 'Başlangıç (GG.AA.YYYY)', 'Bitiş (GG.AA.YYYY)', 'Bedel (KDV hariç)', 'Bedel dönemi (yıllık/aylık/toplam)', 'Sözleşme no', 'EKAP no', 'Kapsam (cihazlar)', 'Not'];
const TOPLU_ALAN = ['firma', 'konu', 'birim', 'baslangic', 'bitis', 'bedel', 'bedel_donem', 'sozlesme_no', 'ekap_no', 'kapsam', 'notu'];
function ayristir(metin, ham) {
  const ilk = metin.split('\n', 1)[0], ayrac = ilk.includes('\t') ? '\t' : (ilk.split(';').length >= ilk.split(',').length ? ';' : ',');
  const satirlar = []; let satir = [], alan = '', tirnak = false;
  for (let i = 0; i < metin.length; i++) {
    const c = metin[i];
    if (tirnak) { if (c === '"') { if (metin[i + 1] === '"') { alan += '"'; i++; } else tirnak = false; } else alan += c; }
    else if (c === '"') tirnak = true;
    else if (c === ayrac) { satir.push(alan); alan = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && metin[i + 1] === '\n') i++; satir.push(alan); alan = ''; if (satir.some(x => x.trim())) satirlar.push(satir); satir = []; }
    else alan += c;
  }
  satir.push(alan); if (satir.some(x => x.trim())) satirlar.push(satir);
  if (ham) return satirlar;
  if (satirlar[0] && /firma/i.test(satirlar[0][0]) && /konu/i.test(satirlar[0][1] || '')) satirlar.shift();
  return satirlar.map(r => Object.fromEntries(TOPLU_ALAN.map((a, i) => [a, (r[i] || '').trim()])));
}
const sozlesmelerSayfasi2 = SAYFA.sozlesmeler;
SAYFA.sozlesmeler = async () => {
  await sozlesmelerSayfasi2();
  $('#ana').insertAdjacentHTML('beforeend', `<details class="kart" id="tp"><summary>Excel / CSV'den toplu yükle</summary><p>Excel'de sütunları şu sırayla düzenleyin: <small>${TOPLU_BASLIK.map(e).join(' · ')}</small>. Sonra tabloyu kopyalayıp aşağıya yapıştırın ya da Excel'de <b>Farklı kaydet → CSV UTF-8</b> yapıp dosyayı seçin. Listede olmayan firmalar otomatik eklenir; aynı firma, konu ve başlangıç tarihli kayıtlar atlanır.</p><button class="ikincil" id="tsab">Boş Excel şablonu indir (CSV)</button><label>Excel'den yapıştır<textarea id="tmetin" rows="6"></textarea></label><label>veya CSV dosyası<input type="file" id="tdosyac" accept=".csv,.txt"></label><button id="tonizle">Önizle</button><div id="tsonuc"></div></details>`);
  tikla('#tsab', () => csv('sozlesme-sablon', [TOPLU_BASLIK, ['Örnek Bilişim Ltd. Şti.', 'Switch bakım sözleşmesi', 'Bilgi İşlem Daire Başkanlığı', '01.01.2026', '31.12.2026', '120000,00', 'yıllık', 'SOZ-2026/1', '', '48 adet switch', '']]));
  $('#tdosyac').onchange = dene(async () => { const f = $('#tdosyac').files[0]; if (f) $('#tmetin').value = new TextDecoder('utf-8').decode(await f.arrayBuffer()).replace(/^﻿/, ''); });
  const gonder = async onay => {
    const satirlar = ayristir($('#tmetin').value); if (!satirlar.length) throw new Error('Önce satırları yapıştırın veya dosya seçin');
    const r = await api('sozlesmeler/toplu', { satirlar, onay });
    $('#tsonuc').innerHTML = `<p><b>${r.hazir}</b> sözleşme ${r.kaydedildi ? 'kaydedildi' : 'yüklenmeye hazır'}${r.atlanan.length ? ` · zaten kayıtlı olduğu için atlanan satır: ${r.atlanan.join(', ')}` : ''}${r.yeniFirma.length ? `<br>Yeni eklenecek firmalar: ${r.yeniFirma.map(e).join('; ')}` : ''}</p>${r.hatalar.length ? `<div class="uyari">Hatalı satırlar düzeltilmeden yükleme yapılmaz:<ul>${r.hatalar.map(h => `<li>Satır ${h.satir}: ${e(h.mesaj)}</li>`).join('')}</ul></div>` : ''}${!r.kaydedildi && !r.hatalar.length && r.hazir ? '<button id="tyukle">İçe aktar</button>' : ''}`;
    tikla('#tyukle', async () => { await gonder(true); });
    if (r.kaydedildi) { bildir('Sözleşmeler yüklendi'); setTimeout(() => SAYFA.sozlesmeler(), 800); }
  };
  tikla('#tonizle', () => gonder(false));
};

// ---------- EKAP giriş özeti ----------
SAYFA.ekapozet = async id => {
  const [d, firmalar] = await Promise.all([api('talepler/' + id), api('firmalar')]), t = d.talep;
  const sec = (d.teklifler || []).find(x => x.id === t.secilen), f = firmalar.find(x => sec && x.id === sec.firma);
  const kopya = (ad, deger) => `<tr><td>${e(ad)}</td><td>${e(deger) || '<small>—</small>'}</td><td>${deger ? `<button class="ikincil" data-kp="${e(deger)}">Kopyala</button>` : ''}</td></tr>`;
  const tl = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
  $('#ana').innerHTML = `<h1>EKAP giriş özeti</h1><div class="uyari">EKAP'a kayıt elle yapılır. Yol: İdare ana sayfası → Doğrudan Temin → Doğrudan Temin Kayıt. Sıra: (1) Genel bilgiler (kapsam, madde, tür, “Duyuru yapılacak mı?”) — kaydedilince değiştirilemez; (2) kalemler (OKAS kodu seçilir); (3) sözleşme/alım tarihi; (4) “Sonuç Bilgilerini Gönder”. Gönderimden sonra 30 iş günü içinde “Doğrudan Temin Geri Al” ile düzeltilebilir. Belge yüklenmez (yalnız duyurulu alımda teknik şartname ZIP/RAR). EKAP'ın verdiği kayıt numarasını talepteki “Resmi sistem bilgileri”ne yazın.</div>
  <div class="kart"><h2>1. Genel bilgiler</h2>${tablo(['Alan', 'Değer', ''], [kopya('Kapsam', '4734 kapsamında'), kopya('Doğrudan temin maddesi', t.usul === '22d' ? '22/d' : USUL[t.usul]), kopya('Tür', 'Mal / Hizmet (alıma göre seçin)'), kopya('Duyuru yapılacak mı?', 'Hayır (duyurusuz) — duyuru yapıldıysa Evet')])}<p><small>OKAS kodu, menşei ve para birimi (₺) kalem girişinde EKAP'ta seçilir; bunlar programda tutulmaz.</small></p></div>
  <div class="kart"><h2>${t.yil}/${t.id} · ${e(t.konu)}</h2>${tablo(['Alan', 'Değer', ''], [kopya('İşin adı', t.konu), kopya('Alım usulü', USUL[t.usul]), kopya('Birim', t.birim), kopya('Gerekçe', t.gerekce), kopya('Yaklaşık maliyet (KDV hariç, ₺)', d.yaklasik ? tl(d.yaklasik) : ''), kopya('Seçilen firma', sec?.unvan || ''), kopya('Firma vergi dairesi / no', f?.vergi || ''), kopya('Sözleşme imzalanacak mı? / Tarih', 'Sözleşme yapılmadıysa “Alım tarihi” (fatura/sipariş tarihi), yapıldıysa “Sözleşme tarihi” girilir'), kopya('Sözleşme bedeli (KDV hariç, ₺)', sec ? tl(sec.net) : ''), kopya('Sözleşme bedeli (KDV dahil, ₺)', sec ? tl(sec.toplam) : ''), kopya('Yasaklılık teyit tarihi', sec?.yasak_teyit ? gun(sec.yasak_teyit) : ''), kopya('EKAP kayıt no', t.ekap_no)])}</div>
  <div class="kart"><h2>2. Kalemler (EKAP'ta: ad, menşei, miktar, birim, toplam fiyat, para birimi, istekli)</h2>${tablo(['Sıra', 'Malzeme / hizmet', 'Miktar', 'Ölçü', 'Birim fiyat (₺, KDV hariç)', 'KDV %', ''], d.kalemler.map((k, i) => { const fy = sec?.fiyatlar?.[k.id]; return `<tr><td>${i + 1}</td><td>${e(k.ad)}</td><td>${num(k.miktar)}</td><td>${e(k.birim)}</td><td class="s">${fy ? tl(fy.birim_fiyat) : '—'}</td><td>${fy ? fy.kdv : ''}</td><td><button class="ikincil" data-kp="${e(k.ad)}">Adı kopyala</button></td></tr>`; }))}<button class="ikincil" id="ekap-geri">← Talebe dön</button></div>`;
  tikla('[data-kp]', async b => { try { await navigator.clipboard.writeText(b.dataset.kp); bildir('Kopyalandı'); } catch { bildir('Kopyalanamadı; metni elle seçin'); } });
  tikla('#ekap-geri', () => git('talep/' + id));
};

// ---------- EKAP paketi: yüklenmiş imzalı belgeleri tek ZIP yapar ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (const b of u8) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipYap(dosyalar) {
  const enc = new TextEncoder(), parca = [], merkez = []; let ofs = 0;
  for (const f of dosyalar) {
    const ad = enc.encode(f.ad), crc = crc32(f.veri), n = f.veri.length, lh = new DataView(new ArrayBuffer(30)), ch = new DataView(new ArrayBuffer(46));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(14 - 2, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, ad.length, true);
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true); ch.setUint16(28, ad.length, true); ch.setUint32(42, ofs, true);
    parca.push(new Uint8Array(lh.buffer), ad, f.veri); merkez.push(new Uint8Array(ch.buffer), ad); ofs += 30 + ad.length + n;
  }
  const mb = merkez.reduce((a, x) => a + x.length, 0), son = new DataView(new ArrayBuffer(22));
  son.setUint32(0, 0x06054b50, true); son.setUint16(8, dosyalar.length, true); son.setUint16(10, dosyalar.length, true); son.setUint32(12, mb, true); son.setUint32(16, ofs, true);
  return new Blob([...parca, ...merkez, new Uint8Array(son.buffer)], { type: 'application/zip' });
}
const dosyaAdi = s => String(s).replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 100);

SAYFA.ekappaket = async id => {
  const [d, firmalar] = await Promise.all([api('talepler/' + id), api('firmalar')]), t = d.talep;
  const sec = (d.teklifler || []).find(x => x.id === t.secilen), f = firmalar.find(x => sec && x.id === sec.firma);
  const gruplar = [['luzum', 'İhtiyaç (lüzum) onayı'], ['onay', 'Onay belgesi (imzalı)'], ['fiyat', 'Piyasa fiyat araştırması belgeleri'], ['teklif', 'Firma teklifleri'], ...(t.sartname_durum !== 'yok' ? [['sartname', 'Teknik şartname']] : []), ['sozlesme', 'Sözleşme / sipariş']];
  const var_ = tur => d.ekler.filter(x => x.tur === tur);
  const tl = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
  const bilgi = [`TALEP: ${t.yil}/${t.id}`, `İşin adı: ${t.konu}`, `Alım usulü: ${USUL[t.usul]}`, `Birim: ${t.birim}`, `Yaklaşık maliyet (KDV hariç): ${d.yaklasik ? tl(d.yaklasik) : '-'}`, `Seçilen firma: ${sec?.unvan || '-'}`, `Vergi dairesi / no: ${f?.vergi || '-'}`, `Bedel (KDV hariç): ${sec ? tl(sec.net) : '-'}`, `Bedel (KDV dahil): ${sec ? tl(sec.toplam) : '-'}`, `Yasaklılık teyit tarihi: ${sec?.yasak_teyit || '-'}`, '', 'KALEMLER', ...d.kalemler.map((k, i) => { const fy = sec?.fiyatlar?.[k.id]; return `${i + 1}. ${k.ad} | ${k.miktar} ${k.birim} | birim fiyat: ${fy ? tl(fy.birim_fiyat) : '-'} | KDV %${fy ? fy.kdv : '-'}`; })].join('\r\n');
  $('#ana').innerHTML = `<h1>Dosya arşivi · ${t.yil}/${t.id}</h1><div class="uyari">Doğrudan temin kaydında EKAP'a belge yüklenmez; bu ZIP kurum dosyanızın arşivi/yedeğidir. Burada imzalı belgelerinizin eksiksiz olup olmadığına bakar, hepsini tek ZIP dosyası olarak indirirsiniz. Hangi belgelerin istendiğini EKAP ekranında ayrıca kontrol edin. Sistemde üretilen taslakları önce yazdırıp imzalayın, taranmış PDF'ini “Dosya ekleri”nden ilgili türle yükleyin.</div>
  <div class="kart">${tablo(['Belge', 'Durum', 'Dosyalar'], gruplar.map(([k, ad]) => { const l = var_(k); return `<tr><td>${e(ad)}</td><td>${l.length ? `<span class="etiket yesil">${l.length} dosya</span>` : '<span class="etiket sari">Yüklenmemiş</span>'}</td><td><small>${l.map(x => e(x.ad)).join('<br>')}</small></td></tr>`; }))}
  <button id="pkzip">Arşivi indir (ZIP)</button><button class="ikincil" id="pkdoldur">Taslakları yazdır</button><button class="ikincil" id="pkozet">EKAP giriş özeti</button><button class="ikincil" id="pkgeri2">← Talebe dön</button></div>`;
  tikla('#pkzip', async () => {
    const liste = [{ ad: '00-EKAP-giris-bilgileri.txt', veri: new TextEncoder().encode('﻿' + bilgi) }];
    let sira = 0;
    for (const [k, ad] of gruplar) for (const x of var_(k)) {
      const r = await fetch('/api/ek/' + x.id); if (!r.ok) throw new Error(x.ad + ' indirilemedi');
      liste.push({ ad: `${String(++sira).padStart(2, '0')}-${dosyaAdi(ad)}-${dosyaAdi(x.ad)}`, veri: new Uint8Array(await r.arrayBuffer()) });
    }
    if (liste.length === 1) throw new Error('Pakete girecek yüklenmiş belge yok. Önce imzalı belgeleri yükleyin.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(zipYap(liste)); a.download = `Dosya-arsivi-${t.yil}-${t.id}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    bildir(`${liste.length - 1} belge pakete eklendi`);
  });
  tikla('#pkdoldur', () => git('paket/' + id)); tikla('#pkozet', () => git('ekapozet/' + id)); tikla('#pkgeri2', () => git('talep/' + id));
};

// ---------- Firmadan gelen teklif formunu (CSV / XLSX) içe aktar ----------
const sadeTr = t => String(t ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').trim();
const htmlCoz = t => t.replace(/&#x([0-9a-f]+);/gi, (m, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (m, x) => String.fromCodePoint(Number(x))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
async function xlsxSatirlar(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(), dos = {};
  let p = u8.length - 22; while (p >= 0 && dv.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('Excel dosyası okunamadı');
  const n = dv.getUint16(p + 10, true); p = dv.getUint32(p + 16, true);
  for (let i = 0; i < n; i++) { const a = dv.getUint16(p + 28, true); dos[dec.decode(u8.subarray(p + 46, p + 46 + a))] = { yontem: dv.getUint16(p + 10, true), csz: dv.getUint32(p + 20, true), yer: dv.getUint32(p + 42, true) }; p += 46 + a + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true); }
  const oku = async ad => { const f = dos[ad]; if (!f) return null; const bas = f.yer + 30 + dv.getUint16(f.yer + 26, true) + dv.getUint16(f.yer + 28, true), ham = u8.subarray(bas, bas + f.csz); return f.yontem === 0 ? dec.decode(ham) : await new Response(new Blob([ham]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
  const ss = await oku('xl/sharedStrings.xml'), dizge = ss ? [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => htmlCoz([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''))) : [];
  const xml = await oku('xl/worksheets/sheet1.xml'); if (!xml) throw new Error('Excel çalışma sayfası bulunamadı');
  const satirlar = [];
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const s = [];
    for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /r="([A-Z]+)\d+"/.exec(c[1]); if (!ref) continue;
      const kol = [...ref[1]].reduce((x, ch) => x * 26 + ch.charCodeAt(0) - 64, 0) - 1, tip = /t="(\w+)"/.exec(c[1])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
      let deger = '';
      if (tip === 's') deger = dizge[Number(v)] ?? ''; else if (tip === 'inlineStr') deger = htmlCoz([...(c[2] || '').matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')); else if (v != null) deger = tip === 'str' ? htmlCoz(v) : String(Number(v)).replace('.', ',');
      s[kol] = deger;
    }
    satirlar.push(Array.from(s, x => x ?? ''));
  }
  return satirlar;
}
const serialTarih = v => { if (/^\d{5}(,\d+)?$/.test(v)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v.replace(',', '.'))) * 864e5); return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`; } return v; };
const sayiTr = v => { v = String(v ?? '').replace(/[₺\sTLtl]/g, ''); if (v === '') return null; const n = Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v); return Number.isFinite(n) ? n : NaN; };
function teklifCozumle(satirlar, d) {
  const bilgi = {}, esle = { 'firma unvani': 'unvan', 'vergi dairesi / no': 'vergi', 'adres': 'adres', 'yetkili': 'yetkili', 'telefon': 'telefon', 'e-posta': 'eposta', 'eposta': 'eposta' };
  let baslik = -1;
  satirlar.forEach((r, i) => { const k = sadeTr(r[0]); if (baslik < 0 && k === 'sira') baslik = i; else if (baslik < 0 && esle[k]) bilgi[esle[k]] = String(r[1] ?? '').trim(); else if (baslik < 0 && k.startsWith('teklif tarihi')) bilgi.tarih = serialTarih(String(r[1] ?? '').trim()); });
  if (baslik < 0) throw new Error('Bu dosya SAYS teklif formu gibi görünmüyor (“Sıra” başlıklı tablo bulunamadı). Formu Teklifler sekmesindeki “Teklif formu (Excel)” düğmesiyle indirin.');
  const uyarilar = [], fiyatlar = [];
  d.kalemler.forEach((k, i) => {
    const r = satirlar.slice(baslik + 1).find(x => Number(String(x[0]).replace(',', '.')) === i + 1);
    if (!r) { uyarilar.push(`${i + 1}. kalem dosyada yok: ${k.ad}`); return; }
    if (sadeTr(r[1]) !== sadeTr(k.ad)) uyarilar.push(`${i + 1}. kalemin adı değişmiş: “${r[1]}” ≠ “${k.ad}”`);
    const fiyat = sayiTr(r[5]), kdv = sayiTr(r[6]);
    if (fiyat === null) { uyarilar.push(`${i + 1}. kalem (${k.ad}) için fiyat yok`); return; }
    if (!(fiyat > 0)) { uyarilar.push(`${i + 1}. kalemde fiyat geçersiz`); return; }
    fiyatlar.push({ kalem: k.id, ad: k.ad, miktar: k.miktar, birim: k.birim, fiyat, kdv: kdv === null || Number.isNaN(kdv) ? 20 : kdv, kdvVarsayilan: kdv === null || Number.isNaN(kdv) });
  });
  if (!bilgi.unvan) uyarilar.push('Firma unvanı yazılmamış; kaydetmeden önce aşağıya yazın.');
  return { bilgi, fiyatlar, uyarilar };
}
function teklifIceAktarKart(id, d) {
  const alan = $('#tice');
  alan.innerHTML = `<h2>Firmadan gelen teklif formunu içe aktar</h2><p>Firmaya “Teklif formu (Excel)” dosyasını gönderin. Doldurup geri gönderince dosyayı (CSV veya XLSX) buraya yükleyin; firma bilgileri ve fiyatlar kendiliğinden okunur, onayınızla kaydedilir.</p><label>Doldurulmuş teklif formu<input type="file" id="tdosya" accept=".csv,.xlsx,.txt"></label><div id="tonizleme"></div>`;
  $('#tdosya').onchange = dene(async () => {
    const f = $('#tdosya').files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) throw new Error('Dosya 5 MB altında olmalı');
    const buf = await f.arrayBuffer();
    const satirlar = uzanti(f.name) === 'xlsx' ? await xlsxSatirlar(buf) : ayristir(new TextDecoder('utf-8').decode(buf).replace(/^﻿/, ''), true);
    const c = teklifCozumle(satirlar, d), b = c.bilgi;
    $('#tonizleme').innerHTML = `<h3>Okunan bilgiler</h3><div class="izgara">${[['unvan', 'Firma unvanı'], ['vergi', 'Vergi dairesi / no'], ['adres', 'Adres'], ['yetkili', 'Yetkili'], ['telefon', 'Telefon'], ['eposta', 'E-posta'], ['tarih', 'Teklif tarihi (GG.AA.YYYY)']].map(([k, ad]) => `<label>${ad}<input data-tb="${k}" value="${e(b[k] || '')}"></label>`).join('')}</div>
    ${tablo(['Kalem', 'Miktar', 'Birim fiyat (KDV hariç)', 'KDV %', 'Tutar (KDV hariç)'], c.fiyatlar.map(x => `<tr><td>${e(x.ad)}</td><td>${num(x.miktar)} ${e(x.birim)}</td><td class="s">${para(Math.round(x.fiyat * 100))}</td><td>${x.kdv}${x.kdvVarsayilan ? ' <small>(boş, 20 varsayıldı)</small>' : ''}</td><td class="s">${para(Math.round(x.fiyat * 100 * x.miktar))}</td></tr>`))}
    ${c.uyarilar.length ? `<div class="uyari"><ul>${c.uyarilar.map(x => `<li>${e(x)}</li>`).join('')}</ul></div>` : ''}${c.fiyatlar.length ? '<button id="tkaydet">Firmayı ve teklifi kaydet</button>' : ''}`;
    tikla('#tkaydet', async () => {
      const g = {}; $$('[data-tb]').forEach(x => g[x.dataset.tb] = x.value.trim());
      if (!g.unvan) throw new Error('Firma unvanı gerekli');
      const tarih = trTarihIst(g.tarih) || new Date().toISOString().slice(0, 10), liste = await api('firmalar'), vno = s => (String(s || '').match(/\d{10,11}/) || [''])[0];
      let fi = liste.find(x => (vno(g.vergi) && vno(x.vergi) === vno(g.vergi)) || sadeTr(x.unvan) === sadeTr(g.unvan));
      const yeni = { unvan: fi?.unvan || g.unvan }; for (const k of ['yetkili', 'telefon', 'eposta', 'adres', 'vergi']) yeni[k] = fi?.[k] || g[k] || '';
      await api('firmalar', { ...(fi ? { id: fi.id } : {}), ...yeni, iban: fi?.iban || '' });
      fi = (await api('firmalar')).find(x => sadeTr(x.unvan) === sadeTr(yeni.unvan));
      await api(`talepler/${id}/teklif`, { firma: fi.id, tarih, yasak_teyit: '', notu: 'Teklif formundan içe aktarıldı', fiyatlar: c.fiyatlar.map(x => ({ kalem: x.kalem, fiyat: x.fiyat, kdv: x.kdv })), dosya: { ad: f.name, veri: await dosyaOku(f) } });
      bildir(`${fi.unvan} teklifi kaydedildi`); SAYFA.talep(id);
    });
  });
}
const trTarihIst = v => { const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(String(v || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim()) ? v.trim() : ''; };

// ---------- Firmalara gönder (teklif isteme) ----------
async function gonderKart(id, d) {
  const t = d.talep, firmalar = await api('firmalar'), isaret = JSON.parse(t.dosya || '{}'), alan = $('#gkart');
  const son = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const kalemMetin = d.kalemler.slice(0, 15).map((k, i) => `${i + 1}. ${k.ad} – ${num(k.miktar)} ${k.birim}`).join('\n') + (d.kalemler.length > 15 ? `\n... (toplam ${d.kalemler.length} kalem, ayrıntı ekteki formdadır)` : '');
  const konu0 = `Teklif talebi – ${t.konu} (${t.yil}/${t.id})`;
  const govde0 = `Sayın {FIRMA},\n\n${ayar.kurum} ${ayar.daire} olarak aşağıdaki mal / hizmet için KDV hariç birim fiyat teklifinizi {TARIH} tarihine kadar iletmenizi rica ederiz.\n\nİş: ${t.konu}\nKalemler:\n${kalemMetin}\n\nEkteki teklif formunu (Excel) doldurup bu e-postayı yanıtlayarak gönderiniz. Formda firma unvanı, vergi dairesi / no, adres ve telefon bilgileri ile kalem fiyatları (KDV hariç, TL) yer almalıdır.\n\nSaygılarımızla,\n${ben.ad}\n${ayar.kurum} ${ayar.daire}`;
  const trTar = s => s ? s.split('-').reverse().join('.') : '';
  const tel = s => { const n = String(s || '').replace(/\D/g, ''); return n.startsWith('90') ? n : n.startsWith('0') ? '90' + n.slice(1) : n.length === 10 ? '90' + n : n; };
  alan.innerHTML = `<h2>Firmalara teklif isteme</h2>
  <div class="uyari">E-posta uygulamanız açılır, ekleri (Excel formu, şartname) siz eklersiniz; sistem dosya ekleyemez. Gerçek e-posta gönderimi ve alınan cevap sizin e-posta hesabınızdan yapılır. “Gönderildi” işaretini siz koyarsınız.</div>
  <div class="izgara"><label>Son teklif tarihi<input type="date" id="gson" value="${son}"></label><label>E-posta konusu<input id="gkonu" value="${e(konu0)}"></label></div>
  <label>E-posta metni ({FIRMA} ve {TARIH} otomatik dolar)<textarea id="ggovde" rows="10">${e(govde0)}</textarea></label>
  <p><button class="ikincil" id="gxls">1. Teklif formunu indir (Excel)</button>${t.sartname ? '<button class="ikincil" id="gsart">Şartname çıktısı</button>' : ''}</p>
  <div class="firmalar">${firmalar.map(f => `<div class="firmasatir"><label class="firmabas"><input type="checkbox" data-gf="${f.id}" aria-label="${e(f.unvan)}"> <b>${e(f.unvan)}</b></label><div><small>${e(f.eposta) || '<i>e-posta yok</i>'}${f.telefon ? ' · ' + e(f.telefon) : ''}</small> ${isaret['g' + f.id] ? `<span class="etiket yesil">Gönderildi ${gun(isaret['g' + f.id])}</span>` : '<span class="etiket">Gönderilmedi</span>'}</div><div class="firmadugme">${f.eposta ? `<button class="ikincil" data-gm="${f.id}">E-posta</button>` : ''}${tel(f.telefon).length >= 11 ? `<button class="ikincil" data-gw="${f.id}">WhatsApp</button>` : ''}<button class="ikincil" data-gy="${f.id}">Davet yazısı</button><button class="ikincil" data-gi="${f.id}">${isaret['g' + f.id] ? 'İşareti kaldır' : 'Gönderildi'}</button></div></div>`).join('')}</div>
  <p><button id="gtoplu">Seçilenlere tek e-posta (gizli alıcı)</button> <small>Alıcılar birbirini görmez (Bcc).</small></p>
  <details><summary>Listede olmayan firma ekle</summary><form id="gyeni" class="izgara">${['unvan', 'eposta', 'telefon', 'vergi', 'adres', 'yetkili'].map(k => `<label>${({ unvan: 'Unvan', eposta: 'E-posta', telefon: 'Telefon', vergi: 'Vergi dairesi / no', adres: 'Adres', yetkili: 'Yetkili' })[k]}<input name="${k}" ${k === 'unvan' ? 'required' : ''}></label>`).join('')}<div><button>Firmayı ekle</button></div></form></details>`;
  const metin = unvan => ({ konu: $('#gkonu').value, govde: $('#ggovde').value.replaceAll('{FIRMA}', unvan ? `${unvan} Yetkilisi` : 'Yetkili').replaceAll('{TARIH}', trTar($('#gson').value)) });
  const f_ = x => firmalar.find(f => f.id === Number(x));
  tikla('#gxls', () => csv(`teklif-formu-${t.yil}-${t.id}`, [['Teklif formu', `Talep ${t.yil}/${t.id}`, t.konu, 'Yalnız ikinci sütundaki firma bilgilerini ve Birim fiyat / KDV sütunlarını doldurun'], ['Firma unvanı', ''], ['Vergi dairesi / no', ''], ['Adres', ''], ['Yetkili', ''], ['Telefon', ''], ['E-posta', ''], ['Teklif tarihi (GG.AA.YYYY)', ''], [], ['Sıra', 'Malzeme', 'Açıklama', 'Miktar', 'Ölçü', 'Birim fiyat (KDV hariç)', 'KDV %', 'Tutar'], ...d.kalemler.map((k, i) => [i + 1, k.ad, k.aciklama, k.miktar, k.birim, '', '', ''])]));
  tikla('#gsart', () => belge('sartname', d));
  tikla('[data-gm]', b => { const f = f_(b.dataset.gm), m = metin(f.unvan); location.href = `mailto:${encodeURIComponent(f.eposta)}?subject=${encodeURIComponent(m.konu)}&body=${encodeURIComponent(m.govde)}`; });
  tikla('[data-gw]', b => { const f = f_(b.dataset.gw), m = metin(f.unvan); window.open(`https://wa.me/${tel(f.telefon)}?text=${encodeURIComponent(m.konu + '\n\n' + m.govde)}`, '_blank', 'noopener'); });
  tikla('[data-gy]', b => { const f = f_(b.dataset.gy); belge('davet', { ...d, talep: { ...t, secilen: null }, teklifler: [{ ...f }] }); });
  tikla('[data-gi]', async b => { const f = f_(b.dataset.gi); await api(`talepler/${id}/dosya`, { madde: 'g' + f.id, yapildi: !isaret['g' + f.id] }); SAYFA.talep(id); });
  tikla('#gtoplu', () => {
    const secili = $$('[data-gf]:checked').map(x => f_(x.dataset.gf)).filter(f => f.eposta); if (!secili.length) throw new Error('E-postası olan en az bir firma işaretleyin');
    const m = metin(''); location.href = `mailto:?bcc=${secili.map(f => encodeURIComponent(f.eposta)).join(',')}&subject=${encodeURIComponent(m.konu)}&body=${encodeURIComponent(m.govde)}`;
  });
  $('#gyeni').onsubmit = dene(async ev => { await api('firmalar', form($('#gyeni'))); bildir('Firma eklendi'); SAYFA.talep(id); });
}

// ---------- Yönetim ----------
SAYFA.denetim = async () => {
  const l = await api('denetim');
  $('#ana').innerHTML = `<h1>İşlem kayıtları</h1><p>Son ${l.length} işlem. Parolalar ve belge içerikleri kaydedilmez.</p><div class="kart">${tablo(['Zaman', 'Kişi', 'İşlem', 'Adres'], l.map(x => `<tr><td>${new Date(x.zaman).toLocaleString('tr-TR')}</td><td>${e(x.kim)}</td><td>${e(x.ne)}</td><td><small>${e(x.ip)}</small></td></tr>`))}</div>`;
};
SAYFA.yonetim = () => {
  const K = [['firmalar', 'Firmalar', 'Firma bilgileri, IBAN, vergi no'], ['kullanicilar', 'Kullanıcılar', 'Birim ve teknik personel hesapları'], ['rapor', 'Rapor', 'Birim, firma ve yıl bazında alımlar, %10 takibi'], ['fiyatlar', 'Fiyat geçmişi', 'Daha önce alınan ürünlerin fiyatları'], ['sablonlar', 'Şartname şablonları', 'Hazır şartname metinleri'], ['mevzuat', 'Mevzuat özeti', 'İhale usulleri, doğrudan temin ve pazarlık kuralları, güncel limitler, resmî kaynaklar'], ['denetim', 'İşlem kayıtları', 'Kim, ne zaman, ne yaptı (giriş, değişiklik, indirme)'], ['ayarlar', 'Ayarlar', 'Kurum adı, 22/d limiti, ödenek'], ['parola', 'Parolam', 'Parolamı değiştir']];
  $('#ana').innerHTML = `<h1>Yönetim</h1><div class="izgara">${K.map(([k, ad, ac]) => `<div class="kart"><h2>${ad}</h2><p>${ac}</p><button data-git="${k}">Aç</button></div>`).join('')}</div>`;
  tikla('[data-git]', b => git(b.dataset.git));
};

// ---------- Talep sayfası: sıradaki adım + sekmeler ----------
function siradaki(t, d) {
  const tk = d.teklifler || [], sec = tk.find(x => x.id === t.secilen);
  if (ben.rol === 'teknik') return t.sartname_durum === 'hazirlaniyor' ? ['Teknik şartnameyi bu sayfadaki “Teknik şartname” bölümüne yazın (isterseniz hazır şablon ekleyin) ve “İncelemeye gönder”e basın.', 'ozet'] : t.sartname_durum === 'incelemede' ? ['Şartnameniz satın alma yetkilisinde incelemede. Düzeltme istenirse burada not görürsünüz ve şartnameyi tekrar düzenlersiniz.', 'ozet'] : t.sartname_durum === 'onaylandi' ? ['Şartname onaylandı. Sizden başka işlem beklenmiyor.', 'ozet'] : null;
  if (ben.rol === 'birim') return ({
    gonderildi: ['Talebiniz satın almaya iletildi. Değerlendirilmesini bekleyin. Bir hata fark ederseniz “Düzenle” ile düzeltebilirsiniz.'],
    degerlendirme: ['Satın alma yetkilisi talebinizi değerlendiriyor. Sizden işlem beklenmiyor.'],
    sartname: ['Teknik personel şartname hazırlıyor. Sizden işlem beklenmiyor.'],
    teklif: ['Firmalardan teklif toplanıyor. Sizden işlem beklenmiyor.'],
    onay: ['Alım onay aşamasında. Sizden işlem beklenmiyor.'],
    siparis: ['Sipariş verildi. Mal / hizmet teslim edilince muayene kabul için birimden bir kişinin hazır bulunması gerekir; Bilgi İşlem sizi arayacaktır.'],
    kabul: ['Teslim alındı, muayene kabul işlemi yapılıyor. Garanti belgesi ve kullanım kılavuzu varsa Bilgi İşlem’e iletin.'],
    tamamlandi: ['Alım tamamlandı. Mal / hizmet için sorun yaşarsanız garanti süresi içinde Bilgi İşlem’e bildirin.'],
    iade: ['Talebiniz düzeltme için size iade edildi. “İşlem geçmişi”ndeki notu okuyun, “Düzenle” ile düzeltip yeniden gönderin.'],
    red: ['Talebiniz reddedildi. Nedenini “İşlem geçmişi”ndeki notta görebilirsiniz; gerekirse yeni talep açın.']
  })[t.durum]?.concat('ozet') || null;
  if (ben.rol !== 'satinalma' || t.birlesik) return null;
  switch (t.durum) {
    case 'gonderildi': return ['Talebi inceleyin: değerlendirmeye alın, iade edin ya da reddedin.', 'ozet'];
    case 'degerlendirme': return ['Teknik şartname gerekiyorsa ilgili personele atayın; gerekmiyorsa teklif toplamaya geçin.', 'ozet'];
    case 'sartname': return t.sartname_durum === 'incelemede' ? ['Şartname incelemeye gönderildi. Okuyup onaylayın ya da düzeltme için geri gönderin.', 'ozet'] : ['Teknik personelin şartnameyi hazırlamasını bekleyin.', 'ozet'];
    case 'teklif': return tk.length ? [`${tk.length} teklif girildi. Diğer teklifleri girin ya da karşılaştırıp onaya geçin.`, 'teklif'] : ['“Firmalara gönder” sekmesinden teklif formunu firmalara e-postayla gönderin, gelen formları Teklifler sekmesinden içe aktarın.', 'gonder'];
    case 'onay': return sec ? ['Onay belgesini imzalatıp Evrak sekmesinden yükleyin, EKAP kayıt numarasını girin. Sonra Evrak sihirbazındaki “Siparişe geçir” düğmesine basın.', 'evrak'] : ['Teklifleri karşılaştırıp firmayı seçin ve yasaklılık teyit tarihini girin.', 'teklif'];
    case 'siparis': return ['Sipariş yazısını firmaya gönderin. Mal teslim alınınca muayene kabule geçin.', 'evrak'];
    case 'kabul': return ['Muayene tutanağını ve faturayı yükleyin, TKYS / MYS numaralarını girip talebi tamamlayın.', 'evrak'];
    case 'tamamlandi': return [t.usul === '22d' ? 'Alım tamamlandı. Sonucu ayın 10’una kadar Kuruma bildirin ve evrakları arşivleyin.' : 'Alım tamamlandı.', 'evrak'];
  }
  return null;
}

const ADIMLAR = [['gonderildi', 'Gönderildi'], ['degerlendirme', 'Değerlendirme'], ['sartname', 'Şartname'], ['teklif', 'Teklif'], ['onay', 'Onay'], ['siparis', 'Sipariş'], ['kabul', 'Muayene kabul'], ['tamamlandi', 'Tamamlandı']];
function adimCubugu(t) {
  if (['iade', 'red', 'birlestirildi'].includes(t.durum)) return `<div class="adimlar"><span class="adim ozel">${e(DURUM[t.durum])}</span></div>`;
  const simdi = ADIMLAR.findIndex(x => x[0] === t.durum), sartnameYok = t.sartname_durum === 'yok';
  return `<div class="adimlar" aria-label="Talep aşamaları">${ADIMLAR.map(([k, ad], i) => `<span class="adim ${i < simdi || t.durum === 'tamamlandi' ? 'bitti' : i === simdi ? 'simdi' : ''} ${k === 'sartname' && sartnameYok && i < simdi ? 'atlandi' : ''}">${i + 1}. ${ad}</span>`).join('')}</div>`;
}
const SEKME = { ozet: 'Özet', gonder: 'Firmalara gönder', teklif: 'Teklifler', evrak: 'Evrak', gecmis: 'Geçmiş' };
let sonTalep = null, sonSekme = 'ozet';
const talepSayfasi4 = SAYFA.talep;
SAYFA.talep = async id => {
  await talepSayfasi4(id);
  if (ben.rol !== 'satinalma') {
    const d = await api('talepler/' + id), s = siradaki(d.talep, d), h1 = $('#ana').querySelector('h1');
    if (h1) h1.insertAdjacentHTML('afterend', adimCubugu(d.talep) + (s ? `<div class="kart sirada"><b>Sıradaki adım:</b> ${e(s[0])}</div>` : ''));
    return;
  }
  const d = await api('talepler/' + id), t = d.talep, ana = $('#ana'), h1 = ana.querySelector('h1');
  if (!h1 || t.birlesik) return;
  if (sonTalep !== String(id)) { sonTalep = String(id); sonSekme = 'ozet'; }
  const sekmeOf = el => {
    if (el.id === 'gkart') return 'gonder';
    if (['te', 'tice'].includes(el.id)) return 'teklif';
    if (['rf', 'ekf', 'gf', 'dkart'].includes(el.id)) return 'evrak';
    const b = el.querySelector('h2')?.textContent || '';
    if (/Teklif karşılaştırma|geçmiş alım/i.test(b)) return 'teklif';
    if (/İşlem geçmişi/.test(b)) return 'gecmis';
    if (/Resmi belge taslakları/.test(b)) return 'evrak';
    return 'ozet';
  };
  if (t.durum === 'teklif') { ana.insertAdjacentHTML('beforeend', '<div class="kart" id="tice"></div>'); teklifIceAktarKart(id, d); }
  ana.insertAdjacentHTML('beforeend', '<div class="kart" id="gkart"></div>'); await gonderKart(id, d);
  const parcalar = [...ana.children].filter(c => c !== h1 && !c.classList.contains('uyari'));
  parcalar.forEach(c => c.dataset.sekme = sekmeOf(c));
  { const dk = $('#dkart'), ilk = parcalar.find(c => c.dataset.sekme === 'evrak'); if (dk && ilk && dk !== ilk) ana.insertBefore(dk, ilk); } // evrak sihirbazı sekmenin en üstünde
  const s = siradaki(t, d);
  h1.insertAdjacentHTML('afterend', `${adimCubugu(t)}${s ? `<div class="kart sirada"><b>Sıradaki adım:</b> ${e(s[0])}${s[1] !== 'ozet' ? ` <button class="ikincil" data-sek="${s[1]}">${SEKME[s[1]]} sekmesine git →</button>` : ''}</div>` : ''}<div class="sekmeler">${Object.entries(SEKME).map(([k, v]) => `<button data-sek="${k}">${v}</button>`).join('')}</div>`);
  const goster = k => { sonSekme = k; parcalar.forEach(c => c.hidden = c.dataset.sekme !== k); $$('.sekmeler [data-sek]').forEach(b => b.classList.toggle('aktif', b.dataset.sek === k)); };
  tikla('[data-sek]', b => { goster(b.dataset.sek); window.scrollTo(0, 0); });
  goster(sonSekme);
};

// ---------- Yardım: rol bazlı adım adım kılavuz ----------
const KILAVUZ = {
  birim: ['Birim kullanıcısı', [
    ['Giriş', 'Parola', 'Verilen kullanıcı adı ve parolayla girin. İlk girişte parolanızı değiştirmeniz istenir.'],
    ['Yeni talep', 'Yeni talep', 'Yazılım veya Donanım seçin, katalogdan ihtiyacınız olan kalemleri işaretleyin (katalogda yoksa kendiniz yazın), miktarı ve gerekçeyi girin. Acil ise işaretleyin, sonra Gönder’e basın.'],
    ['Takip', 'Talepler', 'Talepleriniz listelenir. Bir talebe dokunun: sayfanın üstündeki adım çubuğu talebin hangi aşamada olduğunu, mavi kutu ise sizden bir işlem beklenip beklenmediğini söyler.'],
    ['Düzeltme', 'Talepler → talep → Düzenle', 'Talep “Birime iade” durumuna geçerse nedenini İşlem geçmişi’ndeki notta okuyun, Düzenle ile düzeltin ve yeniden gönderin. Gönderilmiş ama henüz değerlendirilmemiş talebi de düzenleyebilirsiniz.'],
    ['Ek dosya', 'Talep sayfası → Dosya ekleri', 'Teknik özellik yazısı, fotoğraf veya yazı gibi belgeleri talebe ekleyin. En çok 5 MB; PDF, Word, resim kabul edilir.'],
    ['Teslimat', 'Talep sayfası', 'Sipariş verildiğinde mavi kutu sizi bilgilendirir. Teslimde birimden bir kişi muayene kabulde hazır bulunur; garanti belgesini Bilgi İşlem’e iletin.']]],
  teknik: ['Teknik personel', [
    ['Giriş', 'Parola', 'Verilen kullanıcı adı ve parolayla girin. İlk girişte parolanızı değiştirin.'],
    ['Size atanan talepler', 'Ana ekran, Talepler', 'Yalnız size atanan talepler görünür. Ana ekrandaki “Sizi bekleyenler” kutusu şartname yazmanız gerekenleri listeler.'],
    ['Şartname yazma', 'Talepler → talep → Teknik şartname', 'Şartname alanına teknik özellikleri yazın. Hazır metin için Şablon ekle düğmesini kullanın. Markaya yönlendirme yapmayın; “eşdeğeri” ifadesini kullanın.'],
    ['İncelemeye gönderme', 'Talep sayfası', 'Yazınca “İncelemeye gönder”e basın. Satın alma yetkilisi onaylar ya da düzeltme notuyla geri gönderir; geri gelirse düzeltip yeniden gönderin.'],
    ['Şablonlar', 'Şablonlar', 'Sık kullandığınız şartname metinlerini buradan görebilirsiniz.']]],
  satinalma: ['Satın alma yetkilisi', [
    ['Yeni talepleri görün', 'Ana ekran', '“Sizi bekleyenler” kutusu değerlendirme, şartname inceleme, onay ve muayene bekleyenleri listeler. Aynı işi isteyen birden çok talep varsa Talepler listesinden birleştirin.'],
    ['Değerlendirme', 'Talepler → talep → Özet → Değerlendirme', 'Talebi inceleyin: Değerlendirmeye al, Birime iade et (not yazın) ya da Reddet. Katalog kalemlerinin TKYS kodlarını kontrol edin.'],
    ['Şartname', 'Özet → Teknik şartname', 'Şartname gerekiyorsa teknik personele atayın; gerekmiyorsa “Şartname gerekmiyor” deyin. Personel yazıp gönderince okuyup Onayla ya da düzeltmeye gönder.'],
    ['Firmalar', 'Yönetim → Firmalar', 'Teklif alacağınız firmaları ekleyin (unvan, vergi no, adres, yetkili, IBAN). Bilgiler sipariş, sözleşme ve tutanaklara kendiliğinden yazılır.'],
    ['Teklif isteme', 'Firmalara gönder sekmesi', 'Teklif toplama aşamasına geçin. Firmaları seçin, Excel formunu indirip e-postaya ekleyerek gönderin (E-posta düğmesi hazır metinle açar). Gönderince “Gönderildi”ye basın; davet yazısı gerekiyorsa firma satırından alın.'],
    ['Teklifleri girme', 'Teklifler sekmesi', 'Firma doldurup geri gönderince “Firmadan gelen teklif formunu içe aktar”a yükleyin ya da “Teklif gir” formunu elle doldurun. Yasaklılık teyit tarihini EKAP’tan bakıp yazın.'],
    ['Karşılaştırma ve seçim', 'Teklifler sekmesi', 'Yaklaşık maliyet, 22/d limiti ve en uygun teklif otomatik hesaplanır. Seçtiğiniz firma için Özet’ten Onay aşamasına geçin.'],
    ['Evrak', 'Evrak sekmesi → İhale dosyası kontrol listesi', 'Lüzum onayı, piyasa fiyat araştırması, yaklaşık maliyet ve onay belgesi için Taslak’ı yazdırıp imzalatın, imzalı halini Yükle ile ekleyin. Eksik evrak kırmızı/sarı etiketle görünür.'],
    ['EKAP', 'Evrak sekmesi → EKAP giriş özeti / Dosya arşivi', 'EKAP’a kaydı elle yapın; giriş özetindeki bilgileri kopyalayın, belgeler EKAP’a yüklenmez, ZIP arşivi dosyanız içindir. EKAP kayıt numarasını “Resmi sistem bilgileri”ne yazın.'],
    ['Sipariş', 'Özet → Değerlendirme → Siparişe geç', 'Sipariş yazısını Evrak sekmesinden alıp firmaya gönderin. Sipariş için EKAP kayıt numarası ve yasaklılık teyidi gerekir (DMO hariç).'],
    ['Teslim ve kapanış', 'Muayene kabul → Evrak sekmesi', 'Mal gelince Muayene kabula geçin; tutanağı ve faturayı yükleyin, TKYS fişi ve MYS ödeme emri numaralarını girin, talebi Tamamlandı yapın. Garanti bitişi için Garanti/lisans bölümünü doldurun.'],
    ['Sonuç bildirimi', 'Ana ekran', '22/d alımlarını ayın 10’una kadar Kuruma bildirmeyi unutmayın; ayın ilk günlerinde Ana ekranda hatırlatma çıkar.'],
    ['Bakım sözleşmeleri', 'Sözleşmeler', 'Sözleşmeleri girin (toplu Excel yükleme de var), bitişe 90 gün kala sarı, 30 günde kırmızı uyarı çıkar. Sözleşme içinde inceleme listesi ve yenileme talebi vardır.'],
    ['Diğer evrak', 'Evrak', 'Talebe bağlı olmayan yazı ve belgeleri yükleyin, boş evrak şablonlarını yazdırın.'],
    ['Raporlama ve yönetim', 'Yönetim', 'Rapor, fiyat geçmişi, kullanıcı ekleme, ayarlar (kurum adı, limitler) ve İşlem kayıtları (kim ne zaman ne yaptı) buradadır.']]]
};
SAYFA.yardim = () => {
  let rol = ben.rol;
  const ciz = () => {
    const [ad, adimlar] = KILAVUZ[rol];
    $('#ana').innerHTML = `<h1>Yardım — ${e(ad)} için adımlar</h1>${ben.rol === 'satinalma' ? `<div class="sekmeler">${Object.entries(KILAVUZ).map(([k, v]) => `<button data-rol="${k}" class="${k === rol ? 'aktif' : ''}">${e(v[0])}</button>`).join('')}</div><p><small>Diğer kullanıcılara ne anlatacağınızı görmek için rolü seçin.</small></p>` : ''}
    <ol class="kilavuz">${adimlar.map(([b, nerede, ac]) => `<li class="kart"><h2>${e(b)}</h2><p><span class="etiket">Nerede: ${e(nerede)}</span></p><p>${e(ac)}</p></li>`).join('')}</ol>`;
    tikla('[data-rol]', b => { rol = b.dataset.rol; ciz(); });
  };
  ciz();
};

// ---------- Ana ekran: "Sizi bekleyenler" ----------
const anaSayfa4 = SAYFA.ana;
SAYFA.ana = async () => {
  await anaSayfa4();
  const l = await api('talepler'), r = ben.rol;
  const kural = r === 'birim' ? [t => t.durum === 'iade', 'Düzeltme bekliyor']
    : r === 'teknik' ? [t => t.sartname_durum === 'hazirlaniyor', 'Şartname yazmanız gerekiyor']
    : [t => ['gonderildi', 'onay', 'kabul'].includes(t.durum) || (t.durum === 'sartname' && t.sartname_durum === 'incelemede'), null];
  const ne = t => kural[1] || ({ gonderildi: 'Değerlendirilmeli', onay: 'Onay belgesi / sipariş', kabul: 'Muayene kabul ve kapanış', sartname: 'Şartname incelemesi' })[t.durum];
  const bekleyen = l.filter(x => !x.birlesik && kural[0](x)).slice(0, 8);
  $('#ana').insertAdjacentHTML('afterbegin', `<div class="kart sirada"><h2>Sizi bekleyenler</h2>${bekleyen.length ? `<ul>${bekleyen.map(t => `<li><a href="#talep/${t.id}">${t.yil}/${t.id} · ${e(t.konu)}</a> — ${e(ne(t))}</li>`).join('')}</ul>` : '<p>Şu an sizden bir işlem beklenmiyor.</p>'}<button class="ikincil" data-git="yardim">Adım adım yardım</button></div>`);
  tikla('[data-git="yardim"]', () => git('yardim'));
};

// ---------- Ana ekran: sonuç bildirimi hatırlatması ----------
const anaSayfa3 = SAYFA.ana;
SAYFA.ana = async () => {
  await anaSayfa3();
  if (ben.rol !== 'satinalma') return;
  const bugun_ = new Date(), gunNo = bugun_.getDate();
  if (gunNo > 10) return;
  const oncekiAy = new Date(bugun_.getFullYear(), bugun_.getMonth() - 1, 1), l = (await api('talepler')).filter(t => t.usul === '22d' && ['siparis', 'kabul', 'tamamlandi'].includes(t.durum) && t.durum_tarih && new Date(t.durum_tarih).getFullYear() === oncekiAy.getFullYear() && new Date(t.durum_tarih).getMonth() === oncekiAy.getMonth());
  if (l.length) $('#ana').insertAdjacentHTML('afterbegin', `<div class="kart sirada"><b>Hatırlatma:</b> Ayın 10’una ${10 - gunNo} gün kaldı. Geçen ay işlem gören ${l.length} doğrudan temin (22/d) alımının sonucunun Kuruma bildirildiğini kontrol edin.</div>`);
};

// ---------- Evrak paketi (seçilen belgeleri arka arkaya yazdır) ----------
SAYFA.paket = async id => {
  const d = await api('talepler/' + id), t = d.talep;
  const PK = { luzum: 'İhtiyaç (lüzum) onayı', tutanak: 'Piyasa fiyat araştırması tutanağı', maliyet: 'Yaklaşık maliyet cetveli', onaybelgesi: 'Onay belgesi', sartname: 'Teknik şartname', davet: 'Teklif isteme (davet) yazısı', yasak: 'Yasaklılık teyit tutanağı', siparis: 'Sipariş yazısı', sozlesme: 'Sözleşme taslağı', muayene: 'Muayene ve kabul tutanağı' };
  const varsayilan = ['luzum', 'tutanak', 'maliyet', 'onaybelgesi', ...(t.sartname ? ['sartname'] : []), 'yasak', 'siparis'];
  $('#ana').innerHTML = `<div class="yazdirma"><h1>Evrak paketi · ${t.yil}/${t.id}</h1><div class="kart"><p>Yazdırılacak belgeleri seçin. Her belge ayrı sayfaya basılır. “Yazdır / PDF” ile tek PDF olarak kaydedebilirsiniz.</p>${Object.entries(PK).map(([k, v]) => `<label style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" data-pk="${k}" ${varsayilan.includes(k) ? 'checked' : ''} style="width:auto"> ${e(v)}</label>`).join('')}<button id="pkyaz">Yazdır / PDF</button><button class="ikincil" id="pkgeri">← Talebe dön</button></div></div><div id="pkicerik"></div>`;
  const ciz = () => { $('#pkicerik').innerHTML = $$('[data-pk]:checked').map(c => belgeHtml(c.dataset.pk, d)).join(''); };
  $$('[data-pk]').forEach(c => c.onchange = ciz); ciz();
  tikla('#pkyaz', () => window.print()); tikla('#pkgeri', () => git('talep/' + id));
};

// ---------- Boş evrak şablonları (Belgeler sayfası) ----------
const belgelerSayfasi3 = SAYFA.belgeler;
SAYFA.belgeler = async () => {
  await belgelerSayfasi3();
  if (ben.rol !== 'satinalma') return;
  const S = { luzum: 'İhtiyaç (lüzum) onayı', tutanak: 'Piyasa fiyat araştırması tutanağı', maliyet: 'Yaklaşık maliyet cetveli', onaybelgesi: 'Onay belgesi', form: 'Fiyat teklif formu', davet: 'Teklif isteme (davet) yazısı', yasak: 'Yasaklılık teyit tutanağı', siparis: 'Sipariş yazısı', sozlesme: 'Sözleşme taslağı (4735 md. 7)', muayene: 'Muayene ve kabul tutanağı' };
  $('#ana').insertAdjacentHTML('beforeend', `<div class="kart"><h2>Şartname şablonları</h2><p>Teknik şartnamelerde kullanılan hazır metinler.</p><button class="ikincil" data-git="sablonlar">Şablonları aç</button></div><div class="kart"><h2>Boş evrak şablonları</h2><p>Yazdırıp elle doldurabilir veya PDF olarak kaydedebilirsiniz. Bir talebe ait dolu taslaklar için talebin içindeki “İhale dosyası kontrol listesi” kartını kullanın. İmzalı hâlini ilgili talebe veya buraya yükleyin.</p>${Object.entries(S).map(([k, v]) => `<button class="ikincil" data-bos="${k}">${e(v)}</button>`).join('')}</div>`);
  tikla('[data-git]', b => git(b.dataset.git));
  tikla('[data-bos]', b => belge(b.dataset.bos, { talep: { yil: '20..', id: '....', konu: '........................', gerekce: '', usul: '22d', birim: '', secilen: null, sartname: '', ekap_no: '', dmo_no: '' }, kalemler: [1, 2, 3].map(() => ({ ad: '........................', aciklama: '', miktar: '', birim: '' })), teklifler: [], yaklasik: 0 }));
};


// ---------- Mevzuat özeti ----------
SAYFA.mevzuat = () => {
  const L = (u, a) => `<a href="${u}" target="_blank" rel="noopener">${a}</a>`;
  const usul = [
    ['Açık ihale', 'md. 19', 'Temel usul. Şartları taşıyan her istekli teklif verebilir. Danışmanlık hariç, kanunda ayrıca belirtilmedikçe uygulanır. EKAP üzerinden yapılır; ilan ve süreler md. 13’e göre.'],
    ['Belli istekliler arasında', 'md. 20', 'Özel uzmanlık / ileri teknoloji gerektiren işler ve yaklaşık maliyeti eşik değerin yarısını aşan yapım işleri. Ön yeterlik zorunlu; yalnız davet edilen adaylar teklif verir. Yeterli aday 5’ten, teklif 3’ten azsa ihale iptal edilir.'],
    ['Pazarlık usulü', 'md. 21 (a–f)', 'Yalnız sayılan hallerde: (a) açık / belli istekliler ihalesinde teklif gelmemesi, (b) beklenmeyen acil durum, (c) acil savunma / güvenlik, (d) Ar-Ge, (e) teknik ve mali özellikleri belirlenemeyen özgün iş, (f) eşik altı mal / hizmet alımı (yapım işi hariç). İlan: a, d, e’de gerekli; b, c, f’de gerekmez. İlansız ise en az 3 aday davet edilir. İki aşama: teknik görüşme, sonra yazılı nihai fiyat. b, c, f EKAP’tan yapılır.'],
    ['Doğrudan temin', 'md. 22 (a–g…)', 'İhale usulü değildir. (a) tek kişinin karşılayabildiği ihtiyaç, (b) özel hak, (c) uyum / standart için ilk alımın yapıldığı kişiden (toplam 3 yılı geçmeyen), (d) parasal limit altı alımlar, (e) taşınmaz alım / kiralama, (f) ilaç, aşı, tıbbi sarf, (g) milletlerarası tahkim avukatlık hizmeti. Ayrıntı için resmî metne bakın.']
  ];
  const kars = [
    ['İlan', 'Yok (isteğe bağlı duyuru)', '21/f’de yok; ≥3 aday davet', 'Zorunlu'],
    ['EKAP', 'Doğrudan temin kaydı + sonuç bildirimi', 'Elektronik (EKAP)', 'Elektronik (EKAP)'],
    ['Komisyon', 'Yok; görevli kişiler fiyat araştırır', 'İhale komisyonu', 'İhale komisyonu'],
    ['Yaklaşık maliyet', 'İdare gerekli görürse (mal / hizmet)', 'Yapılır', 'Yapılır'],
    ['Yasaklılık teyidi', 'Evet (22/d)', 'Kanun hükümlerine göre', 'Kanun hükümlerine göre'],
    ['Sözleşme', 'Süreli alım ve 22/c’de zorunlu', 'Yapılır', 'Yapılır']
  ];
  $('#ana').innerHTML = `<h1>Mevzuat özeti</h1><div class="uyari">Bu sayfa özettir; resmî metin değildir ve hukuki görüş yerine geçmez. Karar vermeden önce aşağıdaki resmî kaynaklardan güncel metni okuyun. Limitler her yıl ocakta yeniden belirlenir.</div>
  <div class="kart"><h2>2026 parasal sınırlar (01.02.2026 – 31.01.2027)</h2>${tablo(['Hüküm', 'Tutar (KDV hariç)'], [
    '<tr><td>22/d – büyükşehir belediyesi sınırları içindeki idareler</td><td class="s">1.021.827 ₺</td></tr>',
    '<tr><td>22/d – diğer idareler</td><td class="s">340.391 ₺</td></tr>',
    '<tr><td>21/f pazarlık usulü</td><td class="s">3.406.508 ₺</td></tr>'])}<p><small>Kaynak: Kamu İhale Tebliği (No: 2026/1), yürürlük 01.02.2026. Bu programdaki Ayarlar sayfasında kayıtlı 22/d limiti: <b>${para(Number(ayar.limit_22d || 0) * 100)}</b>. Erzincan büyükşehir olmadığı için “diğer idareler” değeri uygulanıyor görünüyor; kurumunuzun sınıfını teyit edin.</small></p></div>
  <div class="kart"><h2>Usullerin özeti (4734 sayılı Kanun)</h2>${tablo(['Usul', 'Madde', 'Ne zaman / nasıl'], usul.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`))}</div>
  <div class="kart"><h2>Doğrudan temin ve pazarlık usulü yan yana</h2>${tablo(['Konu', 'Doğrudan temin 22/d', 'Pazarlık 21/f', 'Açık ihale'], kars.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`))}<p><small>Pazarlık ve ihale satırlarındaki bazı hususlar (ör. komisyon, teminat, süreler) alıma göre değişir; ilgili uygulama yönetmeliğine bakın.</small></p></div>
  <div class="kart"><h2>22/d alımlarında dikkat edilecekler</h2><ul>
  <li><b>Onay belgesi:</b> alımın nevi, niteliği, miktarı, gerekirse yaklaşık maliyeti, ödeneği ve tertibi ile avans ve fiyat farkı şartlarını gösterir; harcama yetkilisi imzalar (Doğrudan Temin Tebliği md. 3/g, 4/2).</li>
  <li><b>Piyasa fiyat araştırması:</b> harcama yetkilisinin görevlendirdiği kişi(ler) yapar; ilan, teminat, komisyon ve yeterlik kuralları aranmaz; elektronik ortamda yapılabilir (md. 4/2-3).</li>
  <li><b>Yasaklılık teyidi:</b> 22/d alımlarında alınacak kişi EKAP yasaklılar listesinden kontrol edilir; listedeyse alım yapılmaz (md. 4/8).</li>
  <li><b>Sözleşme:</b> teslimi / yapımı belli bir süre gerektiren alımlarda ve 22/c alımlarında zorunludur; fiyat araştırmasıyla yapılan alımlarda teminat zorunlu değildir (md. 4/3, 4/5).</li>
  <li><b>Bölme yasağı:</b> limitin altında kalmak için aynı nitelikteki alım parçalara bölünmez.</li>
  <li><b>Yıllık %10 sınırı:</b> 21/f ve 22/d kapsamındaki alımların yıllık toplamı bütçe ödeneğinin %10’unu (Kamu İhale Kurulu uygun görmedikçe) aşamaz (Kanun md. 62/ı). Rapor sayfasındaki %10 takibi ön takip içindir.</li>
  <li><b>EKAP kaydı:</b> kayıt numarası EKAP’tan otomatik verilir; alım sonucu, alımın yapıldığı ayı izleyen ayın en geç 10. gününe kadar bildirilir (md. 4/9). Sonuç gönderildikten sonra 30 iş günü içinde “Geri Al” yapılabilir.</li>
  <li><b>Ödeme evrakı:</b> genelde fatura, onay belgesi, piyasa fiyat araştırma tutanağı, gerekliyse sözleşme, muayene-kabul tutanağı ve (mal alımlarında) taşınır işlem fişi eklenir. Ayrıntılar kurumunuzun harcama genelgesindedir.</li></ul></div>
  <div class="kart"><h2>Resmî kaynaklar</h2><ul>
  <li>${L('https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4734.pdf', '4734 sayılı Kamu İhale Kanunu (mevzuat.gov.tr)')}</li>
  <li>${L('https://resmigazete.gov.tr/eskiler/2023/07/20230711-10.htm', 'Doğrudan Temin Yöntemiyle Yapılacak Alımlara İlişkin Tebliğ (RG 11.07.2023)')}; konsolide metin: ${L('https://www.lexpera.com.tr/mevzuat/tebligler/dogrudan-temin-yontemiyle-yapilacak-alimlara-iliskin-teblig-1', 'Lexpera')}</li>
  <li>${L('https://www.lexpera.com.tr/resmi-gazete/metin/kamu-ihale-tebligi-no-2026-1-33145', 'Kamu İhale Tebliği No: 2026/1 (2026 eşik değerleri)')}</li>
  <li>${L('https://dsim.marmara.edu.tr/dosya/dsim/DogrudanTeminKullaniciKilavuzuv1.1%20(4)(1).pdf', 'EKAP Doğrudan Temin kullanıcı kılavuzu')}</li>
  <li>${L('https://ekapakademi.kik.gov.tr', 'EKAP Akademi (KİK eğitim ve kılavuzları)')}</li></ul><p><small>Özetin hazırlandığı tarih: Aralık 2026. Mevzuat değişebilir; son hâlini resmî kaynaktan doğrulayın.</small></p></div>
  <button class="ikincil" data-git="yonetim">← Yönetim</button>`;
  tikla('[data-git]', b => git(b.dataset.git));
};

basla().catch(() => girisEkrani());
