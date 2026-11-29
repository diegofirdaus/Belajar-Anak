// Uji PDF panjang per rentang halaman, paket sampai 100 soal, dan mapel Seni Budaya.
// Butuh emulator, mock-claude (log di argv[2]), next start.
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
const teksTerakhir = () => { const b = fs.readFileSync(LOG, 'utf8').trim().split('\n'); return JSON.parse(b[b.length - 1]).body.messages[0].content.find((x) => x.type === 'text').text; };
const pdf = Buffer.from(`%PDF-1.4\n% soal\n${'x'.repeat(300)}\n%%EOF`).toString('base64');

const A = await user(`sb${Date.now()}@contoh.id`);
const sesi = (await post('/api/admin/pin', A.token, { pin: '1234' })).body.token;

let r = await post('/api/admin/baca-foto', A.token, { kelas: 7, mapel: 'Seni Budaya', pdf: { data: pdf }, halaman: { dari: 3, sampai: 4 } }, sesi);
ok(r.status === 200 && r.body.soal.map((q) => q.q).join('|') === 'Soal halaman 3?|Soal halaman 4?' && teksTerakhir().includes('DIMULAI di halaman 3–4') && teksTerakhir().includes('mata pelajaran Seni Budaya'), 'PDF rentang halaman 3–4 (Seni Budaya)', r.body?.soal?.map((q) => q.q));
r = await post('/api/admin/baca-foto', A.token, { kelas: 7, mapel: 'Seni Budaya', pdf: { data: pdf }, halaman: { dari: 5, sampai: 5 } }, sesi);
ok(r.status === 200 && r.body.soal.length === 0, 'rentang tanpa soal baru: 200, kosong (bukan gagal)');
ok((await post('/api/admin/baca-foto', A.token, { kelas: 7, mapel: 'Seni Budaya', pdf: { data: pdf }, halaman: { dari: 4, sampai: 3 } }, sesi)).status === 400, 'rentang terbalik ditolak');

const q = (i) => ({ q: `Soal ${i}?`, options: ['a', 'b', 'c', 'd'], answer: 0, explain: '', keyGuessed: false, optionsAdded: false });
r = await post('/api/admin/soal-pilihan', A.token, { title: 'PTS Seni Budaya', kelas: 7, subject: 'Seni Budaya', sourceText: 'x', questions: Array.from({ length: 64 }, (_, i) => q(i + 1)) }, sesi);
ok(r.status === 201 && r.body.paket.questions.length === 64, 'paket 64 soal Seni Budaya tersimpan (batas 100)', r.status);
ok((await post('/api/admin/soal-pilihan', A.token, { title: 'x', kelas: 7, subject: 'Seni Budaya', sourceText: 'x', questions: Array.from({ length: 101 }, (_, i) => q(i)) }, sesi)).status === 400, '101 soal ditolak');
const anak = (await post('/api/pemain', A.token, { name: 'Raka', kelas: 7, theme: 'blok' })).body.player;
const s = (await post('/api/soal/pilihan', A.token, { pemainId: anak.id, setId: r.body.paket.id })).body;
const j = await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 63, pilihan: 0 });
ok(j.status === 200 && j.body.akhir === null, 'anak bisa menjawab soal ke-64');
r = await post('/api/soal', A.token, { pemainId: anak.id, mapel: 'Seni Budaya', topik: 'not balok', level: 'mudah', n: 5 });
ok(r.status === 201, 'soal AI Seni Budaya untuk SMP');

console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
process.exit(fail ? 1 : 0);
