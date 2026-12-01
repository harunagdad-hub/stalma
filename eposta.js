'use strict';
// Küçük SMTP istemcisi. SMTP_HOST tanımlı değilse hiçbir şey göndermez.
const net = require('node:net'), tls = require('node:tls');
const gecerli = a => /^[^\s<>@,;:"]+@[^\s<>@,;:"]+\.[^\s<>@,;:"]+$/.test(a || '');
const b64 = s => Buffer.from(s, 'utf8').toString('base64');

async function gonder(kime, konu, metin, env = process.env) {
  const host = env.SMTP_HOST, port = Number(env.SMTP_PORT || 465), kimden = env.SMTP_GONDEREN || env.SMTP_KULLANICI;
  if (!host || !gecerli(kime) || !gecerli(kimden)) return false;
  // Şifresiz bağlantı yalnız aynı makinedeki sunucu/test için.
  const sifresiz = env.SMTP_SIFRESIZ === '1' && ['127.0.0.1', 'localhost'].includes(host);
  let soket, tampon = '', bekleyen = null, hata = null;
  const isle = () => {
    const m = /^(?:\d{3}-.*\r\n)*(\d{3}) .*\r\n/.exec(tampon);
    if (m && bekleyen) { tampon = tampon.slice(m[0].length); const b = bekleyen; bekleyen = null; b.ok(Number(m[1])); }
  };
  const bagla = s => {
    soket = s;
    s.setTimeout(15000, () => s.destroy(new Error('SMTP zaman aşımı')));
    s.on('data', d => { tampon += d; isle(); });
    s.on('error', e => { hata = e; bekleyen?.red(e); });
    s.on('close', () => { hata ||= new Error('SMTP bağlantısı kapandı'); bekleyen?.red(hata); });
  };
  const cevap = () => new Promise((ok, red) => { if (hata) return red(hata); bekleyen = { ok, red }; isle(); });
  const de = async (satir, beklenen) => { if (satir !== null) soket.write(satir + '\r\n'); const k = await cevap(); if (k !== beklenen) throw new Error('SMTP yanıtı ' + k); };
  try {
    const dogrudanTls = !sifresiz && port === 465;
    bagla(dogrudanTls ? tls.connect({ host, port, servername: host }) : net.connect({ host, port }));
    await de(null, 220); await de('EHLO says', 250);
    if (!sifresiz && !dogrudanTls) {
      await de('STARTTLS', 220);
      soket.removeAllListeners('data'); soket.removeAllListeners('close'); soket.setTimeout(0);
      bagla(tls.connect({ socket: soket, servername: host }));
      await de('EHLO says', 250);
    }
    if (env.SMTP_KULLANICI) { await de('AUTH LOGIN', 334); await de(b64(env.SMTP_KULLANICI), 334); await de(b64(env.SMTP_PAROLA || ''), 235); }
    await de(`MAIL FROM:<${kimden}>`, 250); await de(`RCPT TO:<${kime}>`, 250); await de('DATA', 354);
    await de([`From: <${kimden}>`, `To: <${kime}>`, `Subject: =?UTF-8?B?${b64(konu.slice(0, 120))}?=`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', ...b64(metin).match(/.{1,76}/g), '.'].join('\r\n'), 250);
    soket.write('QUIT\r\n');
    return true;
  } finally { soket?.end(); }
}
module.exports = { gonder, gecerli };
