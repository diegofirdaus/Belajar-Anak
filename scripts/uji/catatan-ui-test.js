// Uji tampilan "benar dengan catatan" (esai): kartu kuning, poin kurang sebagai "Bisa dilengkapi" (bukan ✗),
// titik progres kuning, dan rekap di hasil. Layar 390px. Butuh emulator, mock-claude, build emulator di 3100.
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = 'http://localhost:3100';
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + x : ''}`); if (!c) fail++; };

(async () => {
  const email = `catui${Date.now()}@contoh.id`;
  const idp = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestUri: 'http://localhost', returnSecureToken: true, postBody: 'providerId=google.com&id_token=' + encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true })) }) })).json();
  const api = (path, body, sesi) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + idp.idToken, ...(sesi ? { 'x-admin-sesi': sesi } : {}) }, body: JSON.stringify(body) }).then((r) => r.json());
  const sesi = (await api('/api/admin/pin', { pin: '1234' })).token;
  const anak = (await api('/api/pemain', { name: 'Zidane', kelas: 5, theme: 'blok' })).player;
  const esai = (q, wajib) => ({ q, options: [], answer: 0, explain: '', keyGuessed: false, optionsAdded: false, jenis: 'esai', esai: { contoh: 'His mom advised him to exercise, eat healthy food, and do relaxation exercises.', wajib, pelengkap: [] } });
  await api('/api/admin/soal-pilihan', { title: 'Jason', kelas: 5, subject: 'Bahasa Inggris', sourceText: 'x', acakPilihan: false, questions: [
    esai('What three things did his mom advise him to do every day?', ['He should exercise', 'He should eat healthy food', 'He should do relaxation exercises']),
    esai('What is the capital of Japan?', ['Tokyo is the capital']),
  ] }, sesi);

  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const galat = [];
  p.on('pageerror', (e) => galat.push(String(e)));
  await p.goto(BASE + '/mulai');
  await p.getByRole('button', { name: 'Masuk dengan Google' }).waitFor();
  await p.evaluate((e) => window.__masukUji(e), email);
  await p.waitForURL(/\/(pemain|kenalan)/);
  await p.goto(`${BASE}/main/${anak.id}`);
  await p.getByText(/Riwayat latihan/).waitFor();
  await p.waitForTimeout(400);
  await p.getByLabel('Mata pelajaran').selectOption('Bahasa Inggris');
  await p.locator('.seg label', { hasText: '★ Soal pilihan' }).click();
  await p.locator('.set-card', { hasText: 'Jason' }).getByRole('button', { name: 'Kerjakan' }).click();
  await p.getByLabel('Jawabanmu').fill('Take care of yourself, exercise and eathealthy food');
  await p.getByRole('button', { name: 'Periksa' }).click();
  await p.locator('.fb').waitFor();
  ok((await p.locator('.fb').getAttribute('class')).includes('catatan') && (await p.locator('.fb h3').innerText()).startsWith('Benar, Zidane!'), 'kartu kuning: "Benar, Zidane! Masih bisa dilengkapi sedikit."');
  const baris = await p.locator('.esai-hasil li').allInnerTexts();
  ok(baris.some((t) => t.startsWith('+ Bisa dilengkapi:')) && !baris.some((t) => t.startsWith('✗')), 'poin kurang: "Bisa dilengkapi", tanpa tanda silang', baris.join(' | '));
  ok(await p.locator('.fb .reward-pop').isVisible(), 'tetap dapat hadiah');
  await p.screenshot({ path: `${out}/catatan-anak.png`, fullPage: true });
  await p.locator('.fb .btn').click();
  ok((await p.locator('.dots i').first().getAttribute('class')) === 'catatan', 'titik progres soal 1: kuning');
  await p.getByLabel('Jawabanmu').fill('Osaka');
  await p.getByRole('button', { name: 'Periksa' }).click();
  await p.locator('.fb.bad').waitFor();
  await p.locator('.fb .btn').click();
  await p.locator('.rekap-hasil').waitFor();
  ok((await p.locator('.rekap-hasil').innerText()).replace(/\s+/g, ' ') === 'Benar 0 Benar dengan catatan 1 Salah 1' && (await p.locator('.big').innerText()).replace(/\s/g, '') === '1/2', 'hasil: rekap benar / dengan catatan / salah, skor 1/2', await p.locator('.rekap-hasil').innerText());
  await p.screenshot({ path: `${out}/catatan-hasil.png`, fullPage: true });
  ok(galat.length === 0, 'tanpa error di konsol', galat.join(' | '));
  await b.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
  process.exit(fail ? 1 : 0);
})();
