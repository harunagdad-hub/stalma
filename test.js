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
    console.log('TÜM TESTLER GEÇTİ');
  } catch (e) { console.error(e); process.exitCode = 1; }
  sunucu.close(); sunucu.closeAllConnections();
});
