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
    console.log('TÜM TESTLER GEÇTİ');
  } catch (e) { console.error(e); process.exitCode = 1; }
  sunucu.close(); sunucu.closeAllConnections();
});
