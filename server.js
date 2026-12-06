'use strict';
// Bağımlılıksız satın alma takip sunucusu (Node 22.13+).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const posta = require('./eposta.js');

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

// Eski veritabanına kalem türü sütununu ekle.
if (!db.prepare('PRAGMA table_info(kalem)').all().some(c => c.name === 'tur')) db.exec("ALTER TABLE kalem ADD COLUMN tur TEXT NOT NULL DEFAULT ''");

// Yeni tablo ve sütunlar (eski veritabanı korunur).
db.exec(`
CREATE TABLE IF NOT EXISTS ek(id INTEGER PRIMARY KEY, talep INTEGER NOT NULL REFERENCES talep(id) ON DELETE CASCADE, ad TEXT NOT NULL, tur TEXT NOT NULL, veri BLOB NOT NULL, boyut INTEGER NOT NULL, yukleyen TEXT NOT NULL, zaman TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sablon(id INTEGER PRIMARY KEY, ad TEXT NOT NULL, metin TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS garanti(id INTEGER PRIMARY KEY, talep INTEGER NOT NULL REFERENCES talep(id) ON DELETE CASCADE, aciklama TEXT NOT NULL, bitis TEXT NOT NULL);
`);
for (const [tablo, sutun, tanim] of [['talep', 'durum_tarih', "TEXT NOT NULL DEFAULT ''"], ['talep', 'bagli', 'INTEGER'], ['talep', 'birlesik', 'INTEGER NOT NULL DEFAULT 0'], ['talep', 'dmo_no', "TEXT DEFAULT ''"], ['kullanici', 'eposta', "TEXT NOT NULL DEFAULT ''"], ['ek', 'firma', 'INTEGER']])
  if (!db.prepare(`PRAGMA table_info(${tablo})`).all().some(c => c.name === sutun)) db.exec(`ALTER TABLE ${tablo} ADD COLUMN ${sutun} ${tanim}`);
db.exec(`
CREATE TABLE IF NOT EXISTS sozlesme(id INTEGER PRIMARY KEY, firma INTEGER NOT NULL REFERENCES firma(id), konu TEXT NOT NULL, kapsam TEXT NOT NULL DEFAULT '', birim TEXT NOT NULL, baslangic TEXT NOT NULL, bitis TEXT NOT NULL, bedel INTEGER NOT NULL DEFAULT 0, bedel_donem TEXT NOT NULL DEFAULT 'yillik', sozlesme_no TEXT NOT NULL DEFAULT '', ekap_no TEXT NOT NULL DEFAULT '', yenileme_talep INTEGER, notu TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS ariza(id INTEGER PRIMARY KEY, sozlesme INTEGER NOT NULL REFERENCES sozlesme(id) ON DELETE CASCADE, bildirim TEXT NOT NULL, aciklama TEXT NOT NULL, mudahale TEXT NOT NULL DEFAULT '', yapilan TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS genel(id INTEGER PRIMARY KEY, sozlesme INTEGER REFERENCES sozlesme(id) ON DELETE CASCADE, ad TEXT NOT NULL, tur TEXT NOT NULL, aciklama TEXT NOT NULL DEFAULT '', veri BLOB NOT NULL, boyut INTEGER NOT NULL, yukleyen TEXT NOT NULL, zaman TEXT NOT NULL);
`);
for (const [tablo, sutun, tanim] of [['sozlesme', 'kontrol', "TEXT NOT NULL DEFAULT '{}'"], ['talep', 'dosya', "TEXT NOT NULL DEFAULT '{}'"], ['firma', 'iban', "TEXT NOT NULL DEFAULT ''"]])
  if (!db.prepare(`PRAGMA table_info(${tablo})`).all().some(c => c.name === sutun)) db.exec(`ALTER TABLE ${tablo} ADD COLUMN ${sutun} ${tanim}`);
db.exec("CREATE TABLE IF NOT EXISTS denetim(id INTEGER PRIMARY KEY, zaman TEXT NOT NULL, kim TEXT NOT NULL, ne TEXT NOT NULL, ip TEXT NOT NULL DEFAULT '')");
if (!db.prepare('SELECT 1 FROM sablon').get()) {
  const ortak = '\n- Ürün yeni ve kullanılmamış olacaktır.\n- Garanti süresi en az ____ yıl olacaktır.\n- Teslim süresi en fazla ____ gün olacaktır.';
  for (const [ad, m] of [
    ['Dizüstü bilgisayar', '- İşlemci performansı en az ____ olacaktır.\n- Bellek en az ____ GB olacaktır.\n- SSD en az ____ GB olacaktır.\n- Ekran en az ____ inç ve ____ çözünürlükte olacaktır.\n- En az ____ saat pil ömrü olacaktır.'],
    ['Masaüstü bilgisayar', '- İşlemci performansı en az ____ olacaktır.\n- Bellek en az ____ GB olacaktır.\n- SSD en az ____ GB olacaktır.\n- En az ____ adet USB girişi ve 1 Gbps ağ girişi olacaktır.'],
    ['Yazıcı', '- Baskı hızı en az ____ sayfa/dakika olacaktır.\n- Otomatik çift taraflı baskı yapacaktır.\n- Ağ bağlantısı olacaktır.\n- Aylık baskı kapasitesi en az ____ sayfa olacaktır.'],
    ['Ağ anahtarı', '- En az ____ adet 1 Gbps port olacaktır.\n- En az ____ adet SFP/SFP+ uplink portu olacaktır.\n- Anahtarlama kapasitesi en az ____ Gbps olacaktır.\n- VLAN ve SNMP desteği olacaktır.\n- PoE güç bütçesi (gerekiyorsa) en az ____ W olacaktır.'],
    ['Kesintisiz güç kaynağı', '- Gücü en az ____ VA olacaktır.\n- Tam yükte en az ____ dakika besleme yapacaktır.\n- Online çalışma yapısında olacaktır.'],
    ['Projeksiyon cihazı', '- Parlaklık en az ____ ANSI lümen olacaktır.\n- Çözünürlük en az ____ olacaktır.\n- En az bir HDMI girişi olacaktır.']
  ]) db.prepare('INSERT INTO sablon(ad,metin) VALUES(?,?)').run(ad, m + ortak);
}

const all = (s, ...p) => db.prepare(s).all(...p);
const get = (s, ...p) => db.prepare(s).get(...p);
const run = (s, ...p) => db.prepare(s).run(...p);
function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

const IMZA_ALANLARI = ['harcama', 'gerceklestirme', 'komisyon_baskan', 'komisyon_uye1', 'komisyon_uye2', 'fiyat1', 'fiyat2', 'fiyat3', 'butce_tertip', 'idare_adres', 'idare_vergi'];
// Varsayılanlar: 01.02.2026-31.01.2027, büyükşehir sınırı DIŞINDAKİ idareler.
for (const [a, d] of [['kurum', 'Erzincan Binali Yıldırım Üniversitesi'], ['daire', 'Bilgi İşlem Daire Başkanlığı'], ['limit_22d', '340391'], ['limit_donem', '01.02.2026 - 31.01.2027'], ['odenek', '0'], ...IMZA_ALANLARI.map(a => [a, ''])])
  run('INSERT OR IGNORE INTO ayar VALUES(?,?)', a, d);
run("UPDATE ayar SET deger='Erzincan Binali Yıldırım Üniversitesi' WHERE ad='kurum' AND deger='Üniversite Adı'");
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
    for (const [kadi, ad, rol, birim] of [['satinalma', 'Satın Alma Yetkilisi', 'satinalma', 'Bilgi İşlem'], ['birim', 'Birim Kullanıcısı', 'birim', 'Mühendislik-Mimarlık Fakültesi'], ['teknik', 'Teknik Personel', 'teknik', 'Bilgi İşlem Ağ Şubesi']])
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
  return all('SELECT t.*, f.unvan, f.yetkili, f.telefon, f.eposta, f.adres, f.vergi, f.iban FROM teklif t JOIN firma f ON f.id=t.firma WHERE talep=? ORDER BY t.id', id)
    .map(t => ({ ...t, fiyatlar: Object.fromEntries(all('SELECT * FROM fiyat WHERE teklif=?', t.id).map(f => [f.kalem, f])) }));
}
const log = (talep, u, ne, ic = 0) => run('INSERT INTO gecmis(talep,kim,ne,ic,zaman) VALUES(?,?,?,?,?)', talep, u.ad, ne, ic, simdi());

function talepAl(u, id) {
  const t = get('SELECT * FROM talep WHERE id=?', id);
  const gorebilir = t && (u.rol === 'satinalma' || (u.rol === 'birim' && t.birim === u.birim && !t.birlesik) || (u.rol === 'teknik' && t.teknik === u.id));
  kontrol(gorebilir, 'Talep bulunamadı', 404);
  return t;
}
function kalemYaz(talep, liste) {
  kontrol(Array.isArray(liste) && liste.length > 0 && liste.length <= 200, 'En az bir kalem girin');
  run('DELETE FROM kalem WHERE talep=?', talep);
  for (const k of liste)
    run('INSERT INTO kalem(talep,tur,ad,miktar,birim,tkys_kodu,aciklama) VALUES(?,?,?,?,?,?,?)', talep, ['Donanım', 'Yazılım'].includes(k.tur) ? k.tur : '', metin(k.ad, 'Malzeme adı'), sayi(k.miktar, 'Miktar', 0.001, 1e7), metin(k.birim, 'Ölçü birimi', 30), metin(k.tkys_kodu, 'TKYS kodu', 60, false), metin(k.aciklama, 'Açıklama', 1000, false));
}

// Durum geçişleri yalnız satın alma yetkilisinde.
const GECIS = {
  gonderildi: ['degerlendirme', 'iade', 'red'],
  degerlendirme: ['teklif', 'iade', 'red'],
  sartname: ['teklif', 'iade', 'red'],
  teklif: ['onay', 'sartname', 'red'],
  onay: ['siparis', 'teklif', 'red'],
  siparis: ['kabul'], kabul: ['tamamlandi'], iade: ['red'], red: [], tamamlandi: [], birlestirildi: []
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
    if (yeni === 'siparis' && t.usul !== 'dmo') {
      kontrol(t.ekap_no, 'EKAP doğrudan temin kayıt numarasını girin');
      kontrol(s.yasak_teyit, 'Seçilen firma için yasaklılık teyit tarihini girin');
    }
  }
}

const rotalar = [];
const rota = (m, desen, roller, fn) => rotalar.push({ m, re: new RegExp('^' + desen + '$'), roller, fn });
const HERKES = ['birim', 'satinalma', 'teknik'], SA = ['satinalma'];

rota('GET', '/api/ben', HERKES, u => ({ kullanici: { id: u.id, ad: u.ad, rol: u.rol, birim: u.birim, degistirmeli: u.degistirmeli, demo: DEMO }, ayar: u.rol === 'satinalma' ? ayarlar() : Object.fromEntries(Object.entries(ayarlar()).filter(([k]) => ['kurum', 'daire', ...IMZA_ALANLARI].includes(k))) }));
rota('POST', '/api/parola', HERKES, (u, b) => {
  kontrol(dogru(String(b.eski || ''), u.parola), 'Mevcut parola yanlış');
  kontrol(String(b.yeni || '').length >= 8 && b.yeni !== b.eski, 'Yeni parola en az 8 karakter ve farklı olmalı');
  run('UPDATE kullanici SET parola=?, degistirmeli=0 WHERE id=?', hashle(String(b.yeni)), u.id);
  run('DELETE FROM oturum WHERE kullanici=? AND token<>?', u.id, u.oturum);
});

rota('GET', '/api/talepler', HERKES, u => {
  const [kosul, p] = u.rol === 'satinalma' ? ['1', []] : u.rol === 'birim' ? ['birim=? AND birlesik=0', [u.birim]] : ['teknik=?', [u.id]];
  return all(`SELECT id,yil,birim,konu,oncelik,durum,sartname_durum,tarih,durum_tarih,birlesik,bagli,usul,secilen,ekap_no FROM talep WHERE ${kosul} ORDER BY id DESC`, ...p).map(t => {
    const { secilen, ...r } = t;
    r.kalemler = kalemleri(t.id).map(k => ({ tur: k.tur, ad: k.ad, miktar: k.miktar, birim: k.birim }));
    if (u.rol !== 'satinalma') { delete r.ekap_no; delete r.usul; return r; }
    const h = hesapla(kalemleri(t.id), teklifleri(t.id)), s = h.teklifler.find(x => x.id === secilen);
    return { ...r, yaklasik: h.yaklasik, net: s ? s.net : 0, toplam: s ? s.toplam : 0, firma: s ? s.unvan : '' };
  });
});
rota('POST', '/api/talepler', ['birim', 'satinalma'], (u, b) => tx(() => {
  const id = Number(run('INSERT INTO talep(yil,olusturan,birim,konu,gerekce,oncelik,tarih) VALUES(?,?,?,?,?,?,?)', new Date().getFullYear(), u.id, u.rol === 'satinalma' && b.birim ? metin(b.birim, 'Birim', 150) : u.birim, metin(b.konu, 'Konu', 200), metin(b.gerekce, 'Gerekçe', 3000), ['Normal', 'Acil'].includes(b.oncelik) ? b.oncelik : 'Normal', simdi()).lastInsertRowid);
  kalemYaz(id, b.kalemler); log(id, u, 'Talep oluşturuldu');
  return { id };
}));
rota('GET', '/api/talepler/(\\d+)', HERKES, (u, b, id) => {
  const t = talepAl(u, id), kalemler = kalemleri(t.id);
  const gecmis = all(`SELECT kim,ne,zaman FROM gecmis WHERE talep=? ${u.rol === 'satinalma' ? '' : 'AND ic=0'} ORDER BY id DESC`, t.id);
  const ekler = ekListesi(u, t.id);
  const bagli = t.bagli ? get('SELECT yil,id,durum FROM talep WHERE id=?', t.bagli) : null;
  if (u.rol !== 'satinalma') { const { secilen, ekap_no, tif_no, mys_no, dmo_no, usul, ...r } = t; return { talep: r, kalemler, gecmis, ekler, bagli }; }
  return { talep: t, kalemler, gecmis, ekler, bagli,
    kaynaklar: all('SELECT id,yil,birim FROM talep WHERE bagli=?', t.id), garantiler: all('SELECT * FROM garanti WHERE talep=? ORDER BY bitis', t.id), ...hesapla(kalemler, teklifleri(t.id)), gecisler: GECIS[t.durum] };
});
// Birim: iade edilen veya henüz incelenmeyen talebi düzeltir.
rota('PUT', '/api/talepler/(\\d+)', ['birim', 'satinalma'], (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['gonderildi', 'iade'].includes(t.durum), 'Talep incelemede, artık değiştirilemez');
  run("UPDATE talep SET konu=?,gerekce=?,oncelik=?,durum='gonderildi', durum_tarih='', sartname_durum=CASE sartname_durum WHEN 'yok' THEN 'yok' ELSE 'hazirlaniyor' END WHERE id=?", metin(b.konu, 'Konu', 200), metin(b.gerekce, 'Gerekçe', 3000), b.oncelik === 'Acil' ? 'Acil' : 'Normal', t.id);
  kalemYaz(t.id, b.kalemler); log(t.id, u, 'Talep güncellendi ve gönderildi');
}));
rota('POST', '/api/talepler/(\\d+)/durum', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id), not = metin(b.not, 'Not', 1000, ['iade', 'red'].includes(b.durum));
  gecisKontrol(t, b.durum);
  run('UPDATE talep SET durum=?, durum_tarih=? WHERE id=?', b.durum, simdi(), t.id);
  // Birleşik talep reddedilirse kaynak talepler değerlendirmeye döner.
  if (b.durum === 'red' && t.birlesik)
    for (const k of all('SELECT id FROM talep WHERE bagli=?', t.id)) {
      run("UPDATE talep SET durum='degerlendirme', bagli=NULL, durum_tarih=? WHERE id=?", simdi(), k.id);
      log(k.id, u, 'Birleştirme iptal edildi, talep yeniden değerlendirmede');
    }
  kontrol(!(b.durum === 'iade' && t.birlesik), 'Birleşik talep iade edilemez; reddederek birleştirmeyi iptal edin');
  bildirim(t.id, DURUM_AD[b.durum]);
  for (const k of all('SELECT id FROM talep WHERE bagli=?', t.id)) bildirim(k.id, DURUM_AD[b.durum]);
  if (b.durum === 'sartname') run("UPDATE talep SET sartname_durum='hazirlaniyor' WHERE id=?", t.id);
  log(t.id, u, `Durum: ${b.durum}${not ? ' — ' + not : ''}`);
}));
rota('POST', '/api/talepler/(\\d+)/resmi', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['22d', '21f', 'ihale', 'dmo'].includes(b.usul), 'Usul geçersiz');
  kontrol(b.usul === t.usul || !['siparis', 'kabul', 'tamamlandi'].includes(t.durum), 'Sipariş sonrası usul değiştirilemez');
  run('UPDATE talep SET usul=?,ekap_no=?,tif_no=?,mys_no=?,dmo_no=? WHERE id=?', b.usul, metin(b.ekap_no, 'EKAP no', 60, false), metin(b.tif_no, 'TİF no', 60, false), metin(b.mys_no, 'MYS no', 60, false), metin(b.dmo_no, 'DMO sipariş no', 60, false), t.id);
  log(t.id, u, 'Resmi sistem bilgileri güncellendi', 1);
}));
rota('POST', '/api/talepler/(\\d+)/ata', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(['degerlendirme', 'sartname'].includes(t.durum), 'Şartname ataması değerlendirme aşamasında yapılır');
  const k = get("SELECT * FROM kullanici WHERE id=? AND rol='teknik' AND aktif=1", Number(b.teknik));
  kontrol(k, 'Teknik personel seçin');
  run("UPDATE talep SET teknik=?, durum='sartname', sartname_durum='hazirlaniyor', durum_tarih=? WHERE id=?", k.id, simdi(), t.id);
  bildirim(t.id, DURUM_AD.sartname);
  log(t.id, u, `Teknik şartname için atandı: ${k.ad}`);
}));
rota('POST', '/api/talepler/(\\d+)/sartname', ['teknik', 'satinalma'], (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  if (b.islem === 'gerekmiyor') {
    kontrol(u.rol === 'satinalma', 'Yetkiniz yok', 403);
    kontrol(['degerlendirme', 'sartname'].includes(t.durum), 'Bu aşamada değiştirilemez');
    run("UPDATE talep SET sartname_durum='yok', teknik=NULL, durum='degerlendirme', durum_tarih=? WHERE id=?", simdi(), t.id);
    log(t.id, u, 'Teknik şartname gerekmiyor olarak işaretlendi');
    return;
  }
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
  kontrol(!gonder || !yazi.includes('____'), 'Şablondaki ____ boşluklarını doldurun veya o satırı silin');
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
  if (b.dosya) ekKaydet(u, t, { ad: b.dosya.ad, veri: b.dosya.veri, tur: 'teklif', firma: f.id });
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
  const v = [metin(b.unvan, 'Unvan'), ...['yetkili', 'telefon', 'eposta', 'adres', 'vergi'].map(a => metin(b[a], a, 300, false)), metin(String(b.iban || '').replace(/\s+/g, '').toUpperCase(), 'IBAN', 34, false)];
  kontrol(!v[6] || /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v[6]), 'IBAN geçersiz');
  if (b.id) run('UPDATE firma SET unvan=?,yetkili=?,telefon=?,eposta=?,adres=?,vergi=?,iban=? WHERE id=?', ...v, Number(b.id));
  else run('INSERT INTO firma(unvan,yetkili,telefon,eposta,adres,vergi,iban) VALUES(?,?,?,?,?,?,?)', ...v);
});
rota('GET', '/api/kullanicilar', SA, () => all('SELECT id,kadi,ad,rol,birim,aktif,eposta FROM kullanici ORDER BY ad'));
rota('POST', '/api/kullanicilar', SA, (u, b) => { kullaniciEkle({ ...b, degistirmeli: 1 }); });
rota('POST', '/api/kullanicilar/(\\d+)', SA, (u, b, id) => tx(() => {
  const k = get('SELECT * FROM kullanici WHERE id=?', id); kontrol(k, 'Kullanıcı yok', 404);
  if (b.parola) { kontrol(String(b.parola).length >= 8, 'Parola en az 8 karakter'); run('UPDATE kullanici SET parola=?,degistirmeli=1 WHERE id=?', hashle(String(b.parola)), k.id); }
  if (b.eposta !== undefined) { kontrol(b.eposta === '' || posta.gecerli(b.eposta), 'E-posta geçersiz'); run('UPDATE kullanici SET eposta=? WHERE id=?', b.eposta, k.id); }
  if (b.birim !== undefined) run('UPDATE kullanici SET birim=? WHERE id=?', metin(b.birim, 'Birim', 150), k.id);
  if (b.aktif !== undefined) { kontrol(k.id !== u.id, 'Kendi hesabınızı kapatamazsınız'); run('UPDATE kullanici SET aktif=? WHERE id=?', b.aktif ? 1 : 0, k.id); }
  if (b.parola || b.aktif !== undefined) run('DELETE FROM oturum WHERE kullanici=? AND token<>?', k.id, u.oturum);
}));
rota('POST', '/api/ayar', SA, (u, b) => tx(() => {
  for (const a of ['kurum', 'daire', 'limit_donem']) run('UPDATE ayar SET deger=? WHERE ad=?', metin(b[a], a, 200), a);
  for (const a of IMZA_ALANLARI) if (b[a] !== undefined) run('UPDATE ayar SET deger=? WHERE ad=?', metin(b[a], a, 200, false), a);
  for (const a of ['limit_22d', 'odenek']) run('UPDATE ayar SET deger=? WHERE ad=?', String(sayi(b[a], a, 0, 1e12)), a);
}));


// ---- Ekler, birleştirme, şablonlar, garanti, fiyat geçmişi ----
const EK_TURLERI = { satinalma: ['talep', 'sartname', 'teklif', 'fatura', 'imzali', 'luzum', 'onay', 'fiyat', 'sozlesme', 'muayene'], teknik: ['talep', 'sartname'], birim: ['talep'] };
const UZANTI = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', doc: 'application/msword', odt: 'application/vnd.oasis.opendocument.text', txt: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8' };
const EK_SINIR = 5 * 1024 * 1024;
const ekListesi = (u, talep) => all('SELECT e.id,e.ad,e.tur,e.boyut,e.yukleyen,e.zaman,f.unvan FROM ek e LEFT JOIN firma f ON f.id=e.firma WHERE talep=? ORDER BY e.id', talep).filter(x => EK_TURLERI[u.rol].includes(x.tur));
// İşlem (tx) içinden çağrılır.
function ekKaydet(u, t, b) {
  kontrol(EK_TURLERI[u.rol].includes(b.tur), 'Bu belge türünü ekleyemezsiniz', 403);
  const ad = metin(b.ad, 'Dosya adı', 150).replace(/[\\/\r\n"]/g, '_');
  kontrol(UZANTI[ad.split('.').pop().toLowerCase()], 'Yalnız PDF, Word (DOC, DOCX, ODT), JPG, PNG, XLSX, CSV, TXT yüklenebilir');
  const veri = Buffer.from(String(b.veri || ''), 'base64');
  kontrol(veri.length > 0 && veri.length <= EK_SINIR, 'Dosya boş veya 5 MB üzerinde');
  kontrol(get('SELECT COUNT(*) n FROM ek WHERE talep=?', t.id).n < 30, 'Bir talebe en çok 30 dosya eklenebilir');
  let firma = null;
  if (b.tur === 'teklif' && b.firma) { firma = Number(b.firma); kontrol(get('SELECT 1 FROM firma WHERE id=?', firma), 'Firma bulunamadı'); }
  run('INSERT INTO ek(talep,ad,tur,veri,boyut,yukleyen,zaman,firma) VALUES(?,?,?,?,?,?,?,?)', t.id, ad, b.tur, veri, veri.length, u.ad, simdi(), firma);
  log(t.id, u, `Dosya eklendi: ${ad}`, b.tur === 'talep' ? 0 : 1);
}
rota('POST', '/api/talepler/(\\d+)/ek', HERKES, (u, b, id) => tx(() => ekKaydet(u, talepAl(u, id), b)));
rota('GET', '/api/belgeler', SA, () => all('SELECT e.id,e.ad,e.tur,e.boyut,e.zaman,f.unvan,t.id AS talep,t.yil,t.konu,t.birim FROM ek e JOIN talep t ON t.id=e.talep LEFT JOIN firma f ON f.id=e.firma ORDER BY e.id DESC'));
rota('POST', '/api/ek/(\\d+)/sil', SA, (u, b, id) => tx(() => {
  const x = get('SELECT talep,ad FROM ek WHERE id=?', id); kontrol(x, 'Dosya yok', 404);
  run('DELETE FROM ek WHERE id=?', id); log(x.talep, u, `Dosya silindi: ${x.ad}`, 1);
}));

rota('POST', '/api/birlestir', SA, (u, b) => tx(() => {
  const idler = [...new Set((b.idler || []).map(Number))];
  kontrol(idler.length >= 2 && idler.length <= 50, 'En az iki talep seçin');
  const kaynak = idler.map(i => talepAl(u, i));
  for (const t of kaynak) kontrol(['gonderildi', 'degerlendirme'].includes(t.durum) && t.sartname_durum === 'yok' && !t.birlesik, `${t.yil}/${t.id} birleştirilemez (yalnız yeni veya değerlendirmedeki, şartnamesiz talepler)`);
  const toplam = new Map();
  for (const t of kaynak) for (const k of kalemleri(t.id)) {
    const a = JSON.stringify([k.tur, k.ad, k.birim, k.tkys_kodu, k.aciklama]);
    toplam.set(a, (toplam.get(a) || 0) + k.miktar);
  }
  const yeni = Number(run("INSERT INTO talep(yil,olusturan,birim,konu,gerekce,oncelik,durum,tarih,durum_tarih,birlesik) VALUES(?,?,?,?,?,?,'degerlendirme',?,?,1)", new Date().getFullYear(), u.id, u.birim, metin(b.konu, 'Konu', 200), 'Birleştirilen talepler: ' + kaynak.map(t => `${t.yil}/${t.id} (${t.birim}): ${t.gerekce}`).join(' | ').slice(0, 2800), kaynak.some(t => t.oncelik === 'Acil') ? 'Acil' : 'Normal', simdi(), simdi()).lastInsertRowid);
  for (const [a, miktar] of toplam) {
    const [tur, ad, birim, kod, aciklama] = JSON.parse(a);
    run('INSERT INTO kalem(talep,tur,ad,miktar,birim,tkys_kodu,aciklama) VALUES(?,?,?,?,?,?,?)', yeni, tur, ad, miktar, birim, kod, aciklama);
  }
  for (const t of kaynak) {
    run("UPDATE talep SET durum='birlestirildi', bagli=?, durum_tarih=? WHERE id=?", yeni, simdi(), t.id);
    log(t.id, u, 'Başka taleplerle birleştirildi');
    bildirim(t.id, 'Birleştirildi');
  }
  log(yeni, u, `Birleştirme: ${kaynak.map(t => t.yil + '/' + t.id).join(', ')}`, 1);
  return { id: yeni };
}));

rota('GET', '/api/sablonlar', ['teknik', 'satinalma'], () => all('SELECT * FROM sablon ORDER BY ad'));
rota('POST', '/api/sablonlar', ['teknik', 'satinalma'], (u, b) => {
  const ad = metin(b.ad, 'Şablon adı', 100), yazi = metin(b.metin, 'Şablon metni', 50000);
  if (b.id) run('UPDATE sablon SET ad=?,metin=? WHERE id=?', ad, yazi, Number(b.id)); else run('INSERT INTO sablon(ad,metin) VALUES(?,?)', ad, yazi);
});

rota('POST', '/api/talepler/(\\d+)/garanti', SA, (u, b, id) => tx(() => {
  const t = talepAl(u, id);
  kontrol(/^\d{4}-\d{2}-\d{2}$/.test(b.bitis || ''), 'Bitiş tarihi seçin');
  run('INSERT INTO garanti(talep,aciklama,bitis) VALUES(?,?,?)', t.id, metin(b.aciklama, 'Açıklama', 200), b.bitis);
  log(t.id, u, 'Garanti / lisans süresi eklendi', 1);
}));
rota('POST', '/api/garanti/(\\d+)/sil', SA, (u, b, id) => { run('DELETE FROM garanti WHERE id=?', id); });
rota('GET', '/api/garantiler', SA, () => all('SELECT g.*, t.konu, t.birim, t.yil FROM garanti g JOIN talep t ON t.id=g.talep ORDER BY g.bitis'));

// Yalnız sipariş verilmiş alımların seçilen teklif fiyatları.
rota('GET', '/api/fiyatlar', SA, () => all(`SELECT k.ad, k.birim, k.miktar, f.birim_fiyat, f.kdv, fi.unvan, t.id AS talep, t.yil, tk.tarih
  FROM talep t JOIN teklif tk ON tk.id=t.secilen JOIN firma fi ON fi.id=tk.firma JOIN fiyat f ON f.teklif=tk.id JOIN kalem k ON k.id=f.kalem
  WHERE t.durum IN ('siparis','kabul','tamamlandi') ORDER BY tk.tarih DESC`));

const DURUM_AD = { gonderildi: 'Gönderildi', degerlendirme: 'Değerlendirmede', sartname: 'Teknik şartname', teklif: 'Teklif toplama', onay: 'Onay', siparis: 'Sipariş', kabul: 'Muayene kabul', tamamlandi: 'Tamamlandı', iade: 'Birime iade', red: 'Reddedildi' };
// Birim kullanıcılarına haber ver. Fiyat veya firma bilgisi yazılmaz.
function bildirim(id, durum) {
  if (!process.env.SMTP_HOST) return;
  const t = get('SELECT * FROM talep WHERE id=?', id);
  if (t.birlesik) return;
  const alicilar = all("SELECT eposta FROM kullanici WHERE rol='birim' AND aktif=1 AND birim=? AND eposta<>''", t.birim);
  // İşlem (transaction) bittikten sonra gönder.
  setImmediate(async () => {
    for (const a of alicilar)
      await posta.gonder(a.eposta, `SAYS: ${t.yil}/${t.id} talebiniz — ${durum}`, `"${t.konu}" konulu ${t.yil}/${t.id} numaralı talebinizin durumu: ${durum}\nAyrıntı için SAYS'a giriş yapın.`).catch(e => console.error('E-posta gönderilemedi:', e.message));
  });
}

// ---- Bakım onarım sözleşmeleri ve genel evrak ----
const tarihAl = (v, ad) => { v = String(v ?? ''); kontrol(/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)), `${ad} geçersiz`); return v; };
const yillikGider = s => {
  if (s.bedel_donem === 'yillik') return s.bedel;
  if (s.bedel_donem === 'aylik') return s.bedel * 12;
  const yil = Math.max(1, (Date.parse(s.bitis) - Date.parse(s.baslangic)) / 864e5 / 365);
  return Math.round(s.bedel / yil);
};
const SOZ_SQL = 'SELECT s.*, f.unvan FROM sozlesme s JOIN firma f ON f.id=s.firma';
const sozlesmeAl = id => { const s = get(SOZ_SQL + ' WHERE s.id=?', id); kontrol(s, 'Sözleşme bulunamadı', 404); return s; };
rota('GET', '/api/sozlesmeler', SA, () => all(SOZ_SQL + ' ORDER BY s.bitis').map(s => ({ ...s, yillik: yillikGider(s) })));
rota('POST', '/api/sozlesmeler', SA, (u, b) => tx(() => {
  const firma = Number(b.firma); kontrol(get('SELECT 1 FROM firma WHERE id=?', firma), 'Firma seçin');
  const baslangic = tarihAl(b.baslangic, 'Başlangıç tarihi'), bitis = tarihAl(b.bitis, 'Bitiş tarihi');
  kontrol(bitis >= baslangic, 'Bitiş tarihi başlangıçtan önce olamaz');
  const donem = ['yillik', 'aylik', 'toplam'].includes(b.bedel_donem) ? b.bedel_donem : 'yillik';
  const bedel = Math.round(sayi(b.bedel === '' || b.bedel == null ? 0 : b.bedel, 'Bedel', 0, 1e12) * 100);
  const v = [firma, metin(b.konu, 'Konu', 200), metin(b.kapsam, 'Kapsam', 3000, false), metin(b.birim, 'Birim', 150), baslangic, bitis, bedel, donem, metin(b.sozlesme_no, 'Sözleşme no', 60, false), metin(b.ekap_no, 'EKAP no', 60, false), metin(b.notu, 'Not', 1000, false)];
  if (b.id) {
    const s = sozlesmeAl(Number(b.id));
    run('UPDATE sozlesme SET firma=?,konu=?,kapsam=?,birim=?,baslangic=?,bitis=?,bedel=?,bedel_donem=?,sozlesme_no=?,ekap_no=?,notu=? WHERE id=?', ...v, s.id);
    return { id: s.id };
  }
  return { id: Number(run('INSERT INTO sozlesme(firma,konu,kapsam,birim,baslangic,bitis,bedel,bedel_donem,sozlesme_no,ekap_no,notu) VALUES(?,?,?,?,?,?,?,?,?,?,?)', ...v).lastInsertRowid) };
}));
// Toplu sözleşme yükleme (Excel/CSV'den). onay=false: yalnız denetler; onay=true: hata yoksa kaydeder.
const trTarih = v => { v = String(v ?? '').trim(); const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(v); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v.slice(0, 10); };
const trSayi = v => { v = String(v ?? '').replace(/[₺\sTLtl]/g, ''); if (v === '') return 0; return Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v); };
const DONEM_ESLE = v => { v = sade(v || ''); return v.startsWith('ay') ? 'aylik' : v.startsWith('toplam') || v.startsWith('tum') ? 'toplam' : 'yillik'; };
rota('POST', '/api/sozlesmeler/toplu', SA, (u, b) => {
  const girdi = Array.isArray(b.satirlar) ? b.satirlar : [];
  kontrol(girdi.length > 0 && girdi.length <= 500, 'En az 1, en çok 500 satır yüklenebilir');
  const hatalar = [], hazir = [], yeniFirma = new Set(), atlanan = [];
  girdi.forEach((r, i) => {
    try {
      const unvan = metin(r.firma, 'Firma', 200), baslangic = tarihAl(trTarih(r.baslangic), 'Başlangıç tarihi'), bitis = tarihAl(trTarih(r.bitis), 'Bitiş tarihi');
      kontrol(bitis >= baslangic, 'Bitiş tarihi başlangıçtan önce');
      const bedel = Math.round(sayi(trSayi(r.bedel), 'Bedel', 0, 1e12) * 100);
      const v = { unvan, konu: metin(r.konu, 'Konu', 200), birim: metin(r.birim, 'Birim', 150), baslangic, bitis, bedel, donem: DONEM_ESLE(r.bedel_donem), no: metin(r.sozlesme_no, 'Sözleşme no', 60, false), ekap: metin(r.ekap_no, 'EKAP no', 60, false), kapsam: metin(r.kapsam, 'Kapsam', 3000, false), notu: metin(r.notu, 'Not', 1000, false) };
      const f = get('SELECT id FROM firma WHERE lower(unvan)=lower(?)', unvan);
      if (f && get('SELECT 1 FROM sozlesme WHERE firma=? AND konu=? AND baslangic=?', f.id, v.konu, v.baslangic)) { atlanan.push(i + 1); return; }
      if (!f) yeniFirma.add(unvan);
      hazir.push(v);
    } catch (x) { hatalar.push({ satir: i + 1, mesaj: x.message }); }
  });
  if (!b.onay || hatalar.length) return { hazir: hazir.length, atlanan, yeniFirma: [...yeniFirma], hatalar, kaydedildi: false };
  tx(() => {
    for (const v of hazir) {
      let f = get('SELECT id FROM firma WHERE lower(unvan)=lower(?)', v.unvan);
      if (!f) f = { id: Number(run('INSERT INTO firma(unvan,yetkili,telefon,eposta,adres,vergi) VALUES(?,?,?,?,?,?)', v.unvan, '', '', '', '', '').lastInsertRowid) };
      run('INSERT INTO sozlesme(firma,konu,kapsam,birim,baslangic,bitis,bedel,bedel_donem,sozlesme_no,ekap_no,notu) VALUES(?,?,?,?,?,?,?,?,?,?,?)', f.id, v.konu, v.kapsam, v.birim, v.baslangic, v.bitis, v.bedel, v.donem, v.no, v.ekap, v.notu);
    }
  });
  return { hazir: hazir.length, atlanan, yeniFirma: [...yeniFirma], hatalar, kaydedildi: true };
});
rota('GET', '/api/sozlesmeler/(\\d+)', SA, (u, b, id) => {
  const s = sozlesmeAl(id);
  return { sozlesme: { ...s, yillik: yillikGider(s) }, arizalar: all('SELECT * FROM ariza WHERE sozlesme=? ORDER BY bildirim DESC, id DESC', id), ekler: all('SELECT id,ad,tur,aciklama,boyut,yukleyen,zaman FROM genel WHERE sozlesme=? ORDER BY id DESC', id) };
});
rota('POST', '/api/sozlesmeler/(\\d+)/sil', SA, (u, b, id) => { sozlesmeAl(id); run('DELETE FROM sozlesme WHERE id=?', id); });
rota('POST', '/api/sozlesmeler/(\\d+)/ariza', SA, (u, b, id) => {
  sozlesmeAl(id);
  run('INSERT INTO ariza(sozlesme,bildirim,aciklama) VALUES(?,?,?)', id, tarihAl(b.bildirim, 'Bildirim tarihi'), metin(b.aciklama, 'Arıza açıklaması', 1000));
});
rota('POST', '/api/ariza/(\\d+)', SA, (u, b, id) => {
  const a = get('SELECT * FROM ariza WHERE id=?', id); kontrol(a, 'Kayıt bulunamadı', 404);
  const m = tarihAl(b.mudahale, 'Müdahale tarihi'); kontrol(m >= a.bildirim, 'Müdahale tarihi bildirimden önce olamaz');
  run('UPDATE ariza SET mudahale=?, yapilan=? WHERE id=?', m, metin(b.yapilan, 'Yapılan işlem', 1000, false), id);
});
rota('POST', '/api/ariza/(\\d+)/sil', SA, (u, b, id) => { run('DELETE FROM ariza WHERE id=?', id); });
// Bitmek üzere olan sözleşme için yeni alım talebi. Firma ve tutar talebe yazılmaz (birim görür).
rota('POST', '/api/sozlesmeler/(\\d+)/yenile', SA, (u, b, id) => tx(() => {
  const s = sozlesmeAl(id);
  kontrol(!s.yenileme_talep || !get('SELECT 1 FROM talep WHERE id=?', s.yenileme_talep), 'Bu sözleşme için yenileme talebi zaten açıldı');
  const kalan = (Date.parse(s.bitis) - Date.now()) / 864e5;
  const tid = Number(run('INSERT INTO talep(yil,olusturan,birim,konu,gerekce,oncelik,tarih) VALUES(?,?,?,?,?,?,?)', new Date().getFullYear(), u.id, s.birim, ('Bakım onarım yenileme: ' + s.konu).slice(0, 200), `Mevcut bakım onarım sözleşmesi ${s.bitis} tarihinde sona eriyor. Hizmetin devamı için yeni alım yapılacaktır.`, kalan <= 30 ? 'Acil' : 'Normal', simdi()).lastInsertRowid);
  kalemYaz(tid, [{ ad: ('Bakım onarım hizmeti: ' + s.konu).slice(0, 300), miktar: 1, birim: 'Hizmet', aciklama: s.kapsam.slice(0, 1000) }]);
  run('UPDATE sozlesme SET yenileme_talep=? WHERE id=?', tid, s.id);
  log(tid, u, 'Sözleşme yenileme talebi olarak oluşturuldu', 1);
  return { id: tid };
}));

const GENEL_TUR = ['genel', 'sozlesme', 'servis', 'fatura', 'diger'];
rota('GET', '/api/genel', SA, () => all('SELECT g.id,g.ad,g.tur,g.aciklama,g.boyut,g.yukleyen,g.zaman,g.sozlesme,s.konu AS sozlesme_konu FROM genel g LEFT JOIN sozlesme s ON s.id=g.sozlesme ORDER BY g.id DESC'));
rota('POST', '/api/genel', SA, (u, b) => tx(() => {
  kontrol(GENEL_TUR.includes(b.tur), 'Belge türü geçersiz');
  const soz = b.sozlesme ? sozlesmeAl(Number(b.sozlesme)).id : null;
  const ad = metin(b.ad, 'Dosya adı', 150).replace(/[\\/\r\n"]/g, '_');
  kontrol(UZANTI[ad.split('.').pop().toLowerCase()], 'Yalnız PDF, Word (DOC, DOCX, ODT), JPG, PNG, XLSX, CSV, TXT yüklenebilir');
  const veri = Buffer.from(String(b.veri || ''), 'base64');
  kontrol(veri.length > 0 && veri.length <= EK_SINIR, 'Dosya boş veya 5 MB üzerinde');
  run('INSERT INTO genel(sozlesme,ad,tur,aciklama,veri,boyut,yukleyen,zaman) VALUES(?,?,?,?,?,?,?,?)', soz, ad, b.tur, metin(b.aciklama, 'Açıklama', 300, false), veri, veri.length, u.ad, simdi());
}));
rota('POST', '/api/genel/(\\d+)/sil', SA, (u, b, id) => { run('DELETE FROM genel WHERE id=?', id); });

// ---- Sözleşme inceleme (4735 sayılı Kanun md. 7: sözleşmede bulunması zorunlu hususlar) ----
const SOZ_MADDE = [
  ['a', 'İşin adı, niteliği, türü ve miktarı', /is(in)? (adi|tanimi|konusu|niteligi)|sozlesmenin konusu|konu/],
  ['b', 'İdarenin adı ve adresi', /idare|universite|rektorlug/],
  ['c', 'Yüklenicinin adı/unvanı ve tebligat adresi', /yuklenici|firma/],
  ['d', 'Alt yüklenicilere ilişkin hüküm', /alt yuklenici|taseron/],
  ['e', 'Sözleşme bedeli, türü ve süresi', /(sozlesme )?bedel|sozlesme sures|sure/],
  ['f', 'Ödeme yeri, şartları ve avans', /odeme|avans/],
  ['g', 'Fiyat farkı', /fiyat fark/],
  ['h', 'Ulaşım, sigorta, vergi, resim, harç giderleri ve kimin ödeyeceği', /damga vergisi|vergi|resim|harc|sigorta|nakliye|ulasim/],
  ['j', 'Montaj, işletmeye alma, eğitim, bakım-onarım, yedek parça şartları', /montaj|kurulum|bakim|onarim|yedek parca|egitim/],
  ['k', 'Kesin teminat miktarı ve iadesi', /kesin teminat|teminat/],
  ['l', 'Garanti süresi ve şartları', /garanti/],
  ['m', 'İşin yapılma yeri, teslim şekli ve şartları', /teslim|isin yapilacagi yer|yapilma yeri/],
  ['n', 'Gecikme halinde alınacak cezalar', /gecikme cezasi|gecikme halinde|ceza/],
  ['o', 'Mücbir sebepler, süre uzatımı, iş artışı/eksilişi', /mucbir|sure uzat|is artis|is eksilis/],
  ['p', 'Denetim, muayene ve kabul şartları', /muayene|kabul|denetim/],
  ['s', 'Sözleşmede değişiklik yapılma şartları', /sozlesmede degisiklik|degisiklik|ek sozlesme/],
  ['t', 'Sözleşmenin feshine ilişkin şartlar', /fesih|feshi/],
  ['u', 'Yüklenicinin çalıştıracağı personele ilişkin sorumluluklar', /personel|calistir|isci/],
  ['v', 'İhale dokümanının (şartname vb.) sözleşme eki olduğu', /sozlesmenin eki|ekleri|sartname|ihale dokuman/],
  ['y', 'Anlaşmazlıkların çözümü', /uyusmazlik|anlasmazlik|mahkeme|icra daire/],
];
const sade = t => String(t).toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
function zipDosya(buf, ad) {
  let p = buf.length - 22;
  while (p >= 0 && buf.readUInt32LE(p) !== 0x06054b50) p--;
  kontrol(p >= 0, 'Dosya okunamadı');
  const n = buf.readUInt16LE(p + 10); p = buf.readUInt32LE(p + 16);
  for (let i = 0; i < n && buf.readUInt32LE(p) === 0x02014b50; i++) {
    const yontem = buf.readUInt16LE(p + 10), boyut = buf.readUInt32LE(p + 20), a = buf.readUInt16LE(p + 28), x = buf.readUInt16LE(p + 30), y = buf.readUInt16LE(p + 32), yer = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + a) === ad) {
      const bas = yer + 30 + buf.readUInt16LE(yer + 26) + buf.readUInt16LE(yer + 28), ham = buf.subarray(bas, bas + boyut);
      return yontem === 8 ? require('node:zlib').inflateRawSync(ham, { maxOutputLength: 30e6 }) : ham;
    }
    p += 46 + a + x + y;
  }
  return null;
}
function belgeMetni(ad, veri) {
  const uz = ad.split('.').pop().toLowerCase();
  if (uz === 'txt') return veri.toString('utf8');
  const xml = (uz === 'docx' ? zipDosya(veri, 'word/document.xml') : uz === 'odt' ? zipDosya(veri, 'content.xml') : null)?.toString('utf8');
  if (xml == null) return null;
  return xml.replace(/<\/(w:p|text:p|text:h)>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
rota('GET', '/api/sozlesme-maddeleri', SA, () => SOZ_MADDE.map(([id, ad]) => ({ id, ad })));
rota('GET', '/api/genel/(\\d+)/tara', SA, (u, b, id) => {
  const g = get('SELECT ad,veri FROM genel WHERE id=?', id); kontrol(g, 'Dosya bulunamadı', 404);
  let metin_;
  try { metin_ = belgeMetni(g.ad, Buffer.from(g.veri)); } catch { metin_ = null; }
  if (metin_ == null || metin_.trim().length < 50) return { okundu: false, uzanti: g.ad.split('.').pop().toLowerCase() };
  const t = sade(metin_);
  return { okundu: true, karakter: t.length, bulunan: Object.fromEntries(SOZ_MADDE.map(([k, , re]) => [k, re.test(t)])) };
});
rota('POST', '/api/sozlesmeler/(\\d+)/kontrol', SA, (u, b, id) => {
  const s = sozlesmeAl(id), mevcut = JSON.parse(s.kontrol || '{}');
  kontrol(typeof b.madde === 'string' && (SOZ_MADDE.some(m => m[0] === b.madde) || b.madde === 'ihale_uyum'), 'Madde geçersiz');
  kontrol(['', 'var', 'yok', 'yok_gerekmez'].includes(b.durum), 'Durum geçersiz');
  if (b.durum) mevcut[b.madde] = b.durum; else delete mevcut[b.madde];
  run('UPDATE sozlesme SET kontrol=? WHERE id=?', JSON.stringify(mevcut), s.id);
});
// İhale dosyası kontrol listesi: elle işaretlenen maddeler
rota('POST', '/api/talepler/(\\d+)/dosya', SA, (u, b, id) => {
  const t = talepAl(u, id), mevcut = JSON.parse(t.dosya || '{}');
  kontrol(typeof b.madde === 'string' && /^[a-z0-9_]{1,30}$/.test(b.madde), 'Madde geçersiz');
  if (b.yapildi) mevcut[b.madde] = simdi(); else delete mevcut[b.madde];
  run('UPDATE talep SET dosya=? WHERE id=?', JSON.stringify(mevcut), t.id);
});

// ---- İşlem kayıtları (denetim izi): kim, ne zaman, ne yaptı. İçerik/parola kaydedilmez. ----
const ETIKETLER = [[/^\/api\/talepler$/, 'Yeni talep oluşturuldu'], [/^\/api\/talepler\/(\d+)\/durum$/, 'Talep $1 durumu değiştirildi'], [/^\/api\/talepler\/(\d+)\/teklif$/, 'Talep $1 teklif kaydedildi'], [/^\/api\/talepler\/(\d+)\/ek$/, 'Talep $1 dosya yüklendi'], [/^\/api\/talepler\/(\d+)\/dosya$/, 'Talep $1 kontrol listesi güncellendi'], [/^\/api\/talepler\/(\d+)\/sartname/, 'Talep $1 şartname işlemi'], [/^\/api\/talepler\/(\d+)\/resmi/, 'Talep $1 resmi sistem bilgileri'], [/^\/api\/talepler\/(\d+)/, 'Talep $1 güncellendi'], [/^\/api\/firmalar/, 'Firma kaydedildi'], [/^\/api\/kullanicilar/, 'Kullanıcı işlemi'], [/^\/api\/ayarlar/, 'Ayarlar değiştirildi'], [/^\/api\/sozlesmeler\/toplu$/, 'Sözleşmeler toplu yüklendi'], [/^\/api\/sozlesmeler/, 'Sözleşme işlemi'], [/^\/api\/genel/, 'Genel evrak işlemi'], [/^\/api\/parola$/, 'Parola değiştirildi'], [/^\/api\/sablonlar/, 'Şablon işlemi']];
function denetle(kim, ne, ip = '') { try { run('INSERT INTO denetim(zaman,kim,ne,ip) VALUES(?,?,?,?)', simdi(), String(kim).slice(0, 100), String(ne).slice(0, 200), String(ip).slice(0, 60)); } catch { /* kayıt hatası işlemi durdurmaz */ } }
const etiketle = (yontem, yol) => { for (const [re, ad] of ETIKETLER) { const m = re.exec(yol); if (m) return ad.replace('$1', m[1] || '') + (yontem === 'DELETE' ? ' (silme)' : ''); } return `${yontem} ${yol}`; };
rota('GET', '/api/denetim', SA, () => all('SELECT zaman,kim,ne,ip FROM denetim ORDER BY id DESC LIMIT 500'));

const OTURUM_MS = 8 * 3600e3, denemeler = new Map();
const cerez = r => /(?:^|;\s*)oturum=([\w-]+)/.exec(r.headers.cookie || '')?.[1];
function kim(req) {
  const c = cerez(req); if (!c) return null;
  const u = get('SELECT k.*, o.token AS oturum FROM oturum o JOIN kullanici k ON k.id=o.kullanici WHERE o.token=? AND o.son>? AND k.aktif=1', ozet(c), Date.now());
  return u || null;
}
function govde(req, sinir = 300000) {
  return new Promise((ok, red) => {
    let n = 0; const p = [];
    req.on('data', d => { n += d.length; if (n > sinir) { red(new Hata('İstek çok büyük', 413)); req.destroy(); } else p.push(d); });
    req.on('end', () => { try { ok(p.length ? JSON.parse(Buffer.concat(p).toString('utf8')) || {} : {}); } catch { red(new Hata('Geçersiz veri')); } });
    req.on('error', red);
  });
}
const STATIK = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/ek.js': ['ek.js', 'text/javascript'], '/soz.js': ['soz.js', 'text/javascript'], '/ihale.js': ['ihale.js', 'text/javascript'] };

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
      b = await govde(req, /^\/api\/(talepler\/\d+\/(ek|teklif)|genel)$/.test(yol) && kim(req) ? 7.5e6 : 300000);
    }
    const secure = process.env.HTTPS === '1' ? '; Secure' : '';
    if (req.method === 'POST' && yol === '/api/giris') {
      const kadi = String(b.kadi || '').trim().toLowerCase().slice(0, 50), anahtar = req.socket.remoteAddress + '|' + kadi;
      const d = denemeler.get(anahtar);
      kontrol(!(d && d.n >= 5 && Date.now() - d.t < 15 * 60e3), 'Çok fazla deneme. 15 dakika bekleyin.', 429);
      const k = get('SELECT * FROM kullanici WHERE kadi=? AND aktif=1', kadi);
      if (!k || !dogru(String(b.parola || ''), k.parola)) {
        denemeler.set(anahtar, { n: d && Date.now() - d.t < 15 * 60e3 ? d.n + 1 : 1, t: Date.now() });
        denetle(kadi || '-', 'Hatalı giriş denemesi', req.socket.remoteAddress);
        throw new Hata('Kullanıcı adı veya parola yanlış', 401);
      }
      denemeler.delete(anahtar);
      denetle(k.ad, 'Giriş yapıldı', req.socket.remoteAddress);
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
    const dosya = req.method === 'GET' && /^\/api\/ek\/(\d+)$/.exec(yol);
    if (dosya) {
      kontrol(!u.degistirmeli, 'Önce parolanızı değiştirin', 403);
      const x = get('SELECT * FROM ek WHERE id=?', Number(dosya[1])); kontrol(x, 'Dosya yok', 404);
      talepAl(u, x.talep); kontrol(EK_TURLERI[u.rol].includes(x.tur), 'Dosya yok', 404);
      denetle(u.ad, `Dosya indirildi: talep ${x.talep} / ${x.ad}`, req.socket.remoteAddress);
      res.writeHead(200, { 'Content-Type': UZANTI[x.ad.split('.').pop().toLowerCase()], 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(x.ad)}` });
      return res.end(Buffer.from(x.veri));
    }
    const genel = req.method === 'GET' && /^\/api\/genel\/(\d+)$/.exec(yol);
    if (genel) {
      kontrol(u.rol === 'satinalma' && !u.degistirmeli, 'Yetkiniz yok', 403);
      const x = get('SELECT * FROM genel WHERE id=?', Number(genel[1])); kontrol(x, 'Dosya yok', 404);
      denetle(u.ad, `Genel evrak indirildi: ${x.ad}`, req.socket.remoteAddress);
      res.writeHead(200, { 'Content-Type': UZANTI[x.ad.split('.').pop().toLowerCase()], 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(x.ad)}` });
      return res.end(Buffer.from(x.veri));
    }
    for (const r of rotalar) {
      const m = r.re.exec(yol);
      if (!m || r.m !== req.method) continue;
      kontrol(r.roller.includes(u.rol), 'Yetkiniz yok', 403);
      kontrol(!u.degistirmeli || ['/api/ben', '/api/parola'].includes(yol), 'Önce parolanızı değiştirin', 403);
      const sonuc = r.fn(u, b, Number(m[1]));
      if (req.method !== 'GET') denetle(u.ad, etiketle(req.method, yol), req.socket.remoteAddress);
      return yolla(200, sonuc);
    }
    throw new Hata('Bulunamadı', 404);
  } catch (e) {
    if (!(e instanceof Hata)) console.error(e);
    if (!res.headersSent) yolla(e instanceof Hata ? e.kod : 500, { hata: e instanceof Hata ? e.message : 'Sunucu hatası' });
  }
});
if (require.main === module) sunucu.listen(PORT, HOST, () => console.log(`http://${HOST}:${PORT}`));
module.exports = { sunucu, hesapla };
