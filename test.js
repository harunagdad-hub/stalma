// Uçtan uca test:  node test.js
const assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sa-')), 't.db');
process.argv.push('--demo');
const { sunucu } = require('./server.js');
sunucu.listen(0, async () => {
  const U = `http://127.0.0.1:${sunucu.address().port}/api/`;
  const istek = async (c, yol, body, m) => {
    const r = await fetch(U + yol, { method: m || (body ? 'POST' : 'GET'), headers: { cookie: c || '', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
    return { s: r.status, j: await r.json(), c: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const ok = async (...a) => { const r = await istek(...a); assert.equal(r.s, 200, `${a[1]}: ${JSON.stringify(r.j)}`); return r; };
  const hata = async (kod, ...a) => { const r = await istek(...a); assert.equal(r.s, kod, `${a[1]} beklenen ${kod}: ${JSON.stringify(r.j)}`); };
  try {
    const giris = async k => (await ok('', 'giris', { kadi: k, parola: 'deneme1234' })).c;
    const S = await giris('satinalma'), B = await giris('birim'), T = await giris('teknik');
    await hata(401, '', 'talepler');
    const id = (await ok(B, 'talepler', { konu: 'Anahtar alımı', gerekce: 'Arıza', kalemler: [{ ad: 'Switch', miktar: 3, birim: 'Adet' }, { ad: 'Kablo', miktar: 2.5, birim: 'm' }] })).j.id;
    const D = `talepler/${id}`, durum = d => ok(S, D + '/durum', { durum: d });
    await hata(403, B, D + '/durum', { durum: 'degerlendirme' });
    await hata(403, B, 'firmalar');
    await hata(404, T, D);
    await durum('degerlendirme');
    const tk = (await ok(S, 'kullanicilar')).j.find(k => k.rol === 'teknik').id;
    await ok(S, D + '/ata', { teknik: tk });
    await hata(400, S, D + '/durum', { durum: 'teklif' });
    await ok(T, D + '/sartname', { islem: 'gonder', sartname: '24 port' });
    await hata(403, T, D + '/sartname', { islem: 'onayla' });
    await ok(S, D + '/sartname', { islem: 'onayla' });
    await durum('teklif');
    const k = (await ok(S, D)).j.kalemler, f = (await ok(S, 'firmalar')).j;
    const teklif = (firma, a, b) => ok(S, D + '/teklif', { firma, tarih: '2026-11-30', fiyatlar: [{ kalem: k[0].id, fiyat: a, kdv: 20 }, { kalem: k[1].id, fiyat: b, kdv: 10 }] });
    await teklif(f[0].id, 1000.10, 10); await teklif(f[1].id, 900, 12); await teklif(f[2].id, 1, '');
    const d = (await ok(S, D)).j, [a, b, c] = d.teklifler;
    assert.equal(a.net, 302530); assert.equal(a.kdvTutar, 60006 + 250); assert.equal(b.net, 273000);
    assert.equal(c.tam, false); assert.equal(d.enDusuk, b.id);
    assert.equal(d.yaklasik, Math.round(95005 * 3) + Math.round(1100 * 2.5));
    await hata(400, S, D + '/durum', { durum: 'onay' });
    await ok(S, D + '/sec', { teklif: b.id });
    await ok(S, 'ayar', { kurum: 'K', daire: 'D', limit_donem: 'x', limit_22d: 100, odenek: 0 });
    await hata(400, S, D + '/durum', { durum: 'onay' });
    await ok(S, 'ayar', { kurum: 'K', daire: 'D', limit_donem: 'x', limit_22d: 340391, odenek: 1000000 });
    await durum('onay');
    await hata(400, S, D + '/durum', { durum: 'siparis' });
    await ok(S, D + '/resmi', { usul: '22d', ekap_no: '26DT1' });
    await hata(400, S, D + '/durum', { durum: 'siparis' });
    await ok(S, D + '/sec', { teklif: b.id, yasak_teyit: '2026-11-30' });
    await durum('siparis'); await durum('kabul'); await durum('tamamlandi');
    const gizli = JSON.stringify([(await ok(B, D)).j, (await ok(B, 'talepler')).j, (await ok(T, D)).j]);
    for (const s of ['teklifler', 'yaklasik', 'ekap_no', 'Teklif kaydedildi', 'Örnek Bilişim']) assert(!gizli.includes(s), 'sızıntı: ' + s);
    await hata(400, B, D, { konu: 'x', gerekce: 'y', kalemler: [] }, 'PUT');

    // Ekler: tür bazlı yetki
    const veri = Buffer.from('%PDF-1.4 deneme').toString('base64');
    await ok(S, D + '/ek', { ad: 'teklif.pdf', tur: 'teklif', veri });
    await ok(B, D + '/ek', { ad: 'ihtiyaç.pdf', tur: 'talep', veri });
    await hata(403, B, D + '/ek', { ad: 'a.pdf', tur: 'fatura', veri });
    await hata(400, S, D + '/ek', { ad: 'a.html', tur: 'talep', veri });
    await ok(S, D + '/ek', { ad: 'buyuk.pdf', tur: 'talep', veri: Buffer.alloc(4 * 1024 * 1024, 1).toString('base64') });
    const ekler = (await ok(S, D)).j.ekler, teklifEki = ekler.find(x => x.tur === 'teklif').id, talepEki = ekler.find(x => x.ad === 'ihtiyaç.pdf').id;
    const indir = (c, i) => fetch(U + 'ek/' + i, { headers: { cookie: c } });
    assert.equal((await indir(B, teklifEki)).status, 404); assert.equal((await indir(T, teklifEki)).status, 404);
    assert.equal(await (await indir(B, talepEki)).text(), '%PDF-1.4 deneme');
    assert(!(await ok(B, D)).j.ekler.some(x => x.tur === 'teklif'));
    // Teklifle birlikte dosya ve Belgeler listesi
    const x1 = (await ok(B, 'talepler', { konu: 'Dosyalı', gerekce: 'g', kalemler: [{ ad: 'Fare', miktar: 1, birim: 'Adet' }] })).j.id, X = 'talepler/' + x1;
    await ok(S, X + '/durum', { durum: 'degerlendirme' }); await ok(S, X + '/durum', { durum: 'teklif' });
    const kx = (await ok(S, X)).j.kalemler[0].id, tk1 = d => ({ firma: f[1].id, tarih: '2026-11-30', fiyatlar: [{ kalem: kx, fiyat: 5, kdv: 20 }], dosya: d });
    await hata(400, S, X + '/teklif', tk1({ ad: 'a.exe', veri }));
    assert.equal((await ok(S, X)).j.teklifler.length, 0);
    await ok(S, X + '/teklif', tk1({ ad: 'firma-teklif.pdf', veri: Buffer.alloc(2e6, 1).toString('base64') }));
    assert.equal((await ok(S, X)).j.ekler[0].unvan, f[1].unvan);
    assert((await ok(S, 'belgeler')).j.some(z => z.ad === 'firma-teklif.pdf' && z.unvan === f[1].unvan));
    await hata(403, B, 'belgeler'); await hata(403, T, 'belgeler');
    assert.equal((await ok(B, X)).j.ekler.length, 0);
    // Fiyat geçmişi, garanti, DMO no
    assert((await ok(S, 'fiyatlar')).j.length === 2); await hata(403, B, 'fiyatlar');
    await ok(S, D + '/garanti', { aciklama: 'Switch garantisi', bitis: '2027-01-01' }); assert.equal((await ok(S, 'garantiler')).j.length, 1);
    await ok(S, D + '/resmi', { usul: '22d', ekap_no: '26DT1', dmo_no: 'DMO-7' }); assert.equal((await ok(S, D)).j.talep.dmo_no, 'DMO-7');
    // Şablon ve şartname gerekmiyor
    assert((await ok(T, 'sablonlar')).j.length >= 6); await hata(403, B, 'sablonlar');
    const yeni = async n => (await ok(B, 'talepler', { konu: 'T' + n, gerekce: 'g', kalemler: [{ ad: 'Toner', miktar: n, birim: 'Adet', tur: 'Donanım' }] })).j.id;
    const a1 = await yeni(2), a2 = await yeni(3);
    await ok(S, `talepler/${a1}/durum`, { durum: 'degerlendirme' });
    await ok(S, `talepler/${a1}/ata`, { teknik: tk });
    await hata(400, T, `talepler/${a1}/sartname`, { islem: 'gonder', sartname: 'en az ____ GB' });
    await hata(400, S, 'birlestir', { konu: 'x', idler: [a1, a2] });
    await ok(S, `talepler/${a1}/sartname`, { islem: 'gerekmiyor' });
    await hata(403, B, 'birlestir', { konu: 'x', idler: [a1, a2] });
    const m = (await ok(S, 'birlestir', { konu: 'Toplu toner', idler: [a1, a2] })).j.id;
    assert.equal((await ok(S, 'talepler/' + m)).j.kalemler[0].miktar, 5);
    assert.equal((await ok(B, 'talepler/' + a1)).j.bagli.durum, 'degerlendirme');
    await hata(400, S, `talepler/${m}/durum`, { durum: 'iade', not: 'x' });
    await ok(S, `talepler/${m}/durum`, { durum: 'red', not: 'iptal' });
    assert.equal((await ok(S, 'talepler/' + a2)).j.talep.durum, 'degerlendirme');
    // E-posta: yerel sahte SMTP sunucusu
    const gelen = [];
    const smtp = require('node:net').createServer(c => { let veriModu = false, ara = ''; c.write('220 ok\r\n'); c.on('data', d => { ara += d; let i; while ((i = ara.indexOf('\r\n')) >= 0) { const l = ara.slice(0, i); ara = ara.slice(i + 2); gelen.push(l); if (veriModu) { if (l === '.') { veriModu = false; c.write('250 ok\r\n'); } } else if (l === 'DATA') { veriModu = true; c.write('354 go\r\n'); } else if (!l.startsWith('QUIT')) c.write(l.startsWith('EHLO') ? '250-x\r\n250 ok\r\n' : '250 ok\r\n'); } }); });
    await new Promise(r => smtp.listen(0, '127.0.0.1', r));
    Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.address().port), SMTP_SIFRESIZ: '1', SMTP_GONDEREN: 'says@ornek.test' });
    const bk = (await ok(S, 'kullanicilar')).j.find(x => x.rol === 'birim').id;
    await hata(400, S, 'kullanicilar/' + bk, { eposta: 'a@b.com\r\nBcc: x@y.com' });
    await ok(S, 'kullanicilar/' + bk, { eposta: 'birim@ornek.test' });
    await ok(S, `talepler/${a2}/durum`, { durum: 'teklif' });
    await new Promise(r => setTimeout(r, 500));
    assert(gelen.includes('RCPT TO:<birim@ornek.test>') && gelen.includes('.'), gelen.join('\n'));
    delete process.env.SMTP_HOST; smtp.close();

    // Sözleşmeler, arıza, genel evrak, yenileme
    const sozB = { firma: f[0].id, konu: 'Switch bakımı', kapsam: 'Kampüs switchleri', birim: 'Bilgi İşlem Daire Başkanlığı', baslangic: '2026-01-01', bitis: '2026-12-31', bedel: 1200.5, bedel_donem: 'aylik', sozlesme_no: 'S-1' };
    await hata(403, B, 'sozlesmeler'); await hata(403, T, 'sozlesmeler'); await hata(403, B, 'sozlesmeler', sozB);
    await hata(400, S, 'sozlesmeler', { ...sozB, bitis: '2025-01-01' }); await hata(400, S, 'sozlesmeler', { ...sozB, firma: 9999 });
    const sid = (await ok(S, 'sozlesmeler', sozB)).j.id;
    assert.equal((await ok(S, 'sozlesmeler')).j[0].yillik, 120050 * 12);
    await ok(S, 'sozlesmeler', { ...sozB, id: sid, bedel_donem: 'toplam', bedel: 5000 });
    assert.equal((await ok(S, 'sozlesmeler')).j[0].yillik, 500000);
    await ok(S, `sozlesmeler/${sid}/ariza`, { bildirim: '2026-03-01', aciklama: 'Port arızası' });
    const aid = (await ok(S, 'sozlesmeler/' + sid)).j.arizalar[0].id;
    await hata(400, S, 'ariza/' + aid, { mudahale: '2026-02-01' });
    await ok(S, 'ariza/' + aid, { mudahale: '2026-03-03', yapilan: 'Değişti' });
    assert.equal((await ok(S, 'sozlesmeler/' + sid)).j.arizalar[0].mudahale, '2026-03-03');
    await hata(400, S, 'genel', { ad: 'x.exe', tur: 'genel', veri }); await hata(404, S, 'genel', { ad: 'x.pdf', tur: 'genel', sozlesme: 9999, veri });
    await hata(403, B, 'genel', { ad: 'x.pdf', tur: 'genel', veri });
    await ok(S, 'genel', { ad: 'sozlesme.pdf', tur: 'sozlesme', sozlesme: sid, veri }); await ok(S, 'genel', { ad: 'yazi.pdf', tur: 'genel', veri });
    const gl = (await ok(S, 'genel')).j; assert.equal(gl.length, 2);
    assert.equal((await fetch(U + 'genel/' + gl[0].id, { headers: { cookie: S } })).status, 200);
    assert.equal((await fetch(U + 'genel/' + gl[0].id, { headers: { cookie: B } })).status, 403);
    assert.equal((await ok(S, 'sozlesmeler/' + sid)).j.ekler.length, 1);
    const yt = (await ok(S, `sozlesmeler/${sid}/yenile`, {})).j.id;
    await hata(400, S, `sozlesmeler/${sid}/yenile`, {});
    assert(!JSON.stringify((await ok(S, 'talepler/' + yt)).j).includes(f[0].unvan));
    await ok(S, `sozlesmeler/${sid}/sil`, {}); assert.equal((await ok(S, 'genel')).j.length, 1);
    // Sözleşme inceleme (docx tarama), doc/txt yükleme, ihale dosyası kontrol listesi
    const zlib = require('node:zlib');
    const zip = (ad, icerik, defl) => {
      const ham = Buffer.from(icerik), veri = defl ? zlib.deflateRawSync(ham) : ham, a = Buffer.from(ad);
      const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(defl ? 8 : 0, 8); lh.writeUInt32LE(veri.length, 18); lh.writeUInt32LE(ham.length, 22); lh.writeUInt16LE(a.length, 26);
      const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(defl ? 8 : 0, 10); ch.writeUInt32LE(veri.length, 20); ch.writeUInt32LE(ham.length, 24); ch.writeUInt16LE(a.length, 28); ch.writeUInt32LE(0, 42);
      const ek = Buffer.alloc(22); ek.writeUInt32LE(0x06054b50, 0); ek.writeUInt16LE(1, 8); ek.writeUInt16LE(1, 10); ek.writeUInt32LE(46 + a.length, 12); ek.writeUInt32LE(30 + a.length + veri.length, 16);
      return Buffer.concat([lh, a, veri, ch, a, ek]);
    };
    const xml = '<w:document><w:body><w:p><w:r><w:t>SÖZLEŞME İşin adı: Switch bakımı. Sözleşme bedeli ve süresi aşağıdadır. Ödeme şartları. Kesin teminat alınır. Garanti 2 yıl. Teslim yeri Erzincan. Gecikme cezası uygulanır. Mücbir sebep hâlinde süre uzatılır. Yüklenici bakım ve onarım yapar. Fesih şartları. Uyuşmazlık halinde Erzincan mahkemeleri yetkilidir.</w:t></w:r></w:p></w:body></w:document>';
    for (const defl of [false, true]) {
      const dx = zip('word/document.xml', xml, defl).toString('base64');
      await ok(S, 'genel', { ad: `soz${defl}.docx`, tur: 'sozlesme', sozlesme: (await ok(S, 'sozlesmeler', sozB)).j.id, veri: dx });
    }
    const gid = (await ok(S, 'genel')).j.find(x => x.ad === 'soztrue.docx').id;
    const tr = (await ok(S, `genel/${gid}/tara`)).j;
    assert.equal(tr.okundu, true); assert.equal(tr.bulunan.t, true); assert.equal(tr.bulunan.k, true); assert.equal(tr.bulunan.g, false); assert.equal(tr.bulunan.y, true);
    assert.equal((await ok(S, `genel/${(await ok(S, 'genel')).j.find(x => x.ad === 'sozfalse.docx').id}/tara`)).j.okundu, true);
    await ok(S, 'genel', { ad: 'eski.doc', tur: 'sozlesme', veri }); await ok(S, 'genel', { ad: 'not.txt', tur: 'genel', veri: Buffer.from('x').toString('base64') });
    assert.equal((await ok(S, `genel/${(await ok(S, 'genel')).j.find(x => x.ad === 'eski.doc').id}/tara`)).j.okundu, false);
    await hata(403, B, `genel/${gid}/tara`); await hata(403, T, 'sozlesme-maddeleri');
    assert((await ok(S, 'sozlesme-maddeleri')).j.length >= 15);
    const sid2 = (await ok(S, 'genel')).j.find(x => x.sozlesme).sozlesme;
    await ok(S, `sozlesmeler/${sid2}/kontrol`, { madde: 'g', durum: 'yok' }); await ok(S, `sozlesmeler/${sid2}/kontrol`, { madde: 'ihale_uyum', durum: 'var' });
    await hata(400, S, `sozlesmeler/${sid2}/kontrol`, { madde: 'zzz', durum: 'var' }); await hata(400, S, `sozlesmeler/${sid2}/kontrol`, { madde: 'g', durum: 'belki' }); await hata(403, B, `sozlesmeler/${sid2}/kontrol`, { madde: 'g', durum: 'var' });
    assert.deepEqual(JSON.parse((await ok(S, 'sozlesmeler/' + sid2)).j.sozlesme.kontrol), { g: 'yok', ihale_uyum: 'var' });
    await ok(S, `sozlesmeler/${sid2}/kontrol`, { madde: 'g', durum: '' }); assert.deepEqual(JSON.parse((await ok(S, 'sozlesmeler/' + sid2)).j.sozlesme.kontrol), { ihale_uyum: 'var' });
    await ok(S, 'sozlesmeler', { ...sozB, id: sid2, konu: 'Değişti' }); assert.equal(JSON.parse((await ok(S, 'sozlesmeler/' + sid2)).j.sozlesme.kontrol).ihale_uyum, 'var');
    await ok(S, D + '/dosya', { madde: 'luzum', yapildi: true }); assert.equal(Object.keys(JSON.parse((await ok(S, D)).j.talep.dosya)).join(), 'luzum');
    await ok(S, D + '/dosya', { madde: 'luzum', yapildi: false }); assert.equal((await ok(S, D)).j.talep.dosya, '{}');
    await hata(400, S, D + '/dosya', { madde: 'x y', yapildi: true }); await hata(403, B, D + '/dosya', { madde: 'luzum', yapildi: true });
    for (const tur of ['luzum', 'onay', 'fiyat', 'sozlesme', 'muayene']) await ok(S, D + '/ek', { ad: tur + '.pdf', tur, veri });
    await hata(403, B, D + '/ek', { ad: 'o.pdf', tur: 'onay', veri });
    // Toplu sözleşme yükleme
    const tp = [{ firma: 'Toplu Bilişim A.Ş.', konu: 'UPS bakımı', birim: 'Bilgi İşlem', baslangic: '01.02.2026', bitis: '31.01.2027', bedel: '1.234,56 ₺', bedel_donem: 'Aylık', sozlesme_no: 'T1' }, { firma: 'Toplu Bilişim A.Ş.', konu: 'Klima bakımı', birim: 'Bilgi İşlem', baslangic: '2026-03-01', bitis: '2026-12-31', bedel: '5000', bedel_donem: 'toplam' }];
    await hata(403, B, 'sozlesmeler/toplu', { satirlar: tp }); await hata(400, S, 'sozlesmeler/toplu', { satirlar: [] });
    let tr1 = (await ok(S, 'sozlesmeler/toplu', { satirlar: tp })).j; assert.equal(tr1.hazir, 2); assert.equal(tr1.kaydedildi, false); assert.deepEqual(tr1.yeniFirma, ['Toplu Bilişim A.Ş.']);
    const once = (await ok(S, 'sozlesmeler')).j.length;
    tr1 = (await ok(S, 'sozlesmeler/toplu', { satirlar: [...tp, { ...tp[0], konu: 'Hatalı', bitis: '01.01.2020' }], onay: true })).j; assert.equal(tr1.hatalar.length, 1); assert.equal(tr1.hatalar[0].satir, 3); assert.equal(tr1.kaydedildi, false);
    assert.equal((await ok(S, 'sozlesmeler')).j.length, once);
    tr1 = (await ok(S, 'sozlesmeler/toplu', { satirlar: tp, onay: true })).j; assert.equal(tr1.kaydedildi, true);
    const yl = (await ok(S, 'sozlesmeler')).j; assert.equal(yl.length, once + 2);
    const ups = yl.find(x => x.konu === 'UPS bakımı'); assert.equal(ups.bedel, 123456); assert.equal(ups.bedel_donem, 'aylik'); assert.equal(ups.baslangic, '2026-02-01');
    tr1 = (await ok(S, 'sozlesmeler/toplu', { satirlar: tp, onay: true })).j; assert.deepEqual(tr1.atlanan, [1, 2]); assert.equal((await ok(S, 'sozlesmeler')).j.length, once + 2);
    // Firma IBAN ve belgelere akan firma bilgileri
    await hata(400, S, 'firmalar', { unvan: 'Hatalı IBAN Ltd', iban: 'TR12' });
    await ok(S, 'firmalar', { id: f[0].id, unvan: f[0].unvan, adres: 'Cumhuriyet Mah. 1', vergi: 'Erzincan 1234567890', yetkili: 'Ali Veli', telefon: '0446', eposta: 'a@b.com', iban: 'tr33 0006 1005 1978 6457 8413 26' });
    const ff = (await ok(S, 'firmalar')).j.find(x => x.id === f[0].id); assert.equal(ff.iban, 'TR330006100519786457841326');
    const tk0 = (await ok(S, D)).j.teklifler[0]; assert.equal(tk0.vergi, 'Erzincan 1234567890'); assert.equal(tk0.iban, 'TR330006100519786457841326'); assert.equal(tk0.adres, 'Cumhuriyet Mah. 1');
    // İşlem kayıtları
    const dn = (await ok(S, 'denetim')).j; assert(dn.some(x => x.ne === 'Giriş yapıldı') && dn.some(x => /durumu değiştirildi/.test(x.ne)) && dn.some(x => x.ne.startsWith('Dosya indirildi') || x.ne.includes('dosya yüklendi')));
    assert(!JSON.stringify(dn).includes('deneme1234')); await hata(403, B, 'denetim'); await hata(403, T, 'denetim');
    // Birleşik talep: aynı birimdeki birim kullanıcısı göremez
    await ok(S, 'kullanicilar', { ad: 'Bİ', kadi: 'bi', birim: 'Bilgi İşlem', rol: 'birim', parola: 'gecici1234' });
    const BI = (await ok('', 'giris', { kadi: 'bi', parola: 'gecici1234' })).c; await ok(BI, 'parola', { eski: 'gecici1234', yeni: 'yeniparola1' });
    assert(!(await ok(BI, 'talepler')).j.some(x => x.id === m)); await hata(404, BI, 'talepler/' + m);
    assert((await ok(S, 'talepler/' + m)).j.talep.birlesik === 1);
    console.log('TÜM TESTLER GEÇTİ');
  } catch (e) { console.error(e); process.exitCode = 1; }
  sunucu.close(); sunucu.closeAllConnections();
});
