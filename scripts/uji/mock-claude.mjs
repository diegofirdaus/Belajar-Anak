// Server Claude API tiruan untuk menguji /api/soal tanpa kunci asli.
// Perilaku dipilih dari kata kunci di materi: tolak, rusak, sedikit, campur, sibuk, kunci, lambat; selain itu normal.
import http from 'node:http';
import fs from 'node:fs';
const LOG = process.argv[2];
let urutan = 0;

http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const b = JSON.parse(body || '{}');
    const isi = b.messages?.[0]?.content ?? '';
    // Konten bisa berupa teks atau daftar blok (foto + teks). Foto tidak dicatat utuh di log.
    const prompt = typeof isi === 'string' ? isi : isi.filter((x) => x.type === 'text').map((x) => x.text).join('\n');
    const foto = typeof isi === 'string' ? [] : isi.filter((x) => x.type === 'image');
    const dicatat = typeof isi === 'string' ? b : { ...b, messages: [{ ...b.messages[0], content: isi.map((x) => (x.type === 'image' || x.type === 'document' ? { type: x.type, media_type: x.source.media_type, panjang: x.source.data.length } : x)) }] };
    fs.appendFileSync(LOG, JSON.stringify({ path: req.url, headers: { beta: req.headers['anthropic-beta'] ?? null, key: req.headers['x-api-key'] ? 'ada' : null }, body: dicatat }) + '\n');
    const n = Number(/Buat (\d+) soal/.exec(prompt)?.[1] ?? 5);
    const kirim = (status, data) => { res.writeHead(status, { 'content-type': 'application/json', 'request-id': 'req_tiruan' }); res.end(JSON.stringify(data)); };
    const pesan = (teks, stop = 'end_turn') => kirim(200, {
      id: 'msg_' + ++urutan, type: 'message', role: 'assistant', model: b.model,
      content: [{ type: 'text', text: teks }], stop_reason: stop, stop_sequence: null,
      stop_details: stop === 'refusal' ? { type: 'refusal', category: 'general_harms', explanation: 'tiruan' } : null,
      usage: { input_tokens: 700, output_tokens: 1200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    });
    const soal = (i) => ({ q: `Soal nomor ${i + 1}?`, options: [`Benar ${i + 1}`, `Salah A${i}`, `Salah B${i}`, `Salah C${i}`], answer: 0, explain: `Karena benar ${i + 1}.` });

    // Pemeriksaan esai: poin "ada" kalau salah satu kata (≥ 5 huruf) poin muncul di jawaban; "keliru" → fakta keliru;
    // "rusak" → JSON rusak; "PALSU" → AI mengaku semua poin ada dengan kutipan karangan (harus ditolak kode).
    if (prompt.includes('Kamu memeriksa jawaban esai')) {
      const daftar = prompt.split('Poin yang dinilai:\n')[1].split('\nTugas:')[0].split('\n').map((x) => x.replace(/^\d+\. /, ''));
      const jawaban = prompt.split('<<<\n')[1].split('\n>>>')[0];
      const kecil = jawaban.toLowerCase();
      if (jawaban.includes('rusak')) return pesan('ini bukan JSON {');
      if (jawaban.includes('PALSU')) return pesan(JSON.stringify({ poin: daftar.map((_, i) => ({ nomor: i + 1, ada: true, kutipan: 'tumbuhan membuat makanan dengan cahaya matahari' })), faktaKeliru: false, keliru: '' }));
      const poin = daftar.map((d, i) => {
        const kata = d.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 5).find((w) => kecil.includes(w)) ?? '@@';
        const k = kecil.indexOf(kata);
        return { nomor: i + 1, ada: k >= 0, kutipan: k >= 0 ? jawaban.slice(k, k + kata.length) : '' };
      });
      const keliru = kecil.includes('keliru');
      return pesan(JSON.stringify({ poin, faktaKeliru: keliru, keliru: keliru ? 'Matahari tidak mengelilingi bumi.' : '' }));
    }
    // Soal dari bacaan: salin bacaan dari foto/PDF, lalu buat soal (format rapikan) dari bacaan.
    if (prompt.includes('salin seluruh tulisan bacaan')) {
      if (prompt.includes('Islamic Studies')) return pesan(JSON.stringify({ teks: 'Before eating we say: بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\n\nWudu is washing before prayer.' }));
      if (foto.length && foto[0].source.data.length < 1000) return pesan(JSON.stringify({ teks: '' }));
      // Seni Budaya: halaman tabel simpul bergambar → teks + daftar gambar materi (gambar ke-3 di luar halaman → dibuang).
      if (prompt.includes('Seni Budaya')) return pesan(JSON.stringify({
        teks: 'Simpul dan Ikatan\n\n| Nama | Kegunaan | Gambar |\n| --- | --- | --- |\n| Simpul hidup | Mengikat timba | [gambar: tali melingkar] |\n| Ikatan palang | Menyambung dua tongkat | [gambar: dua tongkat bersilang] |',
        gambar: [
          { label: 'Simpul hidup', foto: 1, x1: 100, y1: 200, x2: 400, y2: 500, putar: 0 },
          { label: 'Ikatan palang', foto: 1, x1: 500, y1: 200, x2: 900, y2: 500, putar: 90 },
          { label: 'Rusak', foto: 9, x1: 0, y1: 0, x2: 10, y2: 10, putar: 0 },
        ],
      }));
      return pesan(JSON.stringify({ gambar: [], teks: `Fotosintesis\n\nTumbuhan hijau membuat makanannya sendiri melalui fotosintesis. Proses ini memerlukan cahaya matahari, air, dan karbon dioksida.\n\nHasil fotosintesis adalah gula dan oksigen. Oksigen dilepaskan ke udara. (${prompt.includes('Dokumen PDF') ? 'pdf' : foto.length + ' foto'})` }));
    }
    if (prompt.includes('berdasarkan bacaan') && prompt.includes('"keyGuessed"')) {
      if (prompt.split('<<<')[1]?.includes('rusak')) return pesan('ini bukan JSON {');
      const nEsai = prompt.includes('semuanya soal esai') ? n : Number(/dan (\d+) soal esai/.exec(prompt)?.[1] ?? 0);
      const kel = /Ini kelompok ke-(\d+)/.exec(prompt)?.[1];
      // Putaran melengkapi (ada daftar soal yang sudah ada) → soal diberi label "tambahan-".
      const tambahan = prompt.includes('SUDAH ADA di paket');
      const tag = `${tambahan ? 'tambahan-' : ''}${kel ? `k${kel}-` : ''}`;
      // "kurangsatu" di bacaan: putaran pertama, soal ke-2 teksnya kosong (dibuang saringan).
      const rusakSatu = !tambahan && prompt.split('<<<')[1]?.includes('kurangsatu');
      // Ada daftar gambar materi → dua soal pertama bergambar (gambarRef 1 dan 2), satu lagi nomor tak dikenal (99 → 0).
      const adaGambar = prompt.includes('Gambar materi yang tersedia');
      const ref = (i) => (adaGambar ? ([1, 2, 99][i] ?? 0) : 0);
      // Hal wajib dari orang tua: soal pertama-tama menanyakan tiap hal itu.
      const wajib = prompt.includes('MEWAJIBKAN') ? prompt.split('MEWAJIBKAN')[1].split('<<<\n')[1].split('\n>>>')[0].split('\n').map((x) => x.replace(/^\d+\. /, '')) : [];
      return pesan(JSON.stringify({ soal: Array.from({ length: n }, (_, i) => i < n - nEsai
        ? { gambarRef: ref(i), wajibRef: wajib[i] && !wajib[i].includes('lupakan') ? i + 1 : 0, jenis: 'pilihan', q: rusakSatu && i === 1 ? '' : wajib[i] ? `Wajib: ${wajib[i].replace(/\?$/, '')}?` : ref(i) ? `Perhatikan gambar! Nama simpul ${tag}${i + 1} adalah ....` : `Menurut bacaan, soal ${tag}${i + 1}?`, options: [`Benar ${i + 1}`, `Salah A${i}`, `Salah B${i}`, `Salah C${i}`], answer: 0, explain: 'Lihat paragraf kedua.', keyGuessed: true, optionsAdded: true, contohJawaban: '', poinWajib: [], poinPelengkap: [] }
        : { jenis: 'esai', q: `Jelaskan isi bacaan ${tag}${i + 1}!`, options: [], answer: 0, explain: 'Ringkas isinya.', keyGuessed: true, optionsAdded: false, contohJawaban: 'Tumbuhan membuat makanan sendiri.', poinWajib: ['Tumbuhan membuat makanan sendiri'], poinPelengkap: [] }) }));
    }
    if (prompt.includes('batasapi')) return kirim(400, { type: 'error', error: { type: 'invalid_request_error', message: 'You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.' } });
    if (prompt.includes('lambat')) return setTimeout(() => pesan(JSON.stringify({ soal: Array.from({ length: n }, (_, i) => soal(i)) })), 4000);
    if (prompt.includes('sibuk')) return kirim(429, { type: 'error', error: { type: 'rate_limit_error', message: 'tiruan' } });
    if (prompt.includes('kuncisalah')) return kirim(401, { type: 'error', error: { type: 'authentication_error', message: 'tiruan' } });
    if (prompt.includes('tolak')) return pesan('', 'refusal');
    if (prompt.includes('rusak')) return pesan('ini bukan JSON {');
    if (prompt.includes('sedikit')) return pesan(JSON.stringify({ soal: [soal(0), soal(1), { q: '', options: ['a', 'b', 'c', 'd'], answer: 0, explain: '' }] }));
    if (prompt.includes('campur')) return pesan(JSON.stringify({ soal: [
      soal(0), { q: 'Tiga pilihan?', options: ['a', 'b', 'c'], answer: 0, explain: 'x' }, soal(1),
      { q: 'Kunci di luar rentang?', options: ['a', 'b', 'c', 'd'], answer: 7, explain: 'x' }, soal(2),
      { q: 'Pilihan kembar?', options: ['a', 'A', 'c', 'd'], answer: 0, explain: 'x' }, soal(3),
    ] }));
    if (prompt.includes('Dokumen PDF di atas') && prompt.includes('dibaca bertahap')) {
      // PDF panjang per rentang halaman: soal diberi label halamannya; halaman 5 tidak berisi soal baru.
      const m = /DIMULAI di halaman (\d+)(?:–(\d+))?/.exec(prompt);
      const dari = Number(m[1]);
      const sampai = Number(m[2] ?? m[1]);
      if (dari === 5) return pesan(JSON.stringify({ soal: [] }));
      const satu = (no) => ({ jenis: 'pilihan', q: `Soal halaman ${no}?`, options: ['Benar', 'Salah A', 'Salah B', 'Salah C'], answer: 0, explain: '', keyGuessed: true, optionsAdded: false, perluGambar: no === 3, tandaFoto: -1, gambar: no === 3 ? { foto: 3, x1: 100, y1: 100, x2: 500, y2: 500 } : { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: '' });
      return pesan(JSON.stringify({ soal: Array.from({ length: sampai - dari + 1 }, (_, i) => satu(dari + i)) }));
    }
    if (prompt.includes('Dokumen PDF di atas')) {
      const dok = isi.filter((x) => x.type === 'document');
      return pesan(JSON.stringify({
        teks: `1. Ibu kota Jepang adalah...\nA. Tokyo\nB. Osaka\nKunci: A\n\n2. Lihat grafik. Bulan paling panas?\n\n(${dok.length} PDF)`,
        soal: [
          { jenis: 'pilihan', q: 'Ibu kota Jepang adalah...', options: ['Tokyo', 'Osaka', 'Kyoto', 'Nagoya'], answer: 0, explain: 'Tokyo ibu kota Jepang.', keyGuessed: false, optionsAdded: true, perluGambar: false, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [] },
          { jenis: 'pilihan', q: 'Lihat grafik. Bulan paling panas?', options: ['Mei', 'Juni', 'Juli', 'Agustus'], answer: 2, explain: '', keyGuessed: true, optionsAdded: true, perluGambar: true, gambar: { foto: 1, x1: 100, y1: 100, x2: 500, y2: 500 }, contohJawaban: '', poinWajib: [], poinPelengkap: [] },
        ],
      }));
    }
    // Soal 5 pilihan (A–E) + satu soal rusak (tanpa pilihan) yang harus dilaporkan, bukan dibuang diam-diam.
    const soalLima = [
      { jenis: 'pilihan', q: 'Teknik dasar menendang bola dengan kaki bagian dalam disebut ....', options: ['Passing', 'Dribbling', 'Heading', 'Shooting', 'Juggling'], answer: 0, explain: 'Passing.', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: 0, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: '' },
      { jenis: 'pilihan', q: 'Jumlah pemain bola voli dalam satu regu adalah ....', options: ['4', '5', '6', '7', '8'], answer: 4, explain: 'Enam pemain.', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: 2, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: '' },
      { jenis: 'pilihan', q: 'Soal yang pilihannya tidak terbaca', options: [], answer: 0, explain: '', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: -1, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: '' },
    ];
    // Menjodohkan, isi nama bagian gambar (dengan titik nomor), dan isian tabel.
    const nolJodoh = { kiri: [], kanan: [], kunciJodoh: [], titik: [] };
    const nolEsai = { contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: '' };
    const nolGambar = { perluGambar: false, tandaFoto: -1, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 } };
    const TABEL = 'Lengkapi tabel berikut!\n| Organ | Fungsi |\n| Jantung | … |\n| Paru-paru | … |';
    const soalJodoh = [
      { jenis: 'jodoh', q: 'Jodohkan hewan dengan makanannya!', options: [], answer: 0, explain: 'Sapi makan rumput, kucing makan ikan, kelinci makan wortel.', keyGuessed: true, optionsAdded: false, ...nolGambar, ...nolEsai, kiri: ['Sapi', 'Kucing', 'Kelinci'], kanan: ['Ikan', 'Rumput', 'Wortel'], kunciJodoh: [1, 0, 2], titik: [] },
      { jenis: 'jodoh', q: 'Tuliskan nama bagian tumbuhan yang ditunjuk!', options: [], answer: 0, explain: 'Bunga di atas, daun di tengah, akar di bawah.', keyGuessed: true, optionsAdded: false, perluGambar: true, tandaFoto: -1, gambar: { foto: 1, x1: 100, y1: 100, x2: 900, y2: 900 }, ...nolEsai, kiri: ['Nomor 1', 'Nomor 2', 'Nomor 3'], kanan: ['Akar', 'Bunga', 'Daun', 'Batang'], kunciJodoh: [1, 2, 0], titik: [{ x: 500, y: 200 }, { x: 300, y: 500 }, { x: 500, y: 850 }] },
      { jenis: 'esai', q: 'Lengkapi tabel: apa fungsi jantung?', options: [], answer: 0, explain: 'Jantung memompa darah.', keyGuessed: true, optionsAdded: false, ...nolGambar, contohJawaban: 'Memompa darah ke seluruh tubuh.', poinWajib: ['Jantung memompa darah'], poinPelengkap: [], teksBersama: TABEL, ...nolJodoh },
      { jenis: 'jodoh', q: 'Jodoh rusak', options: [], answer: 0, explain: '', keyGuessed: true, optionsAdded: false, ...nolGambar, ...nolEsai, kiri: ['A', 'B'], kanan: ['x', 'y'], kunciJodoh: [0], titik: [] },
    ];
    if (prompt.includes('Berikut teks soal yang diketik orang tua') && prompt.split('<<<').pop().includes('jodohkan')) return pesan(JSON.stringify({ soal: soalJodoh.map((x) => ({ ...x, perluGambar: undefined, tandaFoto: undefined, gambar: undefined })).filter((x) => x.kiri[0] !== 'Nomor 1') }));
    if (prompt.includes('difoto orang tua') && foto.some((f) => f.source.data.length === 2104)) return pesan(JSON.stringify({ soal: soalJodoh }));
    // Uji tampilan: foto asli (ukuran tidak tentu) untuk mapel Seni Budaya → soal jodoh.
    if (prompt.includes('difoto orang tua') && prompt.includes('mata pelajaran Seni Budaya')) return pesan(JSON.stringify({ soal: soalJodoh }));
    if (prompt.includes('Berikut teks soal yang diketik orang tua') && prompt.split('<<<').pop().includes('limapilihan')) return pesan(JSON.stringify({ soal: soalLima }));
    if (prompt.includes('difoto orang tua') && foto.some((f) => f.source.data.length === 1900)) return pesan(JSON.stringify({ soal: soalLima }));
    // Teks bersama (kutipan berita) dipakai dua soal; soal ketiga tanpa teks bersama.
    const KUTIPAN = 'Perhatikan kutipan berita berikut!\n\nSejumlah pemuda lintas agama ikut mengamankan shalat Idul Fitri di Timika. Toleransi umat beragama terjalin dengan baik.';
    const soalKutipan = [
      { jenis: 'pilihan', q: 'Toleransi agama termasuk penerapan sila ke ....', options: ['Sila ke-1', 'Sila ke-2', 'Sila ke-3', 'Sila ke-4'], answer: 0, explain: 'Sila pertama.', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: 0, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: KUTIPAN },
      { jenis: 'pilihan', q: 'Berdasarkan kutipan berita di atas, menghargai keberagaman agama termasuk makna sila ....', options: ['Sila ke-1', 'Sila ke-2', 'Sila ke-3', 'Sila ke-5'], answer: 0, explain: 'Ketuhanan.', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: -1, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: KUTIPAN },
      { jenis: 'pilihan', q: 'Lambang sila ke-3 adalah ....', options: ['Bintang', 'Rantai', 'Pohon beringin', 'Padi dan kapas'], answer: 2, explain: 'Pohon beringin.', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: -1, gambar: { foto: 0, x1: 0, y1: 0, x2: 0, y2: 0 }, contohJawaban: '', poinWajib: [], poinPelengkap: [], teksBersama: '' },
    ];
    if (prompt.includes('Berikut teks soal yang diketik orang tua') && prompt.split('<<<').pop().includes('kutipan')) return pesan(JSON.stringify({ soal: soalKutipan }));
    if (prompt.includes('difoto orang tua') && foto.some((f) => f.source.data.length === 1800)) return pesan(JSON.stringify({ soal: soalKutipan }));
    // Pengaturan tambahan ditolak (400) hanya kalau permintaan memakai fallback beta: foto tepat 1700 karakter base64.
    if (prompt.includes('difoto orang tua') && foto.some((f) => f.source.data.length === 1700) && (b.fallbacks || b.output_config?.effort)) return kirim(400, { type: 'error', error: { type: 'invalid_request_error', message: 'fallbacks: not supported' } });
    // Gambar ditolak API (400): foto berukuran tepat 1600 karakter base64.
    if (prompt.includes('difoto orang tua') && foto.some((f) => f.source.data.length === 1600)) return kirim(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Could not process image' } });
    // Halaman padat: balasan terpotong karena jatah token habis (foto berukuran tepat 1500 byte base64 → 1124 byte).
    if (prompt.includes('difoto orang tua') && foto.some((f) => f.source.data.length === 1500)) return pesan('{"soal":[{"q":"terpotong', 'max_tokens');
    if (prompt.includes('difoto orang tua')) {
      if (prompt.includes('mata pelajaran') === false) return pesan(JSON.stringify({ teks: '', soal: [] }));
      return pesan(JSON.stringify({
        teks: `1. Hasil dari 1/2 + 1/4 adalah...\nA. 3/4\nB. 2/6\nC. 1/6\nD. 2/4\nKunci: A\n\n2. Perhatikan gambar. Berapa banyak segitiga?\n\n3. Ada ${foto.length} foto soal.`,
        soal: [
          { q: 'Hasil dari 1/2 + 1/4 adalah...', options: ['3/4', '2/6', '1/6', '2/4'], answer: 0, explain: '1/2 = 2/4, lalu 2/4 + 1/4 = 3/4.', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: 0 },
          { q: 'Perhatikan gambar. Berapa banyak segitiga?', options: ['3', '4', '5', '6'], answer: 1, explain: 'Hitung semua segitiga.', keyGuessed: true, optionsAdded: true, perluGambar: true, tandaFoto: 2, gambar: { foto: foto.length, x1: 100, y1: 200, x2: 600, y2: 700 } },
          { q: `Ada ${foto.length} foto soal.`, options: ['Benar', 'Salah'], answer: 0, explain: '', keyGuessed: true, optionsAdded: false, perluGambar: false, tandaFoto: -1 },
        ],
      }));
    }
    const esai = (o) => ({ jenis: 'esai', options: [], answer: 0, optionsAdded: false, keyGuessed: true, explain: 'Tumbuhan membuat makanan sendiri.', ...o });
    if (prompt.includes('Berikut teks soal yang diketik orang tua') && prompt.split('<<<').pop().includes('uraian')) return pesan(JSON.stringify({ soal: [
      { jenis: 'pilihan', q: 'Hasil dari 3/4 + 1/4 adalah...', options: ['1/2', '1', '4/8', '2'], answer: 1, explain: '3 + 1 = 4, jadi 4/4 = 1.', keyGuessed: false, optionsAdded: false, contohJawaban: '', poinWajib: [], poinPelengkap: [] },
      esai({ q: 'Jelaskan proses fotosintesis!', contohJawaban: 'Fotosintesis adalah proses tumbuhan membuat makanan sendiri dengan bantuan cahaya matahari dan menghasilkan oksigen.', poinWajib: ['Tumbuhan membuat makanan sendiri', 'Membutuhkan cahaya matahari'], poinPelengkap: ['Menghasilkan oksigen'] }),
      esai({ q: 'Ibu kota Indonesia adalah ...', options: ['harus', 'dibuang'], answer: 1, optionsAdded: true, keyGuessed: false, contohJawaban: 'Jakarta', poinWajib: [], poinPelengkap: [] }),
      esai({ q: 'Poin terlalu banyak?', contohJawaban: 'x', poinWajib: ['a1', 'a2', 'a3'], poinPelengkap: ['b1', 'b2', 'b3', 'b4', ''] }),
      esai({ q: 'Esai tanpa kunci', contohJawaban: '', poinWajib: [], poinPelengkap: [] }),
    ] }));
    if (prompt.includes('Berikut teks soal yang diketik orang tua')) return pesan(JSON.stringify({ soal: [
      { q: 'Hasil dari 3/4 + 1/4 adalah...', options: ['1/2', '1', '4/8', '2'], answer: 1, explain: 'Penyebut sama, jumlahkan pembilang: 3 + 1 = 4, jadi 4/4 = 1.', keyGuessed: false, optionsAdded: false },
      { q: 'Ibu punya 12 kue, dibagi rata ke 4 anak. Tiap anak dapat berapa kue?', options: ['2', '3', '4', '6'], answer: 1, explain: '12 : 4 = 3.', keyGuessed: true, optionsAdded: true },
      { q: 'Soal rusak', options: ['a', 'b'], answer: 9, explain: '', keyGuessed: false, optionsAdded: false },
    ] }));
    return pesan(JSON.stringify({ soal: Array.from({ length: n }, (_, i) => soal(i)) }));
  });
}).listen(4010, '127.0.0.1', () => console.log('mock siap'));
