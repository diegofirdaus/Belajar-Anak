// Uji soal menjodohkan, isi nama bagian gambar (nomor di gambar), dan isian tabel.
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
const req = (m, p, t, b, s) => fetch(APP + p, { method: m, ...(b ? { body: JSON.stringify(b) } : {}), headers: { 'content-type': 'application/json', authorization: `Bearer ${t}`, ...(s ? { 'x-admin-sesi': s } : {}) } }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const post = (p, t, b, s) => req('POST', p, t, b, s);
const terakhir = () => { const b = fs.readFileSync(LOG, 'utf8').trim().split('\n'); return JSON.parse(b[b.length - 1]).body; };
const prompt = (b) => { const c = b.messages[0].content; return typeof c === 'string' ? c : c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'); };

const A = await user(`jd${Date.now()}@contoh.id`);
const sesi = (await post('/api/admin/pin', A.token, { pin: '1234' })).body.token;

/* ---------- Baca foto: menjodohkan, isi gambar bernomor, isian tabel ---------- */
let r = await post('/api/admin/baca-foto', A.token, { kelas: 4, mapel: 'IPAS', gambar: [{ media_type: 'image/jpeg', data: 'A'.repeat(2104) }] }, sesi);
const b = terakhir();
ok(r.status === 200 && r.body.soal.length === 3, 'baca foto: 3 soal terbaca, jodoh rusak dilewati', r.body?.soal?.length);
ok(r.body.dilewati?.length === 1 && r.body.dilewati[0].startsWith('Jodoh rusak'), 'soal jodoh tidak lengkap dilaporkan', r.body?.dilewati);
const [j1, j2, t1] = r.body.soal;
ok(j1.jenis === 'jodoh' && j1.options.length === 0 && j1.jodoh.kiri.join() === 'Sapi,Kucing,Kelinci' && j1.jodoh.kunci.join() === '1,0,2' && j1.keyGuessed === true, 'menjodohkan terbaca dengan kunci', j1.jodoh);
ok(j2.jenis === 'jodoh' && j2.perluGambar && j2.jodoh.kiri[0] === 'Nomor 1', 'isi gambar = jodoh dengan gambar');
const k2 = r.body.kotak[1];
ok(k2 && k2.titik?.length === 3 && k2.titik[0].x === 0.5 && k2.titik[0].y === 0.2 && k2.titik[2].y === 0.85, 'titik nomor kotak kosong → pecahan', k2);
ok(r.body.kotak[0] === null, 'menjodohkan tanpa gambar: tanpa kotak');
ok(t1.jenis === 'esai' && t1.stimulus.includes('| Jantung | … |'), 'isian tabel: esai per sel, tabel di teks bersama');
ok(r.body.teks.includes('a. Sapi') && r.body.teks.includes('3) Wortel'), 'teks soal menulis daftar kiri/kanan');
const pr = prompt(b);
const props = b.output_config.format.schema.properties.soal.items;
ok(pr.includes('MENJODOHKAN') && pr.includes('ISI NAMA BAGIAN GAMBAR') && pr.includes('isian TABEL') && pr.includes('"titik"'), 'prompt baca foto: aturan jodoh, isi gambar, tabel');
ok(props.properties.jenis.enum.includes('jodoh') && ['kiri', 'kanan', 'kunciJodoh', 'titik'].every((x) => props.required.includes(x)), 'skema baca foto: kiri/kanan/kunciJodoh/titik');

/* ---------- Rapikan teks ---------- */
r = await post('/api/admin/rapikan', A.token, { kelas: 4, mapel: 'IPAS', teks: 'Jodohkan hewan dengan makanannya: jodohkan' }, sesi);
ok(r.status === 200 && r.body.soal.some((q) => q.jenis === 'jodoh') && r.body.soal.every((q) => !(q.jodoh?.kiri[0] === 'Nomor 1')), 'rapikan teks: soal jodoh', r.body?.soal?.map((q) => q.jenis));

/* ---------- Simpan paket & kerjakan ---------- */
const jodohSoal = { q: 'Jodohkan hewan dengan makanannya!', options: [], answer: 0, explain: 'Pembahasan.', keyGuessed: false, optionsAdded: false, jenis: 'jodoh', jodoh: { kiri: ['Sapi', 'Kucing', 'Kelinci'], kanan: ['Ikan', 'Rumput', 'Wortel', 'Batu'], kunci: [1, 0, 2] } };
const pg = { q: '2 + 2 = ?', options: ['3', '4', '5', '6'], answer: 1, explain: '', keyGuessed: false, optionsAdded: false };
ok((await post('/api/admin/soal-pilihan', A.token, { title: 'x', kelas: 4, subject: 'IPAS', sourceText: 'x', questions: [{ ...jodohSoal, jodoh: { ...jodohSoal.jodoh, kunci: [1, 0] } }] }, sesi)).status === 400, 'paket dengan kunci jodoh kurang ditolak');
r = await post('/api/admin/soal-pilihan', A.token, { title: 'Hewan', kelas: 4, subject: 'IPAS', sourceText: 'x', questions: [jodohSoal, jodohSoal, jodohSoal, pg], acakPilihan: true }, sesi);
ok(r.status === 201, 'paket jodoh tersimpan', r.status);
const setId = r.body.paket.id;
const anak = (await post('/api/pemain', A.token, { name: 'Sari', kelas: 4, theme: 'blok' })).body.player;
const s = (await post('/api/soal/pilihan', A.token, { pemainId: anak.id, setId })).body;
const sj = s.soal[0];
ok(sj.jenis === 'jodoh' && sj.jodoh.kiri.length === 3 && sj.jodoh.kanan.length === 4 && !('kunci' in sj.jodoh) && sj.options.length === 0, 'browser menerima kiri/kanan tanpa kunci', sj);
// Jawab memakai teks (urutan kanan bisa diacak).
const pas = (sj2, pasangan) => pasangan.map((t) => sj2.jodoh.kanan.indexOf(t));
ok((await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 0, pilihan: 0 })).status === 400, 'jawaban pilihan untuk soal jodoh ditolak');
ok((await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 0, pasangan: [0, 1] })).status === 400, 'jumlah pasangan salah ditolak');
ok((await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 3, pasangan: [0, 1, 2] })).status === 400, 'pasangan untuk soal pilihan ganda ditolak');
let j = await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 0, pasangan: pas(sj, ['Rumput', 'Ikan', 'Wortel']) });
ok(j.status === 200 && j.body.benar && !j.body.jodoh.catatan && j.body.jodoh.benarPer.every(Boolean) && j.body.hadiah, 'semua tepat → benar + hadiah', j.body);
j = await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 1, pasangan: pas(s.soal[1], ['Rumput', 'Batu', 'Ikan']) });
ok(j.body.benar && j.body.jodoh.catatan === true && j.body.jodoh.benarPer.join() === 'true,false,false', 'sebagian tepat → benar dengan catatan', j.body.jodoh);
const ulang = await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 1, pasangan: pas(s.soal[1], ['Rumput', 'Ikan', 'Wortel']) });
ok(ulang.body.jodoh.catatan === true, 'ketukan ulang mengembalikan hasil pertama');
j = await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 2, pasangan: pas(s.soal[2], ['Batu', 'Batu', 'Batu']) });
ok(!j.body.benar && !j.body.hadiah, 'tidak ada yang tepat → salah');
j = await post(`/api/sesi/${s.sesiId}/jawab`, A.token, { pemainId: anak.id, nomor: 3, pilihan: s.soal[3].options.indexOf('4') });
ok(j.body.akhir?.benar === 3 && j.body.akhir.n === 4, 'akhir sesi: catatan dihitung benar', j.body.akhir);

/* ---------- Dasbor orang tua ---------- */
const d = await req('GET', `/api/admin/progres/${anak.id}/${s.sesiId}`, A.token, null, sesi);
const dj = d.body?.soal?.[1];
ok(d.status === 200 && dj.jenis === 'jodoh' && dj.jodoh.kiri.length === 3 && dj.jodoh.kunci.length === 3 && dj.jodoh.catatan === true && dj.benar === true, 'dasbor: hasil per pasangan', dj);

/* ---------- Acak urutan kanan: dicoba beberapa kali, pasangan benar tetap sama ---------- */
let teracak = false;
for (let t = 0; t < 6 && !teracak; t++) {
  const s2 = (await post('/api/soal/pilihan', A.token, { pemainId: anak.id, setId })).body;
  teracak = s2.soal.some((x) => x.jenis === 'jodoh' && x.jodoh.kanan.join() !== 'Ikan,Rumput,Wortel,Batu');
}
ok(teracak, 'urutan pilihan kanan diacak saat "Acak urutan pilihan" menyala');

console.log(fail ? `\n${fail} GAGAL` : '\nSemua lulus');
process.exit(fail ? 1 : 0);
