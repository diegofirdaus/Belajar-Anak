// Uji "benar dengan catatan" pada soal esai: sebagian poin wajib → benar (hadiah) + catatan; konteks bacaan ikut
// ke pemeriksa; pemeriksa memakai Sonnet. Butuh emulator, mock-claude (log di argv[2]), next start.
import fs from 'node:fs';
const APP = 'http://localhost:3100';
const LOG = process.argv[2];
let fail = 0;
const ok = (c, n, x = '') => { console.log(`${c ? 'LULUS' : 'GAGAL'}  ${n}${x !== '' ? '  ' + JSON.stringify(x) : ''}`); if (!c) fail++; };
const user = async (email) => {
  const j = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'rahasia123', returnSecureToken: true }) })).json();
  return { token: j.idToken };
};
const post = (p, t, b, s) => fetch(APP + p, { method: 'POST', body: JSON.stringify(b), headers: { 'content-type': 'application/json', authorization: `Bearer ${t}`, ...(s ? { 'x-admin-sesi': s } : {}) } }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const terakhir = () => { const b = fs.readFileSync(LOG, 'utf8').trim().split('\n'); return JSON.parse(b[b.length - 1]).body; };
const isi = (b) => (typeof b.messages[0].content === 'string' ? b.messages[0].content : b.messages[0].content.map((x) => x.text ?? '').join('\n'));

const A = await user(`cat${Date.now()}@contoh.id`);
const sesi = (await post('/api/admin/pin', A.token, { pin: '1234' })).body.token;
const anak = (await post('/api/pemain', A.token, { name: 'Zidane', kelas: 5, theme: 'blok' })).body.player;
const CERITA = 'Jason was worried. He had a lot of homework and his final exams were starting in six weeks.';
const esai = (q, wajib, stimulus) => ({ q, options: [], answer: 0, explain: '', keyGuessed: false, optionsAdded: false, jenis: 'esai', esai: { contoh: 'contoh', wajib, pelengkap: [] }, ...(stimulus ? { stimulus } : {}) });
const paket = (await post('/api/admin/soal-pilihan', A.token, {
  title: 'Jason', kelas: 5, subject: 'Bahasa Inggris', sourceText: 'x', acakPilihan: false,
  questions: [
    esai('What three things did his mom advise?', ['He should exercise', 'He should eat healthy food', 'He should do relaxation exercises'], CERITA),
    esai('Why was Jason worried?', ['Jason was worried about homework', 'Jason was worried about exams'], CERITA),
    esai('What is the capital of Japan?', ['Tokyo is the capital']),
    { q: '2 + 2 = ?', options: ['3', '4', '5', '6'], answer: 1, explain: '', keyGuessed: false, optionsAdded: false },
  ],
}, sesi)).body.paket;
const s = (await post('/api/soal/pilihan', A.token, { pemainId: anak.id, setId: paket.id })).body;
const jawab = (nomor, b) => post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor, ...b });

// Sebagian poin wajib (2 dari 3) → benar dengan catatan, dapat hadiah
let r = await jawab(0, { teks: 'Take care of yourself, exercise and eathealthy food' });
let b = terakhir();
ok(r.status === 200 && r.body.benar === true && r.body.esai.catatan === true && r.body.hadiah, 'sebagian poin wajib → benar dengan catatan + hadiah', r.body.esai?.poin.map((p) => p.ada));
ok(r.body.esai.poin.filter((p) => p.ada).length >= 1 && r.body.esai.poin.some((p) => !p.ada), 'poin yang kurang tetap tercatat (untuk "Bisa dilengkapi")');
ok(b.model === 'claude-sonnet-5-5' && b.output_config.effort === 'low' && isi(b).includes(CERITA) && isi(b).includes('makna yang tersirat dari konteks'), 'pemeriksa: Sonnet, effort low, bacaan ikut, aturan makna tersirat');

// Semua poin → benar penuh; tidak ada poin → salah
r = await jawab(1, { teks: 'He had so much homework and the exams were starting' });
ok(r.body.benar === true && !r.body.esai.catatan, 'semua poin wajib → benar penuh');
r = await jawab(2, { teks: 'Osaka maybe' });
ok(r.body.benar === false && !r.body.esai.catatan, 'tidak ada poin wajib → salah');
r = await jawab(3, { pilihan: 1 });
ok(r.body.benar === true && r.body.akhir?.benar === 3 && r.body.akhir.n === 4, 'akhir sesi: benar dengan catatan ikut dihitung benar (3/4)', r.body.akhir);

console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
process.exit(fail ? 1 : 0);
