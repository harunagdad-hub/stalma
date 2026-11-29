'use strict';
// Bağımlılıksız satın alma takip sunucusu (Node 22.13+).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'veri.db');
const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS kullanici(id INTEGER PRIMARY KEY, kadi TEXT UNIQUE NOT NULL, ad TEXT NOT NULL, rol TEXT NOT NULL, birim TEXT NOT NULL DEFAULT '', parola TEXT NOT NULL, aktif INTEGER NOT NULL DEFAULT 1, degistirmeli INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS oturum(token TEXT PRIMARY KEY, kullanici INTEGER NOT NULL REFERENCES kullanici(id), son INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS firma(id INTEGER PRIMARY KEY, unvan TEXT NOT NULL, yetkili TEXT DEFAULT '', telefon TEXT DEFAULT '', eposta TEXT DEFAULT '', adres TEXT DEFAULT '', vergi TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS talep(id INTEGER PRIMARY KEY, yil INTEGER NOT NULL, olusturan INTEGER NOT NULL REFERENCES kullanici(id), birim TEXT NOT NULL, konu TEXT NOT NULL, gerekce TEXT NOT NULL, oncelik TEXT NOT NULL DEFAULT 'Normal', durum TEXT NOT NULL DEFAULT 'gonderildi', usul TEXT NOT NULL DEFAULT '22d', teknik INTEGER REFERENCES kullanici(id), sartname TEXT NOT NULL DEFAULT '', sartname_durum TEXT NOT NULL DEFAULT 'yok', ekap_no TEXT DEFAULT '', tif_no TEXT DEFAULT '', mys_no TEXT DEFAULT '', secilen INTEGER, tarih TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS kalem(id INTEGER PRIMARY KEY, talep INTEGER NOT NULL REFERENCES talep(id) ON DELETE CASCADE, ad TEXT NOT NULL, miktar REAL NOT NULL, birim TEXT NOT NULL, tkys_kodu TEXT DEFAULT '', aciklama TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS teklif(id INTEGER PRIMARY KEY, talep INTEGER NOT NULL REFERENCES talep(id) ON DELETE CASCADE, firma INTEGER NOT NULL REFERENCES firma(id), tarih TEXT NOT NULL, yasak_teyit TEXT DEFAULT '', notu TEXT DEFAULT '', UNIQUE(talep,firma));
CREATE TABLE IF NOT EXISTS fiyat(teklif INTEGER NOT NULL REFERENCES teklif(id) ON DELETE CASCADE, kalem INTEGER NOT NULL REFERENCES kalem(id) ON DELETE CASCADE, birim_fiyat INTEGER NOT NULL, kdv REAL NOT NULL, PRIMARY KEY(teklif,kalem));
CREATE TABLE IF NOT EXISTS gecmis(id INTEGER PRIMARY KEY, talep INTEGER NOT NULL REFERENCES talep(id) ON DELETE CASCADE, kim TEXT NOT NULL, ne TEXT NOT NULL, ic INTEGER NOT NULL DEFAULT 0, zaman TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ayar(ad TEXT PRIMARY KEY, deger TEXT NOT NULL);
`);

const all = (s, ...p) => db.prepare(s).all(...p);
const get = (s, ...p) => db.prepare(s).get(...p);
const run = (s, ...p) => db.prepare(s).run(...p);
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

// Varsayılanlar: 01.02.2026-31.01.2027, büyükşehir sınırı DIŞINDAKİ idareler.
for (const [a, d] of [['kurum', 'Üniversite Adı'], ['daire', 'Bilgi İşlem Daire Başkanlığı'], ['limit_22d', '340391'], ['limit_donem', '01.02.2026 - 31.01.2027'], ['odenek', '0']])
  run('INSERT OR IGNORE INTO ayar VALUES(?,?)', a, d);
const ayarlar = () => Object.fromEntries(all('SELECT * FROM ayar').map(r => [r.ad, r.deger]));

class Hata extends Error { constructor(m, kod = 400) { super(m); this.kod = kod; } }
const kontrol = (kosul, m, kod) => { if (!kosul) throw new Hata(m, kod); };
const metin = (v, ad, max = 300, zorunlu = true) => {
  v = String(v ?? '').trim();
  kontrol(!zorunlu || v, `${ad} boş olamaz`);
  kontrol(v.length <= max, `${ad} çok uzun`);
  return v;
};
const sayi = (v, ad, min, max) => { const n = Number(v); kontrol(v !== '' && v !== null && Number.isFinite(n) && n >= min && n <= max, `${ad} geçersiz`); return n; };

const hashle = p => { const tuz = crypto.randomBytes(16); return tuz.toString('hex') + ':' + crypto.scryptSync(p, tuz, 32).toString('hex'); };
const dogru = (p, h) => { const [t, k] = h.split(':'); return crypto.timingSafeEqual(crypto.scryptSync(p, Buffer.from(t, 'hex'), 32), Buffer.from(k, 'hex')); };
const ozet = t => crypto.createHash('sha256').update(t).digest('hex');
const simdi = () => new Date().toISOString();

function kullaniciEkle(k) {
  const rol = k.rol; kontrol(['birim', 'satinalma', 'teknik'].includes(rol), 'Rol geçersiz');
  const kadi = metin(k.kadi, 'Kullanıcı adı', 50).toLowerCase();
  kontrol(String(k.parola || '').length >= 8, 'Parola en az 8 karakter olmalı');
  kontrol(!get('SELECT 1 FROM kullanici WHERE kadi=?', kadi), 'Bu kullanıcı adı kayıtlı');
  return Number(run('INSERT INTO kullanici(kadi,ad,rol,birim,parola,degistirmeli) VALUES(?,?,?,?,?,?)', kadi, metin(k.ad, 'Ad', 100), rol, metin(k.birim, 'Birim', 150), hashle(String(k.parola)), k.degistirmeli === 0 ? 0 : 1).lastInsertRowid);
}

const DEMO = process.argv.includes('--demo');
if (!get('SELECT 1 FROM kullanici')) {
  if (DEMO) {
    for (const [kadi, ad, rol, birim] of [['satinalma', 'Satın Alma Yetkilisi', 'satinalma', 'Bilgi İşlem'], ['birim', 'Birim Kullanıcısı', 'birim', 'Örnek Fakülte'], ['teknik', 'Teknik Personel', 'teknik', 'Bilgi İşlem Ağ Şubesi']])
      kullaniciEkle({ kadi, ad, rol, birim, parola: 'deneme1234', degistirmeli: 0 });
    for (const u of ['Örnek Bilişim A (hayali)', 'Örnek Teknoloji B (hayali)', 'Örnek Sistem C (hayali)']) run('INSERT INTO firma(unvan) VALUES(?)', u);
    console.log('DENEME hesapları: satinalma / birim / teknik — parola: deneme1234');
  } else {
    const p = crypto.randomBytes(9).toString('base64url');
    kullaniciEkle({ kadi: 'yonetici', ad: 'Satın Alma Yetkilisi', rol: 'satinalma', birim: 'Bilgi İşlem', parola: p });
    console.log(`İLK GİRİŞ  kullanıcı: yonetici  parola: ${p}  (yalnız bir kez gösterilir)`);
  }
}

// Para: kuruş (tam sayı). Satır tutarı kuruşa yuvarlanır.
function hesapla(kalemler, teklifler) {
  const sonuc = teklifler.map(t => {
    let net = 0, kdv = 0, eksik = 0;
    for (const k of kalemler) {
      const f = t.fiyatlar[k.id];
      if (!f) { eksik++; continue; }
      const satir = Math.round(f.birim_fiyat * k.miktar);
      net += satir; kdv += Math.round(satir * f.kdv / 100);
    }
    return { ...t, net, kdvTutar: kdv, toplam: net + kdv, tam: eksik === 0 && kalemler.length > 0 };
  });
  const tamlar = sonuc.filter(t => t.tam);
  // Yaklaşık maliyet: her kalemde tam tekliflerin ortalaması (KDV hariç).
  const yaklasik = !tamlar.length ? 0 : kalemler.reduce((a, k) => a + Math.round(Math.round(tamlar.reduce((s, t) => s + t.fiyatlar[k.id].birim_fiyat, 0) / tamlar.length) * k.miktar), 0);
  const enDusuk = tamlar.length ? tamlar.reduce((a, b) => b.net < a.net ? b : a).id : null;
  return { teklifler: sonuc, yaklasik, enDusuk };
}

const kalemleri = id => all('SELECT * FROM kalem WHERE talep=? ORDER BY id', id);
function teklifleri(id) {
  return all('SELECT t.*, f.unvan FROM teklif t JOIN firma f ON f.id=t.firma WHERE talep=? ORDER BY t.id', id)
    .map(t => ({ ...t, fiyatlar: Object.fromEntries(all('SELECT * FROM fiyat WHERE teklif=?', t.id).map(f => [f.kalem, f])) }));
}
const log = (talep, u, ne, ic = 0) => run('INSERT INTO gecmis(talep,kim,ne,ic,zaman) VALUES(?,?,?,?,?)', talep, u.ad, ne, ic, simdi());

function talepAl(u, id) {
  const t = get('SELECT * FROM talep WHERE id=?', id);
  const gorebilir = t && (u.rol === 'satinalma' || (u.rol === 'birim' && t.birim === u.birim) || (u.rol === 'teknik' && t.teknik === u.id));
  kontrol(gorebilir, 'Talep bulunamadı', 404);
  return t;
}
function kalemYaz(talep, liste) {
  kontrol(Array.isArray(liste) && liste.length > 0 && liste.length <= 200, 'En az bir kalem girin');
  run('DELETE FROM kalem WHERE talep=?', talep);
  for (const k of liste)
    run('INSERT INTO kalem(talep,ad,miktar,birim,tkys_kodu,aciklama) VALUES(?,?,?,?,?,?)', talep, metin(k.ad, 'Malzeme adı'), sayi(k.miktar, 'Miktar', 0.001, 1e7), metin(k.birim, 'Ölçü birimi', 30), metin(k.tkys_kodu, 'TKYS kodu', 60, false), metin(k.aciklama, 'Açıklama', 1000, false));
}

// Durum geçişleri yalnız satın alma yetkilisinde.
const GECIS = {
  gonderildi: ['degerlendirme', 'iade', 'red'],
  degerlendirme: ['teklif', 'iade', 'red'],
  sartname: ['teklif', 'iade', 'red'],
  teklif: ['onay', 'sartname', 'red'],
  onay: ['siparis', 'teklif', 'red'],
  siparis: ['kabul'], kabul: ['tamamlandi'], iade: ['red'], red: [], tamamlandi: []
};
function gecisKontrol(t, yeni) {
  kontrol(GECIS[t.durum].includes(yeni), 'Bu aşamaya geçilemez');
  if (yeni === 'teklif' && t.sartname_durum !== 'yok') kontrol(t.sartname_durum === 'onaylandi', 'Teknik şartname henüz onaylanmadı');
  if (yeni === 'onay' || yeni === 'siparis') {
    const h = hesapla(kalemleri(t.id), teklifleri(t.id));
    const s = h.teklifler.find(x => x.id === t.secilen);
    kontrol(s && s.tam, 'Tüm kalemlere fiyat vermiş bir teklifi seçin');
    if (t.usul === '22d') {
      const limit = Math.round(Number(ayarlar().limit_22d) * 100);
      kontrol(h.yaklasik <= limit && s.net <= limit, '22/d parasal limiti aşılıyor (KDV hariç). Alım usulünü yeniden değerlendirin.');
    }
    if (yeni === 'siparis') {
      kontrol(t.ekap_no, 'EKAP doğrudan temin kayıt numarasını girin');
      kontrol(s.yasak_teyit, 'Seçilen firma için yasaklılık teyit tarihini girin');
    }
  }
}

const rotalar = [];
const rota = (m, desen, roller, fn) => rotalar.push({ m, re: new RegExp('^' + desen + '$'), roller, fn });
const HERKES = ['birim', 'satinalma', 'teknik'], SA = ['satinalma'];

rota('GET', '/api/ben', HERKES, u => ({ kullanici: { id: u.id, ad: u.ad, rol: u.rol, birim: u.birim, degistirmeli: u.degistirmeli }, ayar: u.rol === 'satinalma' ? ayarlar() : { kurum: ayarlar().kurum, daire: ayarlar().daire } }));
rota('POST', '/api/parola', HERKES, (u, b) => {
  kontrol(dogru(String(b.eski || ''), u.parola), 'Mevcut parola yanlış');
  kontrol(String(b.yeni || '').length >= 8 && b.yeni !== b.eski, 'Yeni parola en az 8 karakter ve farklı olmalı');
  run('UPDATE kullanici SET parola=?, degistirmeli=0 WHERE id=?', hashle(String(b.yeni)), u.id);
  run('DELETE FROM oturum WHERE kullanici=? AND token<>?', u.id, u.oturum);
});

rota('GET', '/api/talepler', HERKES, u => {
  const [kosul, p] = u.rol === 'satinalma' ? ['1', []] : u.rol === 'birim' ? ['birim=?', [u.birim]] : ['teknik=?', [u.id]];
  return all(`SELECT id,yil,birim,konu,oncelik,durum,sartname_durum,tarih,usul,secilen,ekap_no FROM talep WHERE ${kosul} ORDER BY id DESC`, ...p).map(t => {
    const { secilen, ...r } = t;
    if (u.rol !== 'satinalma') { delete r.ekap_no; delete r.usul; return r; }
    const h = hesapla(kalemleri(t.id), teklifleri(t.id)), s = h.teklifler.find(x => x.id === secilen);
    return { ...r, yaklasik: h.yaklasik, net: s ? s.net : 0, toplam: s ? s.toplam : 0, firma: s ? s.unvan : '' };
  });
});
rota('POST', '/api/talepler', ['birim', 'satinalma'], (u, b) => tx(() => {
  const id = Number(run('INSERT INTO talep(yil,olusturan,birim,konu,gerekce,oncelik,tarih) VALUES(?,?,?,?,?,?,?)', new Date().getFullYear(), u.id, u.birim, metin(b.konu, 'Konu', 200), metin(b.gerekce, 'Gerekçe', 3000), ['Normal', 'Acil'].includes(b.oncelik) ? b.oncelik : 'Normal', simdi()).lastInsertRowid);
  kalemYaz(id, b.kalemler); log(id, u, 'Talep oluşturuldu');
  return { id };
}));
rota('GET', '/api/talepler/(\\d+)', HERKES, (u, b, id) => {
  const t = talepAl(u, id), kalemler = kalemleri(t.id);
  const gecmis = all(`SELECT kim,ne,zaman FROM gecmis WHERE talep=? ${u.rol === 'satinalma' ? '' : 'AND ic=0'} ORDER BY id DESC`, t.id);
  if (u.rol !== 'satinalma') { const { secilen, ekap_no, tif_no, mys_no, usul, ...r } = t; return { talep: r, kalemler, gecmis }; }
  return { talep: t, kalemler, gecmis, ...hesapla(kalemler, teklifleri(t.id)), gecisler: GECIS[t.durum] };
});
// Birim: iade edilen veya henüz incelenmeyen talebi düzeltir.
rota('PUT', '/api/talepler/(\\d+)', ['birim', 'satinalma'], (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['gonderildi', 'iade'].includes(t.durum), 'Talep incelemede, artık değiştirilemez');
  run("UPDATE talep SET konu=?,gerekce=?,oncelik=?,durum='gonderildi', sartname_durum=CASE sartname_durum WHEN 'yok' THEN 'yok' ELSE 'hazirlaniyor' END WHERE id=?", metin(b.konu, 'Konu', 200), metin(b.gerekce, 'Gerekçe', 3000), b.oncelik === 'Acil' ? 'Acil' : 'Normal', t.id);
  kalemYaz(t.id, b.kalemler); log(t.id, u, 'Talep güncellendi ve gönderildi');
}));
rota('POST', '/api/talepler/(\\d+)/durum', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id), not = metin(b.not, 'Not', 1000, ['iade', 'red'].includes(b.durum));
  gecisKontrol(t, b.durum);
  run('UPDATE talep SET durum=? WHERE id=?', b.durum, t.id);
  if (b.durum === 'sartname') run("UPDATE talep SET sartname_durum='hazirlaniyor' WHERE id=?", t.id);
  log(t.id, u, `Durum: ${b.durum}${not ? ' — ' + not : ''}`);
}));
rota('POST', '/api/talepler/(\\d+)/resmi', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['22d', '21f', 'ihale', 'dmo'].includes(b.usul), 'Usul geçersiz');
  kontrol(b.usul === t.usul || !['siparis', 'kabul', 'tamamlandi'].includes(t.durum), 'Sipariş sonrası usul değiştirilemez');
  run('UPDATE talep SET usul=?,ekap_no=?,tif_no=?,mys_no=? WHERE id=?', b.usul, metin(b.ekap_no, 'EKAP no', 60, false), metin(b.tif_no, 'TİF no', 60, false), metin(b.mys_no, 'MYS no', 60, false), t.id);
  log(t.id, u, 'Resmi sistem bilgileri güncellendi', 1);
}));
rota('POST', '/api/talepler/(\\d+)/ata', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['degerlendirme', 'sartname'].includes(t.durum), 'Şartname ataması değerlendirme aşamasında yapılır');
  const k = get("SELECT * FROM kullanici WHERE id=? AND rol='teknik' AND aktif=1", Number(b.teknik));
  kontrol(k, 'Teknik personel seçin');
  run("UPDATE talep SET teknik=?, durum='sartname', sartname_durum='hazirlaniyor' WHERE id=?", k.id, t.id);
  log(t.id, u, `Teknik şartname için atandı: ${k.ad}`);
}));
rota('POST', '/api/talepler/(\\d+)/sartname', ['teknik', 'satinalma'], (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(t.durum === 'sartname', 'Talep şartname aşamasında değil');
  const yazi = metin(b.sartname, 'Şartname', 50000, false);
  if (b.islem === 'onayla' || b.islem === 'iade') {
    kontrol(u.rol === 'satinalma', 'Yetkiniz yok', 403);
    kontrol(t.sartname_durum === 'incelemede', 'İncelemeye gönderilmiş şartname yok');
    const not = metin(b.not, 'Not', 1000, b.islem === 'iade');
    run('UPDATE talep SET sartname_durum=? WHERE id=?', b.islem === 'onayla' ? 'onaylandi' : 'hazirlaniyor', t.id);
    log(t.id, u, b.islem === 'onayla' ? 'Teknik şartname onaylandı' : `Şartname düzeltmeye gönderildi — ${not}`);
    return;
  }
  kontrol(u.rol === 'teknik', 'Şartnameyi atanan teknik personel yazar', 403);
  kontrol(t.sartname_durum === 'hazirlaniyor', 'Şartname kilitli');
  const gonder = b.islem === 'gonder';
  kontrol(!gonder || yazi, 'Şartname boş');
  run('UPDATE talep SET sartname=?, sartname_durum=? WHERE id=?', yazi, gonder ? 'incelemede' : 'hazirlaniyor', t.id);
  log(t.id, u, gonder ? 'Şartname incelemeye gönderildi' : 'Şartname taslağı kaydedildi');
}));

rota('POST', '/api/talepler/(\\d+)/teklif', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(t.durum === 'teklif', 'Teklif girişi yalnız "Teklif toplama" aşamasında yapılır');
  const f = get('SELECT * FROM firma WHERE id=?', Number(b.firma)); kontrol(f, 'Firma seçin');
  const teyit = metin(b.yasak_teyit, 'Teyit tarihi', 10, false);
  run('INSERT INTO teklif(talep,firma,tarih,yasak_teyit,notu) VALUES(?,?,?,?,?) ON CONFLICT(talep,firma) DO UPDATE SET tarih=excluded.tarih, yasak_teyit=excluded.yasak_teyit, notu=excluded.notu', t.id, f.id, metin(b.tarih, 'Teklif tarihi', 10), teyit, metin(b.notu, 'Not', 1000, false));
  const tid = get('SELECT id FROM teklif WHERE talep=? AND firma=?', t.id, f.id).id;
  run('DELETE FROM fiyat WHERE teklif=?', tid);
  const gecerli = new Set(kalemleri(t.id).map(k => k.id));
  for (const x of b.fiyatlar || []) {
    if (x.fiyat === '' || x.fiyat == null) continue;
    kontrol(gecerli.has(x.kalem), 'Kalem geçersiz');
    run('INSERT INTO fiyat VALUES(?,?,?,?)', tid, x.kalem, Math.round(sayi(x.fiyat, 'Birim fiyat', 0.01, 1e9) * 100), sayi(x.kdv, 'KDV oranı', 0, 100));
  }
  log(t.id, u, `Teklif kaydedildi: ${f.unvan}`, 1);
}));
// Yasaklılık teyidi onay aşamasında da yapılabilsin.
rota('POST', '/api/talepler/(\\d+)/sec', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['teklif', 'onay'].includes(t.durum), 'Bu aşamada seçim yapılamaz');
  const s = get('SELECT * FROM teklif WHERE id=? AND talep=?', Number(b.teklif), t.id); kontrol(s, 'Teklif bulunamadı');
  kontrol(t.durum === 'teklif' || s.id === t.secilen, 'Firmayı değiştirmek için teklif aşamasına dönün');
  run('UPDATE teklif SET yasak_teyit=? WHERE id=?', metin(b.yasak_teyit, 'Teyit tarihi', 10, false), s.id);
  run('UPDATE talep SET secilen=? WHERE id=?', s.id, t.id);
  log(t.id, u, 'Teklif seçimi / teyit güncellendi', 1);
}));

rota('GET', '/api/firmalar', SA, () => all('SELECT * FROM firma ORDER BY unvan'));
rota('POST', '/api/firmalar', SA, (u, b) => {
  const v = [metin(b.unvan, 'Unvan'), ...['yetkili', 'telefon', 'eposta', 'adres', 'vergi'].map(a => metin(b[a], a, 300, false))];
  if (b.id) run('UPDATE firma SET unvan=?,yetkili=?,telefon=?,eposta=?,adres=?,vergi=? WHERE id=?', ...v, Number(b.id));
  else run('INSERT INTO firma(unvan,yetkili,telefon,eposta,adres,vergi) VALUES(?,?,?,?,?,?)', ...v);
});
rota('GET', '/api/kullanicilar', SA, () => all('SELECT id,kadi,ad,rol,birim,aktif FROM kullanici ORDER BY ad'));
rota('POST', '/api/kullanicilar', SA, (u, b) => { kullaniciEkle({ ...b, degistirmeli: 1 }); });
rota('POST', '/api/kullanicilar/(\\d+)', SA, (u, b, id) => tx(() => {
  const k = get('SELECT * FROM kullanici WHERE id=?', id); kontrol(k, 'Kullanıcı yok', 404);
  if (b.parola) { kontrol(String(b.parola).length >= 8, 'Parola en az 8 karakter'); run('UPDATE kullanici SET parola=?,degistirmeli=1 WHERE id=?', hashle(String(b.parola)), k.id); }
  if (b.aktif !== undefined) { kontrol(k.id !== u.id, 'Kendi hesabınızı kapatamazsınız'); run('UPDATE kullanici SET aktif=? WHERE id=?', b.aktif ? 1 : 0, k.id); }
  run('DELETE FROM oturum WHERE kullanici=? AND token<>?', k.id, u.oturum);
}));
rota('POST', '/api/ayar', SA, (u, b) => tx(() => {
  for (const a of ['kurum', 'daire', 'limit_donem']) run('UPDATE ayar SET deger=? WHERE ad=?', metin(b[a], a, 200), a);
  for (const a of ['limit_22d', 'odenek']) run('UPDATE ayar SET deger=? WHERE ad=?', String(sayi(b[a], a, 0, 1e12)), a);
}));

const OTURUM_MS = 8 * 3600e3, denemeler = new Map();
const cerez = r => /(?:^|;\s*)oturum=([\w-]+)/.exec(r.headers.cookie || '')?.[1];
function kim(req) {
  const c = cerez(req); if (!c) return null;
  const u = get('SELECT k.*, o.token AS oturum FROM oturum o JOIN kullanici k ON k.id=o.kullanici WHERE o.token=? AND o.son>? AND k.aktif=1', ozet(c), Date.now());
  return u || null;
}
function govde(req) {
  return new Promise((ok, red) => {
    let n = 0; const p = [];
    req.on('data', d => { n += d.length; if (n > 300000) { red(new Hata('İstek çok büyük', 413)); req.destroy(); } else p.push(d); });
    req.on('end', () => { try { ok(p.length ? JSON.parse(Buffer.concat(p).toString('utf8')) || {} : {}); } catch { red(new Hata('Geçersiz veri')); } });
    req.on('error', red);
  });
}
const STATIK = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };

const sunucu = http.createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  const yolla = (kod, veri) => { res.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(veri ?? { tamam: true })); };
  try {
    const yol = req.url.split('?')[0];
    if (req.method === 'GET' && STATIK[yol]) {
      res.writeHead(200, { 'Content-Type': STATIK[yol][1] + '; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', STATIK[yol][0])));
    }
    let b = {};
    if (req.method !== 'GET') {
      kontrol((req.headers['content-type'] || '').startsWith('application/json'), 'JSON bekleniyor', 415);
      b = await govde(req);
    }
    const secure = process.env.HTTPS === '1' ? '; Secure' : '';
    if (req.method === 'POST' && yol === '/api/giris') {
      const kadi = String(b.kadi || '').trim().toLowerCase().slice(0, 50), anahtar = req.socket.remoteAddress + '|' + kadi;
      const d = denemeler.get(anahtar);
      kontrol(!(d && d.n >= 5 && Date.now() - d.t < 15 * 60e3), 'Çok fazla deneme. 15 dakika bekleyin.', 429);
      const k = get('SELECT * FROM kullanici WHERE kadi=? AND aktif=1', kadi);
      if (!k || !dogru(String(b.parola || ''), k.parola)) {
        denemeler.set(anahtar, { n: d && Date.now() - d.t < 15 * 60e3 ? d.n + 1 : 1, t: Date.now() });
        throw new Hata('Kullanıcı adı veya parola yanlış', 401);
      }
      denemeler.delete(anahtar);
      const token = crypto.randomBytes(32).toString('base64url');
      run('DELETE FROM oturum WHERE son<?', Date.now());
      run('INSERT INTO oturum VALUES(?,?,?)', ozet(token), k.id, Date.now() + OTURUM_MS);
      res.setHeader('Set-Cookie', `oturum=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${OTURUM_MS / 1000}${secure}`);
      return yolla(200);
    }
    const u = kim(req); kontrol(u, 'Giriş yapın', 401);
    if (req.method === 'POST' && yol === '/api/cikis') {
      run('DELETE FROM oturum WHERE token=?', u.oturum);
      res.setHeader('Set-Cookie', `oturum=; Path=/; Max-Age=0${secure}`);
      return yolla(200);
    }
    for (const r of rotalar) {
      const m = r.re.exec(yol);
      if (!m || r.m !== req.method) continue;
      kontrol(r.roller.includes(u.rol), 'Yetkiniz yok', 403);
      kontrol(!u.degistirmeli || ['/api/ben', '/api/parola'].includes(yol), 'Önce parolanızı değiştirin', 403);
      return yolla(200, r.fn(u, b, Number(m[1])));
    }
    throw new Hata('Bulunamadı', 404);
  } catch (e) {
    if (!(e instanceof Hata)) console.error(e);
    if (!res.headersSent) yolla(e instanceof Hata ? e.kod : 500, { hata: e instanceof Hata ? e.message : 'Sunucu hatası' });
  }
});
if (require.main === module) sunucu.listen(PORT, HOST, () => console.log(`http://${HOST}:${PORT}`));
module.exports = { sunucu, hesapla };
