// Uji tampilan soal menjodohkan & isi gambar bernomor: editor (usulan potongan dengan nomor, ubah kunci),
// anak memilih pasangan dari daftar (layar 390px), hasil per pasangan, dan dasbor orang tua.
// Butuh emulator, mock-claude, build emulator di 3100.
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = 'http://localhost:3100';
const AXE = require.resolve('axe-core/axe.min.js', { paths: [process.cwd()] });
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + x : ''}`); if (!c) fail++; };

(async () => {
  const email = `jodohui${Date.now()}@contoh.id`;
  const idp = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestUri: 'http://localhost', returnSecureToken: true, postBody: 'providerId=google.com&id_token=' + encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true })) }) })).json();
  const api = (path, body, sesi) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + idp.idToken, ...(sesi ? { 'x-admin-sesi': sesi } : {}) }, body: JSON.stringify(body) }).then((r) => r.json());
  const sesi = (await api('/api/admin/pin', { pin: '1234' })).token;
  const anak = (await api('/api/pemain', { name: 'Sari', kelas: 5, theme: 'blok' })).player;

  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
  const galat = [];
  p.on('pageerror', (e) => galat.push(String(e)));
  const audit = async (nama) => {
    await p.addScriptTag({ path: AXE });
    const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => `${v.id} ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' ; ')}`));
    ok(r.length === 0, `axe: ${nama}`, r.join(' | '));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `tanpa gulir samping: ${nama}`);
  };
  await p.goto(BASE + '/mulai');
  await p.getByRole('button', { name: 'Masuk dengan Google' }).waitFor();
  await p.evaluate((e) => window.__masukUji(e), email);
  await p.waitForURL(/\/(pemain|kenalan)/);

  // Foto LKS buatan: gambar tumbuhan sederhana.
  const foto = Buffer.from(await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 1000;
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1000, 1000);
    g.fillStyle = '#2a8a2a'; g.fillRect(480, 250, 40, 600); g.fillStyle = '#e04080'; g.beginPath(); g.arc(500, 200, 80, 0, 7); g.fill();
    return c.toDataURL('image/png').split(',')[1];
  }), 'base64');

  // ---------- Editor ----------
  await p.goto(BASE + '/admin');
  await p.getByLabel('PIN admin', { exact: true }).fill('1234');
  await p.getByRole('button', { name: 'Masuk' }).click();
  await p.locator('.tab', { hasText: 'Soal pilihan' }).click();
  await p.getByRole('button', { name: '+ Tambah soal pilihan' }).click();
  await p.getByLabel('Untuk jenjang').selectOption('SD');
  await p.getByLabel('Kelas', { exact: true }).selectOption('5');
  await p.getByLabel('Mata pelajaran').selectOption('Seni Budaya');
  await p.locator('.foto-soal input[type=file]').setInputFiles([{ name: 'lks.png', mimeType: 'image/png', buffer: foto }]);
  await p.getByRole('heading', { name: 'Cek dulu sebelum simpan' }).waitFor();
  ok(await p.locator('.tag-esai', { hasText: 'Menjodohkan' }).count() === 2, 'dua soal bertanda "Menjodohkan"');
  ok(await p.locator('.potong-titik').count() === 3, 'usulan potongan menampilkan 3 nomor');
  await p.screenshot({ path: `${out}/jodoh-potong.png`, fullPage: true });
  // Geser nomor 3 sedikit, lalu pakai potongan.
  const t3 = await p.locator('.potong-titik').nth(2).boundingBox();
  await p.mouse.move(t3.x + 14, t3.y + 14); await p.mouse.down(); await p.mouse.move(t3.x + 40, t3.y + 4); await p.mouse.up();
  await p.getByRole('button', { name: 'Pakai gambar ini' }).click();
  await p.locator('.gambar-editor img').first().waitFor();
  // Potongan bernomor: ada piksel biru nomor di gambar.
  const biru = await p.locator('.gambar-editor img').first().evaluate((img) => {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 60 && d[i + 1] < 110 && d[i + 2] > 180) n++;
    return n;
  });
  ok(biru > 200, 'nomor biru tergambar di potongan', biru);
  // Kunci soal 1 diubah: Kelinci → Batang? Tidak ada; ubah kiri c ke "Wortel" tetap, ganti nama item kanan.
  const kartu1 = p.locator('.pv-q').first();
  ok(await kartu1.locator('.jodoh-kunci select').count() === 3, 'editor jodoh: 3 baris kiri dengan pilihan kunci');
  await kartu1.getByLabel('Soal 1, pilihan kanan 3').fill('Wortel segar');
  await kartu1.getByLabel('Soal 1, pasangan yang benar untuk a').selectOption({ label: '2) Rumput' });
  await kartu1.getByRole('button', { name: 'Hapus item kiri c soal 1' }).click();
  ok(await kartu1.locator('.jodoh-kunci select').count() === 2, 'hapus item kiri');
  ok(await p.locator('.stimulus-pratinjau table').isVisible() && !(await p.locator('.stimulus-ubah textarea').isVisible()), 'editor: tabel teks bersama tampil sebagai tabel, teks mentah tersembunyi');
  await p.locator('.stimulus-ubah summary').click();
  ok(await p.locator('.stimulus-ubah textarea').isVisible(), 'editor: "Ubah teks bersama" membuka teks mentah');
  await audit('editor jodoh');
  await p.screenshot({ path: `${out}/jodoh-editor.png`, fullPage: true });
  await p.getByLabel('Judul paket').fill('Tumbuhan & hewan');
  await p.getByRole('button', { name: 'Simpan soal pilihan' }).click();
  await p.getByText(/Tersimpan/).waitFor();

  // ---------- Anak ----------
  await p.goto(`${BASE}/main/${anak.id}`);
  await p.getByText(/Riwayat latihan/).waitFor();
  await p.waitForTimeout(400);
  await p.getByLabel('Mata pelajaran').selectOption('Seni Budaya');
  await p.locator('.seg label', { hasText: '★ Soal pilihan' }).click();
  await p.locator('.set-card').first().getByRole('button', { name: 'Kerjakan' }).click();
  await p.locator('.jodoh-jawab').waitFor();
  ok(await p.locator('.jodoh-jawab select').count() === 2, 'anak: satu daftar pilihan per item kiri');
  await p.getByRole('button', { name: 'Periksa' }).click();
  ok((await p.locator('.form-msg').innerText()).includes('Pilih pasangan'), 'belum lengkap → diminta memilih semua');
  await p.getByLabel('a Sapi').selectOption('Rumput');
  await p.getByLabel('b Kucing').selectOption('Wortel segar');
  await audit('anak jodoh');
  await p.getByRole('button', { name: 'Periksa' }).click();
  await p.locator('.fb').waitFor();
  ok((await p.locator('.fb').getAttribute('class')).includes('catatan') && (await p.locator('.fb h3').innerText()).includes('1 dari 2 pasangan'), 'sebagian tepat: kartu kuning "1 dari 2 pasangan"', await p.locator('.fb h3').innerText());
  ok((await p.locator('.fb .esai-hasil li').allInnerTexts()).join('|').includes('Kucing: yang benar Ikan'), 'menunjukkan pasangan yang benar');
  ok(await p.locator('.jodoh-baris.no').count() === 1 && await p.locator('.jodoh-baris.ok').count() === 1, 'tanda ✓/✗ per baris');
  await p.screenshot({ path: `${out}/jodoh-anak.png`, fullPage: true });
  await p.locator('.fb .btn').click();
  // Soal 2: isi gambar bernomor.
  await p.locator('.jodoh-jawab').waitFor();
  await p.locator('section.card img').first().waitFor();
  ok(await p.locator('section.card img').first().isVisible() && (await p.locator('.jodoh-baris label').first().innerText()).includes('Nomor 1'), 'isi gambar: gambar + "Nomor 1"');
  await p.getByLabel('a Nomor 1').selectOption('Bunga');
  await p.getByLabel('b Nomor 2').selectOption('Daun');
  await p.getByLabel('c Nomor 3').selectOption('Akar');
  await p.getByRole('button', { name: 'Periksa' }).click();
  await p.locator('.fb').waitFor();
  ok(!(await p.locator('.fb').getAttribute('class')).includes('catatan') && !(await p.locator('.fb').getAttribute('class')).includes('bad') && (await p.locator('.fb').innerText()).includes('Semua pasangan tepat'), 'semua tepat: kartu hijau');
  await p.screenshot({ path: `${out}/jodoh-gambar.png`, fullPage: true });
  await p.locator('.fb .btn').click();
  // Soal 3: isian tabel (esai) dengan tabel di bacaan.
  await p.locator('.bacaan table').waitFor();
  ok(true, 'isian tabel: tabel tampil di bacaan');
  ok(galat.length === 0, 'tanpa error di konsol', galat.join(' | '));
  await b.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
  process.exit(fail ? 1 : 0);
})();
