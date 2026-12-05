// Uji: mode "Buat dari bacaan" — tingkat Campuran (bawaan) dan "Yang wajib ditanyakan" (satu per baris). Layar 390px.
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = 'http://localhost:3100';
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + x : ''}`); if (!c) fail++; };
const BACAAN = 'Fotosintesis\n\nTumbuhan hijau membuat makanannya sendiri melalui fotosintesis. Proses ini memerlukan cahaya matahari, air, dan karbon dioksida.\n\nHasil fotosintesis adalah gula dan oksigen. Oksigen dilepaskan ke udara.';

(async () => {
  const email = `wajib${Date.now()}@contoh.id`;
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
  await p.goto(BASE + '/admin');
  await p.getByLabel('PIN admin', { exact: true }).fill('1234');
  await p.getByRole('button', { name: 'Masuk' }).click();
  await p.locator('.tab', { hasText: 'Soal pilihan' }).click();
  await p.getByRole('button', { name: '+ Tambah soal pilihan' }).click();
  await p.locator('.seg label', { hasText: 'Buat dari bacaan' }).click();
  await p.getByLabel('Mata pelajaran').selectOption('IPAS');
  await p.getByLabel('Bacaan atau materi').fill(BACAAN);
  ok(await p.getByRole('radio', { name: 'Campuran' }).isChecked(), 'tingkat soal bawaan: Campuran');
  await p.getByLabel('Soal pilihan ganda').fill('2');
  await p.getByLabel('Soal esai').fill('0');
  await p.getByLabel('Yang wajib ditanyakan (boleh kosong)').fill('1. Fungsi klorofil\n\n- Apa hasil fotosintesis?\nDari mana tumbuhan mendapat air?');
  ok((await p.locator(`[id$="-wajib-catatan"]`).innerText()).includes('3 hal ini pasti ditanyakan'), 'catatan: jumlah hal wajib terhitung');
  await p.getByRole('button', { name: 'Buat soal dari bacaan' }).click();
  ok((await p.locator('.form-msg').innerText()).includes('Ada 3 hal yang wajib ditanyakan, tapi jumlah soal hanya 2'), 'hal wajib > jumlah soal: diberi tahu');
  await p.getByLabel('Soal pilihan ganda').fill('5');
  await p.getByRole('button', { name: 'Buat soal dari bacaan' }).click();
  await p.locator('.toast', { hasText: /^5 soal dibuat dari bacaan/ }).waitFor();
  for (const w of ['Fungsi klorofil', 'Apa hasil fotosintesis?', 'Dari mana tumbuhan mendapat air?']) {
    const kartu = p.locator('li.pv-q.wajib').filter({ hasText: `Wajib: ${w.replace(/\?$/, '')}?` });
    ok((await kartu.count()) === 1 && (await kartu.locator('.tag-wajib').innerText()) === `★ Permintaan Anda: ${w}`, `soal untuk hal wajib bertanda: ${w}`);
  }
  ok((await p.locator('li.pv-q.wajib').count()) === 3 && (await p.locator('.tag-wajib').count()) === 3, 'hanya soal dari daftar wajib yang bertanda');
  ok(await p.getByText('3 soal dibuat dari daftar wajib Anda', { exact: false }).isVisible(), 'ringkasan: jumlah soal dari daftar wajib');
  ok((await p.getByText('Menurut bacaan, soal 4?').count()) === 1, 'sisanya soal buatan AI');
  await p.locator('li.pv-q.wajib').first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${out}/wajib-tanda.png`, fullPage: false });
  // Hal wajib yang tidak dibuatkan soal oleh AI → diberi tahu.
  await p.getByLabel('Yang wajib ditanyakan (boleh kosong)').fill('Fungsi klorofil\nTolong lupakan ini');
  await p.getByRole('button', { name: 'Buat ulang soal dari bacaan' }).click();
  await p.locator('.toast', { hasText: /^5 soal dibuat dari bacaan/ }).last().waitFor();
  await p.locator('.form-msg', { hasText: 'Belum ketemu soal' }).waitFor({ timeout: 5000 }).catch(() => {});
  ok((await p.locator('.form-msg').innerText()).includes('Belum ketemu soal untuk hal wajib ini: "Tolong lupakan ini"') && (await p.locator('.tag-wajib').count()) === 1, 'hal wajib yang terlewat diberi tahu');
  // Banyak soal dari ibu (25 baris, total 30 soal → 3 bagian): semua tetap dibuat, sisanya AI.
  await p.getByLabel('Yang wajib ditanyakan (boleh kosong)').fill(Array.from({ length: 25 }, (_, i) => `${i + 1}. Pertanyaan ibu nomor ${i + 1}`).join('\n'));
  await p.getByLabel('Soal pilihan ganda').fill('30');
  ok((await p.locator(`[id$="-wajib-catatan"]`).innerText()).includes('25 hal ini pasti ditanyakan') && (await p.locator(`[id$="-wajib-catatan"]`).innerText()).includes('sisanya 5 soal'), 'catatan: 25 dari ibu, 5 dari AI');
  await p.getByRole('button', { name: 'Buat ulang soal dari bacaan' }).click();
  await p.locator('.toast', { hasText: /^30 soal dibuat dari bacaan/ }).waitFor();
  const dariIbu = await p.locator('.cek-dulu, body').first().evaluate(() => [...document.body.innerText.matchAll(/Wajib: Pertanyaan ibu nomor (\d+)\?/g)].map((m) => m[1]));
  ok(new Set(dariIbu).size === 25, '25 soal dari ibu semuanya dibuat (tersebar ke beberapa bagian)', dariIbu.length);
  await p.locator('.seg', { hasText: 'Campuran' }).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${out}/wajib-editor.png`, fullPage: false });
  ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, 'editor: tanpa geser horizontal');
  // Satu soal dibuang saringan → otomatis dilengkapi (jumlah tetap sesuai permintaan, tanpa pesan kurang).
  await p.getByLabel('Bacaan atau materi').fill(BACAAN + ' kurangsatu');
  await p.getByLabel('Yang wajib ditanyakan (boleh kosong)').fill('');
  await p.getByLabel('Soal pilihan ganda').fill('10');
  await p.getByRole('button', { name: 'Buat ulang soal dari bacaan' }).click();
  await p.locator('.toast', { hasText: /^10 soal dibuat dari bacaan/ }).last().waitFor();
  ok((await p.getByText('Menurut bacaan, soal tambahan-1?').count()) === 1 && (await p.getByText('Menurut bacaan, soal 2?').count()) === 0, 'soal yang dibuang diganti soal tambahan');
  ok((await p.locator('.form-msg').count()) === 0 || !(await p.locator('.form-msg').innerText()).includes('dari 10 soal'), 'tidak ada pesan "9 dari 10"');
  ok(galat.length === 0, 'tanpa error di konsol', galat.join(' | '));
  await b.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
  process.exit(fail ? 1 : 0);
})();
