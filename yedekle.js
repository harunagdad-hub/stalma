// Çalışan veritabanının tutarlı kopyasını alır:  node yedekle.js
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), path = require('node:path');
const kaynak = process.env.DB_FILE || path.join(__dirname, 'veri.db');
if (!fs.existsSync(kaynak)) throw new Error('Veritabanı bulunamadı: ' + kaynak);
const klasor = path.join(__dirname, 'yedek'); fs.mkdirSync(klasor, { recursive: true });
const hedef = path.join(klasor, `veri-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
new DatabaseSync(kaynak).prepare('VACUUM INTO ?').run(hedef);
console.log('Yedek:', hedef);
