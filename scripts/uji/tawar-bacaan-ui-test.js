// Uji: foto halaman materi diunggah di mode "Soal sudah ada" → tidak ada soal → tawaran "Buat soal dari bacaan ini"
// → pindah ke mode bacaan dan bacaan tersalin dari foto yang sama. Layar 390px.
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = 'http://localhost:3100';
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + x : ''}`); if (!c) fail++; };

(async () => {
  const email = `tawar${Date.now()}@contoh.id`;
  const idp = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestUri: 'http://localhost', returnSecureToken: true, postBody: 'providerId=google.com&id_token=' + encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true })) }) })).json();
  await fetch(BASE + '/api/admin/pin', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + idp.idToken }, body: JSON.stringify({ pin: '1234' }) });
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const galat = [];
  p.on('pageerror', (e) => galat.push(String(e)));
  await p.goto(BASE + '/mulai');
  await p.getByRole('button', { name: 'Masuk dengan Google' }).waitFor();
  await p.evaluate((e) => window.__masukUji(e), email);
  await p.waitForURL(/\/(pemain|kenalan)/);
  const foto = Buffer.from(await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 1200;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 1200);
    for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${i * 9},60%,50%)`; g.fillRect(40 + (i % 5) * 160, 40 + Math.floor(i / 5) * 140, 120, 100); }
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');

  await p.goto(BASE + '/admin');
  await p.getByLabel('PIN admin', { exact: true }).fill('1234');
  await p.getByRole('button', { name: 'Masuk' }).click();
  await p.locator('.tab', { hasText: 'Soal pilihan' }).click();
  await p.getByRole('button', { name: '+ Tambah soal pilihan' }).click();
  // Mapel "Lainnya": mock baca-foto mengembalikan 0 soal (halaman materi).
  await p.getByLabel('Mata pelajaran').selectOption('Lainnya');
  await p.locator('.foto-soal input[type=file]').setInputFiles([{ name: 'materi.jpg', mimeType: 'image/jpeg', buffer: foto }]);
  await p.getByRole('button', { name: 'Buat soal dari bacaan ini' }).waitFor();
  ok((await p.locator('.form-msg').innerText()).includes('Kalau isinya materi atau bacaan'), 'tanpa soal: pesan menyarankan membuat soal dari bacaan');
  await p.screenshot({ path: `${out}/tawar-bacaan.png`, fullPage: false });
  await p.getByRole('button', { name: 'Buat soal dari bacaan ini' }).click();
  await p.locator('.toast', { hasText: 'Bacaan dari 1 foto sudah masuk' }).waitFor();
  ok((await p.getByLabel('Bacaan atau materi').inputValue()).startsWith('Fotosintesis'), 'pindah ke mode bacaan, bacaan tersalin dari foto yang sama');
  ok(await p.getByRole('button', { name: 'Buat soal dari bacaan' }).isVisible() && (await p.getByRole('button', { name: 'Buat soal dari bacaan ini' }).count()) === 0, 'tombol tawaran hilang, tombol buat soal tampil');
  ok(galat.length === 0, 'tanpa error di konsol', galat.join(' | '));
  await b.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
  process.exit(fail ? 1 : 0);
})();
