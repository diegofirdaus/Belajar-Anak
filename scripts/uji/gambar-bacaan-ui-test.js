// Uji: foto halaman materi bertabel bergambar (Seni Budaya) di mode "Buat dari bacaan" → bacaan tersalin
// + gambar materi terdaftar → soal bergambar dengan potongan gambar otomatis → tersimpan → anak melihat gambarnya. Layar 390px.
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = 'http://localhost:3100';
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + x : ''}`); if (!c) fail++; };

(async () => {
  const email = `gbacaan${Date.now()}@contoh.id`;
  const idp = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestUri: 'http://localhost', returnSecureToken: true, postBody: 'providerId=google.com&id_token=' + encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true })) }) })).json();
  const api = (path, body, sesi) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + idp.idToken, ...(sesi ? { 'x-admin-sesi': sesi } : {}) }, body: JSON.stringify(body) }).then((r) => r.json());
  await api('/api/admin/pin', { pin: '1234' });
  const raka = (await api('/api/pemain', { name: 'Raka', kelas: 5, theme: 'blok' })).player;
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const galat = [];
  p.on('pageerror', (e) => galat.push(String(e)));
  await p.goto(BASE + '/mulai');
  await p.getByRole('button', { name: 'Masuk dengan Google' }).waitFor();
  await p.evaluate((e) => window.__masukUji(e), email);
  await p.waitForURL(/\/(pemain|kenalan)/);
  // Halaman tiruan: kiri merah (gambar 1), kanan biru (gambar 2).
  const foto = Buffer.from(await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 1000;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 1000);
    g.fillStyle = '#d00'; g.fillRect(100, 200, 300, 300);
    g.fillStyle = '#00d'; g.fillRect(500, 200, 400, 300);
    for (let i = 0; i < 30; i++) { g.fillStyle = `hsl(${i * 12},50%,60%)`; g.fillRect(20 + (i % 6) * 160, 560 + Math.floor(i / 6) * 80, 120, 50); }
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');

  await p.goto(BASE + '/admin');
  await p.getByLabel('PIN admin', { exact: true }).fill('1234');
  await p.getByRole('button', { name: 'Masuk' }).click();
  await p.locator('.tab', { hasText: 'Soal pilihan' }).click();
  await p.getByRole('button', { name: '+ Tambah soal pilihan' }).click();
  await p.locator('.seg label', { hasText: 'Buat dari bacaan' }).click();
  await p.getByLabel('Mata pelajaran').selectOption('Seni Budaya');
  await p.locator('.foto-soal input[type=file]').setInputFiles([{ name: 'simpul.jpg', mimeType: 'image/jpeg', buffer: foto }]);
  await p.locator('.toast', { hasText: 'Bacaan dari 1 foto sudah masuk' }).waitFor();
  ok((await p.getByLabel('Bacaan atau materi').inputValue()).includes('| Simpul hidup |'), 'tabel materi tersalin ke kolom bacaan');
  ok((await p.locator('.form-msg').innerText()).includes('2 gambar materi ditemukan'), 'catatan: gambar materi ditemukan');
  await p.getByLabel('Soal pilihan ganda').fill('4');
  await p.getByLabel('Soal esai').fill('0');
  await p.getByRole('button', { name: 'Buat soal dari bacaan' }).click();
  await p.locator('.toast', { hasText: /^4 soal dibuat dari bacaan/ }).waitFor();
  const gambar = p.locator('.gambar-editor img');
  await p.waitForFunction(() => [...document.querySelectorAll('.gambar-editor img')].filter((i) => i.complete && i.naturalWidth).length >= 2);
  const ukuran = await gambar.evaluateAll((xs) => [...new Set(xs.map((i) => `${i.naturalWidth}x${i.naturalHeight}`))]);
  ok(ukuran.length === 2 && ukuran.includes('300x300') && ukuran.includes('300x400'), 'soal 1 & 2: potongan otomatis sesuai kotak; gambar 2 diputar 90° (AI: halaman miring)', ukuran.join(','));
  // Tombol Putar: gambar soal 2 diputar lagi 90° → 400x300.
  await p.locator('.gambar-editor').nth(1).getByRole('button', { name: 'Putar ↻' }).click();
  await p.waitForFunction(() => { const i = document.querySelectorAll('.gambar-editor')[1]?.querySelector('img'); return i && i.complete && i.naturalWidth === 400 && i.naturalHeight === 300; });
  ok(true, 'tombol Putar memutar gambar soal 90°');
  const warna = await gambar.evaluateAll((xs) => [...new Map(xs.map((i) => [i.src, i])).values()].map((i) => {
    const c = document.createElement('canvas'); c.width = 10; c.height = 10; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 10, 10);
    const [r, , bl] = g.getImageData(5, 5, 1, 1).data; return r > bl ? 'merah' : 'biru';
  }));
  ok(warna.join() === 'merah,biru', 'gambar yang dipotong sesuai nomor gambar', warna.join());
  ok((await p.getByText('Perhatikan gambar!').count()) >= 2 && (await p.getByText('Menurut bacaan, soal 4?').count()) === 1 && (await p.locator('.gambar-editor img').count()) >= 2, 'soal bergambar & soal biasa (nomor gambar tak dikenal → tanpa gambar)');
  await p.screenshot({ path: `${out}/gambar-bacaan-editor.png`, fullPage: true });
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'editor: tanpa geser horizontal');
  await p.getByLabel('Judul paket').fill('Simpul');
  await p.getByRole('button', { name: 'Simpan soal pilihan' }).click();
  await p.getByRole('button', { name: '+ Tambah soal pilihan' }).waitFor();

  // ---------- Anak: soal bergambar ----------
  await p.goto(`${BASE}/main/${raka.id}`);
  await p.getByText(/Riwayat latihan/).waitFor();
  await p.waitForTimeout(400);
  await p.getByLabel('Mata pelajaran').selectOption('Seni Budaya');
  await p.locator('.seg label', { hasText: '★ Soal pilihan' }).click();
  await p.locator('.set-card', { hasText: 'Simpul' }).getByRole('button', { name: 'Kerjakan' }).click();
  await p.locator('.qtext').waitFor();
  ok((await p.locator('.qtext').innerText()).includes('Perhatikan gambar!'), 'anak: soal pertama soal bergambar');
  await p.waitForFunction(() => [...document.querySelectorAll('main img')].some((i) => i.complete && i.naturalWidth >= 300));
  ok(true, 'anak: gambar materi tampil di soal');
  await p.screenshot({ path: `${out}/gambar-bacaan-anak.png`, fullPage: true });
  ok(galat.length === 0, 'tanpa error di konsol', galat.join(' | '));
  await b.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
  process.exit(fail ? 1 : 0);
})();
