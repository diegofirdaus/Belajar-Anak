// Uji tampilan tabel ("| sel | sel |") di soal, teks bersama (kartu bacaan), dan kartu "Cek dulu". Layar 390px.
// Butuh emulator dan build emulator di 3100.
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = 'http://localhost:3100';
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + x : ''}`); if (!c) fail++; };
const TABEL = 'Perhatikan tabel berikut :\n| No | Besaran | Satuan | Alat Ukur |\n| 1 | Panjang | Centimeter | Mistar |\n| 2 | Suhu | Kelvin | Thermometer |\n| 3 | Kuat Arus | Ampere | Mikrometer sekrup |\n| 4 | Massa | Kilogram | Neraca |\nBesaran pokok, alat ukur, dan satuan SI yang benar ditunjukkan nomor ....';
const STIM = 'Perhatikan beberapa pernyataan berikut!\nAsam | Basa\nmengubah lakmus biru menjadi merah | mengubah lakmus merah menjadi biru\npH < 7 | pH > 7';

(async () => {
  const email = `tabui${Date.now()}@contoh.id`;
  const idp = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestUri: 'http://localhost', returnSecureToken: true, postBody: 'providerId=google.com&id_token=' + encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true })) }) })).json();
  const api = (path, body, sesi) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + idp.idToken, ...(sesi ? { 'x-admin-sesi': sesi } : {}) }, body: JSON.stringify(body) }).then((r) => r.json());
  const sesi = (await api('/api/admin/pin', { pin: '1234' })).token;
  const anak = (await api('/api/pemain', { name: 'Raka', kelas: 7, theme: 'blok' })).player;
  const r = await api('/api/admin/soal-pilihan', { title: 'IPA Tabel', kelas: 7, subject: 'IPA', sourceText: 'x', acakPilihan: false, questions: [
    { q: TABEL, options: ['1 dan 2', '1 dan 3', '2 dan 4', '3 dan 4'], answer: 2, explain: '', keyGuessed: false, optionsAdded: false },
    { q: 'Pernyataan yang benar adalah ....', options: ['Asam pH < 7', 'Basa pH < 7', 'Asam membirukan lakmus', 'Semua salah'], answer: 0, explain: '', keyGuessed: false, optionsAdded: false, stimulus: STIM },
  ] }, sesi);

  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const galat = [];
  p.on('pageerror', (e) => galat.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && /hydrat|nest/i.test(m.text())) galat.push(m.text().slice(0, 200)); });
  await p.goto(BASE + '/mulai');
  await p.getByRole('button', { name: 'Masuk dengan Google' }).waitFor();
  await p.evaluate((e) => window.__masukUji(e), email);
  await p.waitForURL(/\/(pemain|kenalan)/);
  await p.goto(`${BASE}/main/${anak.id}`);
  await p.getByText(/Riwayat latihan/).waitFor();
  await p.waitForTimeout(400);
  await p.getByLabel('Mata pelajaran').selectOption('IPA');
  await p.locator('.seg label', { hasText: '★ Soal pilihan' }).click();
  await p.locator('.set-card', { hasText: 'IPA Tabel' }).getByRole('button', { name: 'Kerjakan' }).click();
  await p.locator('.qtext').waitFor();
  const t = p.locator('.qtext table');
  ok((await t.count()) === 1 && (await t.locator('thead th').allInnerTexts()).join('|') === 'No|Besaran|Satuan|Alat Ukur' && (await t.locator('tbody tr').count()) === 4, 'soal: tabel 4 kolom, judul kolom + 4 baris');
  ok((await p.locator('.qtext').innerText()).startsWith('Perhatikan tabel berikut') && (await p.locator('.qtext').innerText()).includes('ditunjukkan nomor'), 'teks sebelum & sesudah tabel tetap tampil');
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'halaman tidak bergeser ke samping (tabel menggulir di tempat)');
  await p.screenshot({ path: `${out}/tabel-soal.png`, fullPage: true });
  await p.locator('.opts .opt').nth(2).click();
  await p.locator('.fb').waitFor();
  await p.locator('.fb .btn').click();
  const ts = p.locator('.bacaan-teks table');
  ok((await ts.count()) === 1 && (await ts.locator('tr').count()) === 3 && (await ts.locator('th').allInnerTexts()).join('|') === 'Asam|Basa', 'teks bersama: tabel 2 kolom (tanpa garis tepi) tampil sebagai tabel', (await ts.locator('th').allInnerTexts()).join('|'));
  ok(await ts.evaluate((t) => t.getBoundingClientRect().width <= t.parentElement.getBoundingClientRect().width + 1), 'tabel muat di lebar layar (isi sel dibungkus, tidak terpotong)');
  await p.screenshot({ path: `${out}/tabel-bacaan.png`, fullPage: true });

  // Editor (kartu Cek dulu) — buka paket untuk diubah
  await p.goto(BASE + '/admin');
  await p.getByLabel('PIN admin', { exact: true }).fill('1234');
  await p.getByRole('button', { name: 'Masuk' }).click();
  await p.locator('.tab', { hasText: 'Soal pilihan' }).click();
  await p.locator('.set-card', { hasText: 'IPA Tabel' }).getByRole('button', { name: 'Ubah' }).click();
  await p.getByRole('heading', { name: 'Cek dulu sebelum simpan' }).waitFor();
  ok((await p.locator('.pv-q').first().locator('table tbody tr').count()) === 4, 'editor: tabel tampil di kartu Cek dulu');
  ok(galat.length === 0, 'tanpa error di konsol (termasuk HTML bertingkat salah)', galat.join(' | '));
  await b.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
  process.exit(fail ? 1 : 0);
})();
