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
  const ekap = M('ekap', 'EKAP kayıt numarası', 'Zorunlu', 'Alım EKAP’a kaydedilir; numara “Resmi sistem bilgileri”ne yazılır.', { oto: !!t.ekap_no });
  const yasak = M('yasak', 'Yasaklılık teyidi', 'Zorunlu', 'Seçilen firmanın Kurum yasaklılar listesinde olmadığı teyit edilir (22/d alımlarında).', { belge: 'yasak', oto: !!sec?.yasak_teyit });
  const davet = M('davet', 'Teklif isteme / davet yazısı', 'İsteğe bağlı', 'Duyuru veya davet yapılırsa teklif süresi en az 24 saat olmalıdır (Tebliğ md. 6).', { belge: 'davet' });
  const soz = M('sozlesme', 'Sözleşme veya sipariş yazısı', 'Duruma bağlı', 'Teslimi veya yapımı belli bir süre gerektiren alımlarda zorunlu; tek seferlik teslimde gerekmez (Tebliğ md. 4/5).', { belge: 'sozlesme', yukle: 'sozlesme', oto: ek('sozlesme') });
  const muayene = M('muayene', 'Muayene ve kabul tutanağı', 'Zorunlu', 'Teslim alınan mal / hizmet için komisyon tutanağı.', { belge: 'muayene', yukle: 'muayene', oto: ek('muayene') });
  const fatura = M('fatura', 'Fatura', 'Zorunlu', 'Faturayı yükleyin.', { yukle: 'fatura', oto: ek('fatura') });
  const tif = M('tif', 'Taşınır işlem fişi (TKYS)', 'Zorunlu', 'Numarayı “Resmi sistem bilgileri”ne yazın.', { oto: !!t.tif_no });
  const mys = M('mys', 'Ödeme emri (MYS)', 'Zorunlu', 'Numarayı “Resmi sistem bilgileri”ne yazın.', { oto: !!t.mys_no });
  const sonuc = M('sonuc', 'Alım sonucunun Kuruma bildirimi', 'Zorunlu', 'Alımın yapıldığı ayı izleyen ayın en geç 10. gününe kadar (Tebliğ md. 4/9).', {});
  if (t.usul === 'dmo') return [luzum, onay, M('dmo', 'DMO sipariş numarası', 'Zorunlu', 'Numarayı “Resmi sistem bilgileri”ne yazın.', { oto: !!t.dmo_no }), muayene, fatura, tif, mys];
  if (t.usul === 'ihale') return [luzum, ...sart, M('idari', 'İdari şartname', 'Zorunlu', 'İhale dokümanının parçası.', {}), maliyet('Zorunlu'), onay, M('ilan', 'İlan', 'Zorunlu', 'İhale usulüne göre ilan edilir.', {}), M('komisyon', 'İhale komisyonu onayı', 'Zorunlu', 'Komisyon üyelerinin görevlendirilmesi.', {}), M('karar', 'İhale kararı ve onayı', 'Zorunlu', 'Komisyon kararı ve ihale yetkilisi onayı.', {}), M('teminat', 'Kesin teminat', 'Duruma bağlı', 'İhale dokümanında isteniyorsa.', {}), soz, muayene, fatura, tif, mys];
  if (t.usul === '21f') return [luzum, ...sart, fiyat, maliyet('Zorunlu'), onay, ekap, davet, soz, muayene, fatura, tif, mys];
  return [luzum, ...sart, fiyat, maliyet('İsteğe bağlı'), onay, ekap, davet, yasak, soz, muayene, fatura, tif, mys, sonuc];
}

const talepSayfasi3 = SAYFA.talep;
SAYFA.talep = async id => {
  await talepSayfasi3(id);
  if (ben.rol !== 'satinalma') return;
  const d = await api('talepler/' + id), t = d.talep, elle = JSON.parse(t.dosya || '{}');
  if (t.birlesik) return;
  $('#ana').insertAdjacentHTML('beforeend', '<div class="kart" id="dkart"></div>');
  const ciz = () => {
    const l = dosyaMaddeleri(t, d), tamam = x => !!(x.oto || elle[x.id]);
    $('#dkart').innerHTML = `<h2>İhale dosyası kontrol listesi — ${USUL[t.usul]}</h2><p><b>${l.filter(tamam).length} / ${l.length}</b> madde tamam. Sistemde bulunan maddeler otomatik işaretlenir; imzalı belgeyi yüklediğinizde de işaretlenir.</p>
    ${tablo(['', 'Evrak', 'Durum', ''], l.map(x => `<tr><td><input type="checkbox" data-dm="${x.id}" ${tamam(x) ? 'checked' : ''} ${x.oto ? 'disabled' : ''} aria-label="${e(x.ad)}"></td><td><b>${e(x.ad)}</b><br><small>${e(x.z)} · ${e(x.not)}</small></td><td>${x.oto ? '<span class="etiket yesil">Sistemde var</span>' : elle[x.id] ? '<span class="etiket yesil">İşaretlendi</span>' : x.z === 'Zorunlu' ? '<span class="etiket sari">Eksik</span>' : '<span class="etiket">—</span>'}</td><td>${x.belge ? `<button class="ikincil" data-dt="${x.belge}">Taslak</button>` : ''}${x.yukle ? `<button class="ikincil" data-dy="${x.yukle}">Yükle</button>` : ''}</td></tr>`))}
    ${t.usul === 'ihale' ? '<small>İhale usulünde süreç EKAP üzerinden yürür; bu liste yalnız evrak takibi içindir.</small>' : ''}`;
    $$('[data-dm]').forEach(c => c.onchange = dene(async () => { await api(`talepler/${id}/dosya`, { madde: c.dataset.dm, yapildi: c.checked }); if (c.checked) elle[c.dataset.dm] = 1; else delete elle[c.dataset.dm]; ciz(); }));
    tikla('[data-dt]', b => belge(b.dataset.dt, d));
    tikla('[data-dy]', b => { const f = $('#ekf')?.elements.tur; if (f) { f.value = b.dataset.dy; f.onchange?.(); $('#ekf').scrollIntoView(); } });
  };
  ciz();
};

// ---------- Boş evrak şablonları (Belgeler sayfası) ----------
const belgelerSayfasi3 = SAYFA.belgeler;
SAYFA.belgeler = async () => {
  await belgelerSayfasi3();
  if (ben.rol !== 'satinalma') return;
  const S = { luzum: 'İhtiyaç (lüzum) onayı', tutanak: 'Piyasa fiyat araştırması tutanağı', maliyet: 'Yaklaşık maliyet cetveli', onaybelgesi: 'Onay belgesi', form: 'Fiyat teklif formu', davet: 'Teklif isteme (davet) yazısı', yasak: 'Yasaklılık teyit tutanağı', sozlesme: 'Sözleşme taslağı (4735 md. 7)', muayene: 'Muayene ve kabul tutanağı' };
  $('#ana').insertAdjacentHTML('beforeend', `<div class="kart"><h2>Boş evrak şablonları</h2><p>Yazdırıp elle doldurabilir veya PDF olarak kaydedebilirsiniz. Bir talebe ait dolu taslaklar için talebin içindeki “İhale dosyası kontrol listesi” kartını kullanın. İmzalı hâlini ilgili talebe veya buraya yükleyin.</p>${Object.entries(S).map(([k, v]) => `<button class="ikincil" data-bos="${k}">${e(v)}</button>`).join('')}</div>`);
  tikla('[data-bos]', b => belge(b.dataset.bos, { talep: { yil: '20..', id: '....', konu: '........................', gerekce: '', usul: '22d', birim: '', secilen: null, sartname: '', ekap_no: '', dmo_no: '' }, kalemler: [1, 2, 3].map(() => ({ ad: '........................', aciklama: '', miktar: '', birim: '' })), teklifler: [], yaklasik: 0 }));
};

basla().catch(() => girisEkrani());
