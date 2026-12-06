# Status pengerjaan Markas Latihan

Catatan serah terima untuk sesi pengerjaan berikutnya. Spesifikasi lengkap: [`brief.md`](brief.md) (ikuti brief kalau berbeda dengan prototipe). Keputusan produk: [`../README.md`](../README.md).

## Posisi sekarang

- Branch kerja: **`pengembangan`** (selalu disamakan dengan `main` setelah tiap rilis). Rilis setelah rilis pertama: PR #2 (login iPhone), PR #3 (soal pilihan >20 soal). **Rilis pertama sudah di-merge ke `main`** (PR #1, 1 Nov 2026) → Vercel Production. Perubahan berikutnya: kerjakan di `pengembangan`, coba di preview, lalu PR baru ke `main`.
- Preview: https://markas-latihan-git-pengembangan-minions-3f7b.vercel.app (cek server di `/sehat`).
- Selesai dan sudah dicoba pemilik di preview: **Tahap 1–9** (urutan di brief bagian 14), termasuk Lupa PIN lewat login ulang Google dan soal mirip AI.
- Selesai dibangun dan lulus uji di container, **belum dicoba pemilik**: **Tahap 10**.

| Tahap | Isi | Lokasi utama |
|---|---|---|
| 1 | Token 5 tema, font, komponen, katalog | `app/globals.css`, `components/`, `app/katalog` |
| 2 | Halaman pembuka | `app/page.tsx` |
| 3 | Login Google, Firestore, daftar pemain | `components/AuthProvider.tsx`, `lib/server/*`, `app/api/pemain`, `app/pemain`, `app/mulai` |
| 4 | Perkenalan dengan Pipo | `app/kenalan/page.tsx` |
| 5 | Markas: kartu hadiah 4 dunia, form soal, naik kelas, pengaturan | `app/main/[id]`, `components/KartuHadiah.tsx`, `components/markas/*`, `lib/hadiah.ts` |
| 6 | Soal dibuat AI | `app/api/soal`, `lib/server/ai/*`, `lib/server/pemakaian.ts`, `lib/server/sesi.ts` |
| 7 | Memuat, mengerjakan + HUD, hasil, hadiah per jawaban, riwayat, saran, soal contoh | `components/latihan/*`, `app/api/sesi/[id]/jawab`, `app/api/soal/contoh`, `app/api/pemain/[id]/ringkasan`, `lib/latihan.ts`, `lib/server/sesi.ts`, `lib/server/soalContoh.ts` |
| 8 | Mode admin: PIN di server, daftar & editor soal pilihan, rapikan (AI/manual) | `app/admin`, `components/admin/*`, `app/api/admin/*`, `lib/server/admin.ts`, `lib/server/soalPilihan.ts`, `lib/soalPilihan.ts` |
| 9 | Soal pilihan di sisi anak: ★ Soal pilihan, Kerjakan, Buat soal mirip (AI), tombol hasil | `components/markas/FormSoal.tsx`, `app/api/soal/pilihan`, `app/api/soal/mirip`, `lib/server/soalPilihan.ts`, `lib/server/ai/prompt.ts` |
| 10 | Aksesibilitas: token kontras AA, audit axe-core semua layar, target sentuh, fokus, reduced motion | `app/globals.css`, `scripts/uji/kontras-test.mjs`, `scripts/uji/a11y-test.js` |

## Tahap 7 (selesai)

- **Alur**: markas → memuat → mengerjakan → hasil → markas, semuanya di `app/main/[id]/page.tsx` (state `layar`). Isian form disimpan di halaman markas, jadi tetap ada setelah Batal/gagal dan bisa diisi chip saran.
- **Memuat** (`LayarMemuat`): teks berganti 2,6 detik, tombol Batal memakai `AbortController`; balasan yang datang setelah batal diabaikan. Catatan: jatah harian tetap terpakai kalau dibatalkan (server tidak tahu).
- **Cek jawaban**: `POST /api/sesi/[id]/jawab {pemainId, nomor, pilihan}` → `{benar, pilihan, answer, explain, hadiah, rewards, akhir}`. Dalam satu transaksi: jawaban disimpan di `sesi.jawaban.{nomor}`, hadiah langsung ditambahkan ke `rewards` pemain. Jawaban ulang untuk nomor yang sama mengembalikan hasil pertama (tidak dobel hadiah).
- **Akhir sesi** (jawaban terakhir): boss Pahlawan (+15 XP, `bosses`+1), riwayat `players/{pid}/attempts/{sesiId}`, statistik `players/{pid}/topikStat/{sha1(topic_key)}` dengan `lv.{level} = {best, last, tries}` (hanya mudah/sedang/sulit, bukan soal contoh). Kerangka dino selesai langsung saat tulang mencapai 8.
- **Sesi ditinggal**: hadiah yang sudah didapat tetap tersimpan; tidak masuk riwayat. Ada tautan "Berhenti dan kembali ke markas" di layar mengerjakan (tambahan di luar brief, supaya anak tidak terjebak).
- **Markas**: `GET /api/pemain/[id]/ringkasan` → riwayat 8 terakhir, statistik topik, `aiTersedia`. Saran dihitung di browser (`hitungSaran`, maks 6 chip).
- **Soal contoh**: `POST /api/soal/contoh {pemainId}` (lampiran A per jenjang, `lib/server/soalContoh.ts`, hanya di server). Tombol "Coba soal contoh" tampil kalau `ANTHROPIC_API_KEY` tidak ada atau kunci ditolak (`ai_belum_siap`). Soal contoh memberi hadiah level mudah.
- Logika murni (hadiah per jawaban, banner/hadiah/teks hasil, pesan, saran) di `lib/latihan.ts`.
- `/sehat` punya tautan "Kembali ke halaman utama".

## Tahap 8 (selesai)

- **PIN admin**: di-hash scrypt + salt acak di server (`families/{uid}.adminPinHash` = `scrypt$salt$hash`). Masuk: `POST /api/admin/masuk`; 5 PIN salah → jeda 5 menit (`pinGagal`, `pinKunciSampai`, dalam transaksi). Buat/ganti: `POST /api/admin/pin` (ganti wajib sesi admin).
- **Sesi admin**: token acak, disimpan di server sebagai SHA-256 di `families/{uid}/adminSesi/{hash}` (berlaku 60 menit), dikirim lewat header `X-Admin-Sesi`. Di browser hanya disimpan di memori halaman, jadi setiap membuka mode admin PIN diminta lagi. `POST /api/admin/keluar` menghapusnya.
- **Lupa PIN**: orang tua login ulang Google (`reauthenticateWithPopup`, `prompt=login` supaya harus mengetik ulang akun), lalu `POST /api/admin/reset` hanya diterima kalau `auth_time` token ≤ 5 menit (`ADMIN_LOGIN_ULANG_DETIK` untuk uji). Belum bisa diuji di container (popup Google diblokir) — **perlu dicoba pemilik**.
- **Soal pilihan**: `families/{uid}/soalPilihan/{id}` dengan `title, kelas, subject, sourceText, questions, createdAt, updatedAt`. CRUD di `/api/admin/soal-pilihan` (+ `/[id]`), maks 100 paket, 50 soal per paket, mapel harus sesuai jenjang.
- **Rapikan**: `POST /api/admin/rapikan` memakai `claude-haiku-5-5` (`AI_MODEL_RAPIKAN`), prompt brief 10.3, structured outputs, tanpa `fallbacks`. Pilihan tidak diacak. Jatah 30/keluarga/hari (`AI_LIMIT_RAPIKAN`; dinaikkan ke 100 pada 28 Nov 2026), terpisah dari jatah anak; dicatat di `logAi` jenis `rapikan`. Kalau AI tidak ada/kunci ditolak, editor otomatis memakai pembaca manual (`bacaManual` di `lib/soalPilihan.ts`).
- Editor: kelas bawaan mengikuti pemain yang memakai HP ini. "Keluar" kembali ke markas pemain itu (atau daftar pemain).

## Tahap 9 (selesai)

- `GET /api/pemain/[id]/ringkasan` kini juga mengirim `paketPilihan` untuk **kelas pemain itu saja**: `{id, title, subject, n}` tanpa soal/kunci.
- Form markas: segmen "★ Soal pilihan" (selebar penuh) hanya muncul kalau ada paket untuk kelas itu. Saat dipilih, materi/jumlah/tombol utama disembunyikan, muncul kartu paket untuk mapel terpilih, atau pesan + chip mapel yang punya paket.
- **Kerjakan**: `POST /api/soal/pilihan {pemainId, setId}` → sesi `sumber: "set"`, `level: "pilihan"`, `topik` = judul paket, `setId`. Tanpa AI dan tanpa jatah. ~~Urutan pilihan tidak diacak~~ → sejak fitur "acak posisi jawaban" (lihat BERIKUTNYA no. 1) diacak, kecuali soal yang merujuk pilihan lain. Paket kelas lain ditolak.
- **Buat soal mirip (AI)**: `POST /api/soal/mirip` → prompt brief 10.2 (contoh maks 12 soal, dibungkus `<<< >>>`), `min(10, max(5, n))` soal, model soal (Sonnet 5.5 + fallback), memakai jatah harian anak, pilihan diacak, log `soal_mirip`. Tombol nonaktif kalau AI tidak tersedia.
- Hadiah soal pilihan = setara sedang; tidak masuk statistik topik/saran; masuk riwayat dengan `setId`.
- Halaman hasil soal pilihan: "Buat soal mirip (AI)" (kalau AI ada), "Ulangi soal pilihan ini" (paket asli), "Kembali ke markas".

## Tahap 10 (selesai)

- **Kontras AA** dicek dari token di `globals.css` (`scripts/uji/kontras-test.mjs`, 6 tema × ±22 pasangan). Warna merek dari brief tidak diubah; ditambah token turunan:
  - `--good-text` (hijau lebih gelap untuk teks "benar" dan kotak huruf jawaban benar di tema terang),
  - `--on-good` / `--on-bad` (huruf di kotak benar/salah dan tombol "Ya, hapus": putih di tema terang, gelap di tema gelap),
  - `--field-line` (garis kolom isian ≥ 3:1, WCAG 1.4.11),
  - `--reward-fg` / `--banner-win` tema dasar terang jadi `#8a5a00`, banner menang Blok `#2f7429`.
- **Penyimpangan dari brief** (demi aturan "kontras AA" di brief 12; disetujui pemilik): Lembah Dino `--accent-fg`/`--btn-fg` jadi gelap `#23301c` (teks putih di oranye `#e8832a` hanya 2,7:1), `--muted` Dino `#56644a`.
- Indikator langkah perkenalan diberi `role="img"`.
- `scripts/uji/a11y-test.js`: axe-core (WCAG 2.1 A/AA) di pembuka, login, daftar pemain, perkenalan, admin (PIN, daftar, editor), /sehat (terang & gelap) dan markas, memuat, mengerjakan, umpan balik, hasil untuk 4 dunia; target sentuh ≥ 44px; tanpa gulir samping di 360 & 430px; fokus keyboard outline 3px; tanpa animasi saat reduced motion. Semua lulus.

## Data keluarga (brief 11, dikerjakan sebelum Tahap 11 atas permintaan pemilik)

- Di mode admin (layar daftar soal pilihan), kartu **Data keluarga**: "Unduh semua data" dan "Hapus semua data keluarga".
- Keduanya butuh: sesi admin (PIN) **dan** login ulang Google orang tua (`requireLoginBaru`, `auth_time` ≤ 5 menit; di browser `loginUlangGoogle` dengan `prompt=login`). Hapus juga wajib mengetik `HAPUS`.
- `POST /api/keluarga/ekspor` → JSON seluruh `families/{uid}` beserta semua subkoleksi (pemain, sesi, riwayat, statistik topik, soal pilihan, pemakaian, log AI), tanpa `adminPinHash` dan `adminSesi`. Diunduh sebagai `markas-latihan-data-YYYY-MM-DD.json`.
- `POST /api/keluarga/hapus {konfirmasi: "HAPUS"}` → `recursiveDelete(families/{uid})` + hapus akun Firebase Auth (akun Google tidak tersentuh), lalu browser keluar dan kembali ke halaman pembuka.
- Catatan: HP lain yang masih login ke akun yang sama bisa memakai tokennya sampai ±1 jam (token tidak dicek pencabutan demi kecepatan); keluarga akan terlihat kosong lalu diminta login lagi.
- Build emulator: `loginUlangGoogle` memakai kredensial tiruan (terbuang dari build asli). Uji: `api10-test.mjs` (+ mode `login-lama`), `data-keluarga-ui-test.js`.

## Dashboard progres orang tua (dimajukan dari Lampiran B no. 5 atas permintaan pemilik)

- Mode admin kini bertab (isi Progres anak diganti v2, lihat di atas): **Progres anak** (layar pertama setelah PIN), **Soal pilihan**, **Pengaturan** (Ganti PIN, Data keluarga).
- `GET /api/admin/progres` (sesi admin) → semua anak: profil, hadiah, riwayat (maks 200, tanpa `answers` lewat `select`), statistik topik, jatah AI hari ini per anak & keluarga.
- `GET /api/admin/progres/[pemainId]/[latihanId]` → soal, pilihan, kunci, dan jawaban anak untuk satu latihan.
- Tampilan (`components/admin/ProgresAnak.tsx`, logika di `lib/progres.ts`): pilih anak (bawaan = anak di HP ini), ringkasan (latihan 7 hari terakhir, soal dijawab, % benar, terakhir latihan, hadiah, AI hari ini), bar per mapel (hijau ≥ 80, oranye 60–79, merah < 60), topik "Perlu dibantu" dan "Siap naik level" (logika sama dengan chip saran, tanpa batas 6), riwayat 10 + "Tampilkan lebih banyak", ketuk untuk melihat jawaban per soal.
- Uji: `progres-test.ts`, `api11-test.mjs`, `progres-ui-test.js`; `a11y-test.js` ikut mengaudit layar progres dan pengaturan.

## Dashboard progres v2 (masukan pemilik: "kurang langsung paham")

Contoh tampilan disetujui pemilik lewat artifact mockup sebelum dibangun. Keputusan:
- **Tanpa perbandingan antar anak** (menghindari kesan ranking saudara).
- **Tanpa rata-rata gabungan semua mapel** (tidak adil); persen benar selalu per mapel.
- **"7 hari terakhir" bergeser setiap hari** (bukan minggu kalender), dihitung ulang setiap halaman dibuka.

Isi (`components/admin/ProgresAnak.tsx`, logika di `lib/progres.ts`, semua tanggal WIB):
1. Kartu status per anak (sekaligus pemilih anak): hijau = latihan ≥ 3 hari berbeda dalam 7 hari; oranye = tidak latihan ≥ 3 hari; selain itu netral. Sorotan "▲ {mapel} naik X poin" hanya kalau mapel itu ≥ 2 latihan di 7 hari terakhir dan 7 hari sebelumnya, dan selisih ≥ 5 poin (`AMBANG` di `lib/progres.ts`).
2. Grafik aktivitas 14 hari dan tren nilai **per mapel** (per 7 hari, maks 8 periode) dengan pita warna level tertinggi soal AI (kuning = sedang, jingga = sulit) dan garis 80% = dikuasai.
3. Perbandingan dua bulan pilihan (bawaan bulan lalu vs bulan ini): latihan, hari aktif, soal dijawab, soal pilihan, lalu rata-rata benar per mapel.
4. "Yang bisa Anda bantu": maks 3 (topik lemah ≤ 2, mapel tidak dilatih ≥ 21 hari ≤ 1, topik siap naik ≤ 1).
5. Detail dilipat: per mata pelajaran, riwayat + jawaban per soal, hadiah & pemakaian AI.
- Server kini mengirim seluruh riwayat (tanpa isi soal, maks 2.000 per anak) untuk perbandingan bulanan.
- Uji: `progres-test.ts` (status, aktivitas, tren, bulan, bantuan), `progres-ui-test.js` (riwayat lampau ditulis langsung ke emulator).

## Foto / upload soal pilihan (permintaan pemilik, dimajukan dari roadmap no. 1)

- Di editor soal pilihan (mode admin): tombol **Foto / upload soal** (`<input type=file accept="image/*" multiple>`; iPad/HP menawarkan kamera atau galeri). Maks **5 foto** sekali unggah (lebihnya diabaikan dengan pemberitahuan).
- Di browser foto diperkecil ke JPEG (sisi terpanjang 1568 px, turun bertahap kalau total masih besar; `lib/foto.ts`) supaya muat batas kiriman Vercel (±4,5 MB).
- `POST /api/admin/baca-foto {kelas, mapel, gambar[]}` (sesi admin): satu panggilan **Claude Sonnet 5.5** (`AI_MODEL_BACA_FOTO`, + fallback) dengan foto sebelum teks perintah; balasan `{teks, soal}`: `teks` (transkripsi, masuk ke kolom Soal dan bisa diedit) dan soal terstruktur (langsung ke kartu "Cek dulu"). Batas waktu 100 dtk. Memakai jatah "rapikan" keluarga, dicatat di `logAi` jenis `baca_foto`.
- **Foto tidak disimpan** (keputusan pemilik): hanya diteruskan ke Claude lalu dibuang; tidak masuk Firestore maupun log. Prompt melarang menyalin identitas siswa di lembar. Layar mengingatkan agar tidak memotret nama/sekolah/wajah anak.
- Soal yang butuh gambar/diagram ditandai `perluGambar` ("Soal ini butuh gambar yang tidak bisa ditampilkan…") supaya dihapus atau diubah.
- Teks yang sudah diketik tapi belum dirapikan + foto: teks foto ditambahkan di belakang, orang tua diminta menekan "Rapikan soal" lagi.
- Uji: `api12-test.mjs` (validasi, isi permintaan, jatah, foto tidak tersimpan), `foto-ui-test.js` (foto besar diperkecil & jadi JPEG, maks 5, soal bergambar). Server Claude tiruan kini menerima foto.
- **Belum teruji dengan foto asli**: kualitas baca tulisan tangan/notasi matematika perlu dicoba pemilik.

## Tahap 11 (uji akhir + rilis)

- Kriteria brief 15 dicocokkan satu per satu: `docs/UJI-AKHIR.md`. Celah yang belum tercakup ditutup oleh `scripts/uji/akhir-test.js` (pembuka tanpa gulir + denyut, naik kelas SMP→SMA, kunci API tidak muncul di jaringan). Mode `api6 batas` dan `api6 tanpa-kunci` dijalankan ulang: lulus.
- README diperbarui: variabel opsional, struktur data lengkap, catatan Authorized domains.
- Rilis = PR `pengembangan` → `main`. Production di Vercel butuh `FIREBASE_SERVICE_ACCOUNT` (atau sementara `FIREBASE_SERVICE_ACOUNT`) dan `ANTHROPIC_API_KEY` dicentang untuk **Production**, dan alamat produksi harus ditambahkan ke Firebase → Authentication → Authorized domains (`*.vercel.app` tidak otomatis). Sambungan Vercel di sesi Claude tidak bisa membaca env/domain proyek, jadi pemilik yang mengecek.
- Pemilik sudah mencentang env Production dan menambahkan alamat produksi ke Firebase Authorized domains; PR #1 di-merge. **Produksi sudah dicek pemilik (1 Nov 2026): `/sehat` Beres, login Google, sesi soal AI — semua jalan.** Alamat produksi: https://markas-latihan.vercel.app. Pemain percobaan sudah dihapus pemilik.
- Sisa setelah rilis: ganti nama variabel `FIREBASE_SERVICE_ACOUNT` → `FIREBASE_SERVICE_ACCOUNT` lalu hapus cadangannya di `lib/firebase/admin.ts`; domain `markaslatihan.com` (opsional); cek kebijakan Anthropic untuk aplikasi anak sebelum dibuka untuk keluarga lain.

## 3 fitur dari masukan keluarga (SEMUA SELESAI dan dirilis: PR #4 acak, PR #5 esai, PR berikutnya gambar)

Kerjakan berurutan 1 → 2 → 3, **rilis terpisah** (pengembangan → preview dicoba pemilik → PR ke main).

### 1. Acak posisi jawaban soal pilihan — SELESAI, sudah dicoba pemilik di preview (2 Nov 2026), dirilis lewat PR ke main
- Masalah: soal pilihan orang tua (termasuk dari foto) tidak diacak (keputusan Tahap 9), jadi kunci sering di A/B. Soal AI sudah diacak (`acakPilihan`).
- Setiap **Kerjakan** (termasuk ulang) → urutan pilihan diacak di server saat membuat sesi (`app/api/soal/pilihan`), logika murni di `lib/acakPilihan.ts`.
- **Posisi kunci dijamin berbeda dari percobaan sebelumnya** pada paket yang sama untuk pemain itu. Sumbernya **sesi "Kerjakan" terakhir** (`players/{pid}/sesi` dengan `setId` sama dan `sumber: "set"`; `soalSesiTerakhirPaket` di `lib/server/sesi.ts`), bukan `attempts`: sesi yang ditinggal juga dihitung karena anak sudah melihat urutannya; sesi "soal mirip" tidak dihitung. Soal dicocokkan lewat teks soal (nomor sama didahulukan), jadi tetap benar walau paket diubah. Query tanpa `orderBy` (tidak perlu indeks gabungan).
- **Pengecualian otomatis** (`merujukPilihanLain`): soal yang pilihannya merujuk pilihan lain ("Semua benar/salah", "Semua … di atas", "Tidak ada yang benar", "Bukan salah satu …", "A dan B benar", "a, b, dan c", "B atau C", "Jawaban A …", "All/None of the above") tidak diacak. Editor menampilkan catatan "Urutan pilihan soal ini tidak diacak…" di soal itu.
- Saklar per paket di editor (kartu "Cek dulu"): **"Acak urutan pilihan"**, bawaan menyala. Field `acakPilihan` di `soalPilihan`; paket lama tanpa field dianggap menyala.
- **Urutan soal TIDAK diacak** (keputusan pemilik).
- Uji: `acak-test.ts` (pola rujukan, sebaran, kunci selalu pindah, pencocokan teks), `api9-test.mjs` (bagian "Acak posisi jawaban"), `admin-ui-test.js` (saklar, catatan), `pilihan-ui-test.js` (paket uji memakai `acakPilihan: false` supaya posisi kunci tetap), `a11y-test.js` lulus.
- Dicoba pemilik di preview: letak jawaban berpindah dan saklar berfungsi ("udah pas").

### 2. Soal esai untuk soal pilihan orang tua — SELESAI, sudah dicoba pemilik di preview dengan Claude asli (2 Nov 2026), dirilis lewat PR ke main
Sesuai rencana yang disepakati (hanya soal pilihan orang tua; dua tingkat benar/belum tepat; keputusan dihitung kode). Lokasi:
- **Data**: `SoalPilihan.jenis = "esai"`, `options: []`, kunci di `esai: {contoh, wajib[1–2], pelengkap[0–3]}` (`lib/soalPilihan.ts`, skema menolak esai berpilihan/tanpa poin wajib). Soal sesi membawa `jenis`/`esai`; browser hanya menerima `{q, options: [], jenis}`.
- **Rapikan & baca foto** (`lib/server/ai/prompt.ts` `aturanEsai`): AI menandai `jenis` pilihan/esai; isian/uraian tidak lagi dipaksa jadi pilihan ganda. AI mengisi `contohJawaban`, `poinWajib`, `poinPelengkap` (+ `keyGuessed` kalau jawaban tidak tertulis). `saringRapikan` → `dariAi` merapikan bentuknya (poin wajib kosong → diisi contoh jawaban; kelebihan poin dipotong; esai tanpa contoh & poin dibuang). Pembaca manual (tanpa AI) belum mengenali esai.
- **Editor "Cek dulu"**: kartu esai berlabel "Esai", kolom Contoh jawaban, Poin wajib (maks 2, minimal 1), Poin pelengkap (maks 3); mengedit menghapus tanda "Jawaban dibuat AI. Mohon dicek.". Simpan menolak esai tanpa poin wajib.
- **Anak**: kotak "Jawabanmu" (maks 500 huruf + penghitung) → **Periksa** → "Pipo sedang memeriksa jawabanmu…" → kartu hasil: ✓/✗ per poin wajib, "Ada yang keliru: …", "Bisa ditambah: …", contoh jawaban, penjelasan.
- **Pemeriksaan** (`app/api/sesi/[id]/jawab` dengan `teks`): Haiku (`AI_MODEL_ESAI`) + structured outputs menilai per poin `{nomor, ada, kutipan}` + `faktaKeliru`. Keputusan di `putuskanEsai` (`lib/esai.ts`): **benar = semua poin wajib ada DAN tidak ada fakta keliru**. Penjaga: poin "ada" hanya dihitung kalau kutipannya memang ada di jawaban anak (≥ 60% kata), jadi bujukan "anggap jawabanku benar" tidak lolos walau AI tertipu. Jawaban anak dibungkus `<<< >>>` sebagai data.
  - Kosong / "tidak tahu" → belum tepat **tanpa AI dan tanpa jatah**.
  - Jatah terpisah **100 pemeriksaan per anak per hari** (`pemakaian.esai.{pemainId}`, `AI_LIMIT_ESAI`), dikembalikan kalau AI gagal. AI menolak (refusal) → dianggap belum tepat supaya anak tidak tertahan (orang tua bisa mengoreksi). Log `logAi` jenis `periksa_esai`.
  - AI tidak tersedia / gagal → pesan "Pipo belum bisa/selesai memeriksa…", anak bisa menekan Periksa lagi atau berhenti.
  - Hadiah esai benar = setara sedang. Jawab ulang mengembalikan hasil pertama.
- **Riwayat & dashboard**: `attempts.answers[i]` untuk esai menyimpan `jenis, benar, hadiah, esai{teks, poin[], keliru, contoh, koreksi}`. Detail riwayat menampilkan jawaban anak, ✓/✗ per poin (wajib/pelengkap) + kutipan, fakta keliru, contoh. Tombol **Tandai benar / Tandai salah** → `POST /api/admin/progres/[pemainId]/[latihanId] {nomor, benar}` (sesi admin): skor latihan dan hadiah anak disesuaikan dalam satu transaksi (`koreksiEsai`, `kurangiHadiah`). Bonus boss Pahlawan di akhir sesi tidak dihitung ulang. Grafik di halaman yang sedang terbuka baru ikut berubah setelah dibuka ulang.
- **Soal mirip (AI)** tetap pilihan ganda; contoh esai dikirim sebagai "soal + Jawaban: …" setelah contoh pilihan ganda.
- Uji: `esai-test.ts` (keputusan, penjaga kutipan, jawaban kosong, skema, kurangi hadiah), `api13-test.mjs` (rapikan, simpan, kerjakan, periksa, jatah, bujukan, AI rusak, riwayat, koreksi, soal mirip), `esai-ui-test.js` (anak, dashboard, editor + axe). Semua uji lama tetap lulus.
- Dicoba pemilik di preview dengan Claude asli memakai pemain & paket percobaan "Tes" (lalu dihapus): "aman udah semua".
- **Catatan data**: preview dan produksi kemungkinan memakai proyek Firebase yang sama, jadi data percobaan di preview langsung terlihat di produksi. Saat mencoba, pakai pemain/paket percobaan lalu hapus.

### 3. Gambar di soal dari foto — SELESAI, sudah dicoba pemilik di preview dengan Claude asli (2 Nov 2026), dirilis lewat PR ke main
- **Usulan kotak**: prompt baca foto meminta `gambar: {foto, x1, y1, x2, y2}` (skala 0–1000) untuk soal `perluGambar`. `POST /api/admin/baca-foto` kini membalas `{teks, soal, kotak[]}`; `kotak` sejajar dengan `soal`, pecahan 0–1, foto dari 0 (`kotakDariAi` di `lib/gambarSoal.ts`; kotak tidak valid → null). Kotak tidak ikut disimpan.
- **Editor** (`components/admin/PotongGambar.tsx`): foto yang sudah diperkecil disimpan **hanya di memori halaman**. Soal `perluGambar` dengan usulan langsung menampilkan alat potong: seret di dalam kotak = geser, seret sudut = ubah ukuran (pointer events, `touch-action: none`), keyboard: panah = geser, Shift + panah = ubah ukuran. Ada pilihan "Foto 1/2/…" kalau lebih dari satu foto. "Pakai gambar ini" memotong di browser (`potongGambar` di `lib/foto.ts`: sisi ≤ 900 px, JPEG turun bertahap sampai ≤ ±180 KB). Setelah itu ada pratinjau + "Potong ulang" + "Hapus gambar".
  - Soal lain bisa diberi gambar: "+ Tambah gambar dari foto" (dari foto yang sudah dibaca, atau pilih foto baru tanpa AI, mis. saat mengubah paket lama; kotak awal di tengah).
  - Simpan: potongan diunggah dulu satu per satu (`POST /api/admin/gambar`), lalu paket disimpan dengan `gambarId`. Simpan ditolak kalau masih ada alat potong yang terbuka.
- **Server** (`lib/server/gambarSoal.ts`): `families/{uid}/gambarSoal/{id}` = `{data, media_type, setId, dibuat}`; maks base64 400.000 (±300 KB), maks 1.000 gambar per keluarga. Saat paket disimpan: gambar harus ada dan bukan milik paket lain (`klaimGambar`), lalu gambar paket itu yang tidak dipakai lagi dihapus, juga gambar yatim (tanpa paket) yang lebih tua dari 1 hari (`bersihkanGambar`). Paket dihapus → gambarnya ikut terhapus. Ekspor & hapus data keluarga otomatis mencakup koleksi ini.
- **Anak**: `GET /api/gambar/[id]` (login keluarga itu saja; keluarga lain 404). Gambar tampil di atas soal (`components/GambarSoal.tsx`, disimpan di memori halaman), ketuk → `<dialog>` layar penuh, "Tutup"/Escape/ketuk latar untuk menutup. Bisa untuk soal pilihan ganda maupun esai dari paket orang tua; soal AI tidak punya gambar.
- Belum: gambar belum tampil di detail riwayat dashboard.
- Uji: `gambar-test.ts` (kotak AI, geser, tarik sudut, skema), `api14-test.mjs` (kotak dari baca foto, validasi, klaim/milik paket lain, akses keluarga, bersihkan yatim & paket dihapus), `gambar-ui-test.js` (usulan potongan, seret & tarik sudut, keyboard, isi potongan, simpan, paket lama, anak & perbesar, axe). `foto-ui-test.js` disesuaikan (soal bergambar kini langsung membuka alat potong).
- Dicoba pemilik di preview (iPad, Claude asli, paket/pemain percobaan): "udah pas".

## Upload PDF & Word untuk soal pilihan — SELESAI, sudah dicoba pemilik di preview (15 Nov 2026), dirilis lewat PR ke main

- Tombol **Foto / upload soal** kini menerima foto (maks 5), **satu PDF**, atau **satu file Word (.docx)**. Kalau dokumen dicampur file lain, hanya satu dokumen yang dibaca (ada pemberitahuan). `.doc` lama ditolak dengan pesan "simpan ulang sebagai .docx atau PDF".
- Tanpa pustaka tambahan (memasang paket npm baru tidak diizinkan di sesi pengerjaan):
  - **PDF** dikirim utuh ke Claude sebagai blok `document` (base64) lewat `POST /api/admin/baca-foto {kelas, mapel, pdf: {data}}` — model & jatah sama dengan baca foto, log `baca_pdf`, prompt khusus PDF (`promptBacaFoto({pdf: true})`). Maks base64 4.200.000 (±3 MB, batas kiriman Vercel); dicek di HP sebelum dikirim. PDF tidak disimpan. Karena PDF tidak dirender di HP, **tidak ada usulan potongan gambar**: soal bergambar diberi catatan, gambarnya bisa ditambahkan lewat "+ Tambah gambar dari foto" (mis. tangkapan layar).
  - **Word (.docx)** dibaca **di HP** (`lib/docx.ts`: ZIP dibuka dengan `DecompressionStream`, XML dengan `DOMParser`): teks per paragraf, penomoran otomatis Word ditulis ulang dari `numbering.xml` (1., A., a., i. …), salinan cadangan kotak teks dilewati. File tidak dikirim; teksnya masuk ke kolom Soal lalu langsung **Rapikan soal** (AI, atau pembaca manual kalau AI tidak ada). Gambar di dalam Word tidak ikut (sarankan simpan sebagai PDF/foto kalau soalnya bergambar). Teks dipotong di 20.000 karakter.
  - Tanpa AI, tombol menjadi **"Upload file Word (.docx)"** (hanya .docx).
- Uji: `api15-test.mjs` (validasi PDF, blok dokumen, prompt PDF, tanpa kotak, log & jatah), `dokumen-ui-test.js` (.docx buatan dengan penomoran otomatis & kotak teks, .doc, Word rusak, PDF + foto sekaligus, PDF terlalu besar/palsu, mode tanpa AI). `foto-ui-test.js` disesuaikan dengan keterangan baru.
- Dicoba pemilik di preview dengan file asli: "udah bisa baca file nya".

## Level sulit diperketat + level Olimpiade / Soal Tantangan — SELESAI, sudah dicoba pemilik di preview (19 Nov 2026: "aman"), dirilis lewat PR ke main

Masukan istri pemilik: soal sulit terlalu gampang, ingin soal bergaya olimpiade sesuai jenjang. Disepakati: perketat Sulit **dan** tambah level baru di atasnya.

- **Sulit diperketat** (`promptSoalBaru` → `kriteriaLevel` di `lib/server/ai/prompt.ts`): wajib ≥3 langkah berpikir atau gabungan 2 konsep, bentuk penalaran (memilah informasi, membandingkan, menafsirkan data, "pernyataan yang benar"), pengecoh dari kesalahan umum siswa, tetap materi kelasnya. Effort **high** untuk sulit (`AI_EFFORT_SULIT`, bawaan high); mudah/sedang tetap medium.
- **Level `olimpiade`** (`LEVELS` di `lib/kelas.ts`): tampil **"🏆 Olimpiade"** untuk mapel yang punya kompetisi resmi (`MAPEL_OLIMPIADE`: SD Matematika & IPAS = KSN SD; SMP Matematika, IPA, IPS, Informatika = OSN SMP; SMA Matematika, Fisika, Kimia, Biologi, Ekonomi, Geografi, Informatika = OSN SMA); **Bahasa Inggris** (semua jenjang, permintaan pemilik: anak kelas 5 ikut olimpiade Bahasa Inggris) = "olimpiade Bahasa Inggris tingkat SD/SMP/SMA" — soal & pilihan berbahasa Inggris (kosakata, grammar, dialog, ungkapan, bacaan pendek), pembahasan Bahasa Indonesia, selain itu **"⚡ Soal Tantangan"** (soal HOTS versi tersulit mapel itu). Label lewat `namaLevel(level, mapel)` / `labelLevel(level, mapel)`.
  - Tingkat: seleksi sekolah sampai kabupaten/kota (`promptOlimpiade`). Model **Opus 5.5** (`AI_MODEL_OLIMPIADE`), effort high, `max_tokens` 32.000, batas waktu 110 dtk tanpa coba ulang (timeout → kode `terlalu_lama`, 504, jatah dikembalikan).
  - Selalu **10 soal = 5 gaya lomba + 5 gaya penalaran** (permintaan pemilik setelah membandingkan dengan contoh latihan babak final lomba sains & English kelas 5-6 di Drive keluarga). Dua permintaan Opus dibuat **paralel** (`promptOlimpiade({gaya})`), digabung: lomba dulu lalu penalaran. Kalau salah satu gagal, seluruh paket gagal dan jatah dikembalikan; setiap permintaan dicatat sendiri di `logAi`.
  - Gaya lomba khusus **IPAS SD** (situasi/tabel/percobaan → "kesimpulan/penyebab/dampak paling tepat", pernyataan bernomor, sesekali hitungan dengan rumus ditulis di soal, pengecoh = miskonsepsi) dan **Bahasa Inggris SD** (past tense termasuk isian 2-4 titik, comparative/superlative, cari kalimat salah, arti kata dari konteks, data/tabel dengan beberapa syarat, cerita pendek 80-150 kata). Mapel lain memakai gaya lomba umum. Pola dirangkum, soal contoh tidak disalin.
  - Campuran IPAS SD dibatasi ke bagian **sains** (`TOPIK_SAINS_SD`), bukan IPS.
  - **Materi boleh kosong** → campuran, disimpan sebagai topik "Campuran".
  - Jatah: **3 paket/anak/hari** (diturunkan dari 5 pada 22 Nov 2026 untuk menghemat biaya) (`AI_LIMIT_OLIMPIADE`, penghitung `olimpiade.{pemainId}` di `pemakaian`), tetap ikut dihitung di jatah biasa 20/60.
  - Hadiah per jawaban benar: **2 permata / 50 XP / 50 liter / 4 tulang**.
  - Form: pilihan lebar di bawah Mudah/Sedang/Sulit, keterangan KSN/OSN + "butuh 1–2 menit", jumlah soal disembunyikan. Layar memuat menyebut 1–2 menit. Hasil: setelah sulit ≥80% muncul "Coba level olimpiade/tantangan"; pesan khusus olimpiade yang tetap menyemangati kalau nilainya rendah.
  - Saran: "Siap naik → olimpiade" muncul setelah sulit dikuasai; nilai rendah di olimpiade **tidak** jadi chip "Latih lagi". Dashboard: pita ungu untuk olimpiade di grafik tren.
- Uji: `api16-test.mjs` (model/effort per level, prompt KSN/OSN/tantangan, campuran, validasi, jatah 3/hari, hadiah, riwayat & statistik), `olimpiade-ui-test.js` (form, label per mapel, memuat, hasil, riwayat di 390px), `latihan-test.ts` & `latihan-ui-test.js` disesuaikan.
- Perkiraan biaya: satu paket olimpiade dengan Opus jauh lebih mahal dari paket Sonnet (berpikir panjang); karena itu jatahnya kecil. Pantau `logAi` setelah dicoba.

## Mapel Khalipro — SELESAI, dirilis lewat PR ke main

Permintaan pemilik: pilihan pelajaran "Khalipro" (pelajaran khusus sekolah). Ditambahkan di SD/SMP/SMA sebelum "Lainnya". Isinya belum dijelaskan pemilik, jadi prompt AI (lewat `aturanIslam`, yang juga menampung aturan mapel khusus) melarang AI mengarang istilah/fakta Khalipro: latihan AI hanya sesuai topik yang diketik, soal mirip/bacaan hanya dari bahan orang tua. Uji: `api17`.
- Keputusan pemilik: semua soal dan jawaban Khalipro berbahasa Inggris (teks soal, pilihan, contoh jawaban, poin esai, item menjodohkan), juga untuk soal dari bacaan berbahasa Indonesia; "explain" tetap Bahasa Indonesia (sama seperti Islamic Studies, `soalBerbahasaInggris`).

## Batas paket soal pilihan 100 → 1000 — SELESAI, regresi penuh lulus, dirilis lewat PR ke main

Ibu mencapai batas 100 paket ("Belum tersimpan. Maksimal 100 paket soal pilihan.") — itulah penyebab "tidak bisa simpan" di Android.

- `PAKET_MAKS` = 1000.
- Daftar paket di mode admin kini ringkas (`GET /api/admin/soal-pilihan?ringkas=1` → `PaketDaftar`: id, judul, kelas, mapel, jumlah soal), supaya ratusan paket tidak membuat respons berat (batas respons Vercel ±4,5 MB). Isi lengkap diambil saat "Ubah" (`GET /api/admin/soal-pilihan/[id]`). GET tanpa `ringkas` tetap mengembalikan isi lengkap.
- Uji: `api8` (ringkas, ambil satu paket).

## Gagal simpan tidak terlihat di HP — SELESAI, regresi penuh lulus, dirilis lewat PR ke main

Laporan ibu (Android): mode "Soal sudah ada", tombol Simpan seperti tidak bereaksi. Penyebab pasti tidak terlihat (log Vercel tidak bisa diakses); yang pasti: alasan gagal simpan ditulis di `.form-msg` atas (dekat kolom Soal), jauh dari tombol di bawah. Pemicu paling mungkin: kotak pemotong gambar yang terbuka otomatis setelah baca foto.

- Pesan gagal simpan kini di `galatSimpan`, tepat di atas tombol Simpan; layar menggulir ke kartu soal yang bermasalah (potongan terbuka, jodoh/esai belum lengkap). Tombol menampilkan "Menyimpan…".
- Hanya satu pesan tampil (`setGalat` membungkus `setGalatAtas` dan menghapus `galatSimpan`).
- "Teks soal berubah setelah dirapikan" tidak lagi menghalangi simpan (yang disimpan soal di kartu "Cek dulu").
- Uji: `gambar-ui-test.js` (posisi pesan, gulir ke soal), `admin-ui-test.js`.

## Soal dari bacaan: "Yang wajib ditanyakan" + tingkat Campuran — SELESAI, dicoba pemilik (fitur ok), dirilis lewat PR ke main

Permintaan ibu: (1) ibu menulis hal yang harus ada di soal, sisanya dibuat AI; (2) soal campuran mudah/sedang/sulit.

- Editor mode bacaan: kolom "Yang wajib ditanyakan (boleh kosong)", satu topik/pertanyaan per baris (`bacaWajib` membuang nomor/tanda baris; maks `WAJIB_BACAAN_MAKS` = 100 baris (sama dengan batas soal per paket), 300 karakter). Hanya di editor, tidak disimpan di paket.
- `bagiWajib` membagi hal wajib ke bagian-bagian soal (tiap hal tepat sekali, ke bagian dengan sisa tempat terbanyak). `soal-bacaan` menerima `wajib` (≤ n); prompt: tepat satu soal per hal wajib, sisanya soal buatan AI; hal wajib yang tidak dibahas bacaan tetap dibuat, dengan catatan di penjelasan.
- Tingkat soal: `LEVEL_BACAAN` = campuran (bawaan) / mudah / sedang / sulit. Campuran = ±sepertiga tiap tingkat, urut mudah → sulit, effort tinggi seperti sulit. Tombol tingkat jadi grid 2×2.
- Soal untuk hal wajib ditandai: AI mengisi `wajibRef` (nomor hal wajib di bagian itu, 0 = soal buatan AI); editor memberi label "★ Permintaan Anda: …" + garis oranye di kartu, ringkasan jumlahnya di atas "Cek dulu", dan memberi tahu hal wajib yang belum ada soalnya. Tanda hanya di editor (tidak disimpan).
- Soal kurang (dibuang saringan/kembar, bagian gagal) atau hal wajib terlewat → editor otomatis minta sekali lagi ("Melengkapi soal…") dengan `hindari` (teks soal yang sudah ada, maks 100) + hal wajib yang terlewat; jumlah akhir dirapikan ke permintaan (yang dibuang soal AI biasa paling akhir). Pesan "x dari y" hanya kalau masih kurang setelah itu. Butuh 1 jatah AI tambahan per bagian yang diminta ulang.
- Uji: `wajib-test.ts`, `api17` (wajib, campuran, validasi), `wajib-ui-test.js`.

## Gambar soal terbalik/miring bisa diputar — SELESAI, dirilis lewat PR ke main atas permintaan pemilik (belum dicoba di preview)

Feedback ibu: potongan gambar dari bacaan terbalik (halaman difoto dengan buku terbalik; AI tetap bisa membaca teksnya).

- `salin-bacaan`: tiap gambar materi kini punya `putar` (0/90/180/270, searah jarum jam) dari AI; editor memutar potongan otomatis (`putarGambar` di `lib/foto.ts`).
- Tombol "Putar ↻" di setiap gambar soal di editor (gambar baru maupun yang sudah tersimpan → disimpan ulang sebagai gambar baru).
- Uji: `api17` (putar), `gambar-bacaan-ui-test.js` (putar otomatis 90°, tombol Putar).

## Soal bergambar dari bacaan — SELESAI, sudah dicoba pemilik (berhasil), dirilis lewat PR ke main

Permintaan ibu: soal dari halaman materi bertabel bergambar (mis. Seni Rupa SD 5, tabel simpul/ikatan: Nama | Kegunaan | Gambar).

- `salin-bacaan` kini juga mengembalikan `gambar: [{label, kotak}]` — gambar materi di foto/halaman PDF (label = nama menurut materi, kotak 0-1). Maks `GAMBAR_BACAAN_MAKS` (40).
- Editor menyimpan daftar itu di memori HP (`gambarBacaan`) + foto/halaman PDF-nya di `foto` (bacaan baru mengganti, bacaan tambahan menambah; kolom bacaan dikosongkan → daftar dibuang).
- `soal-bacaan` menerima `gambar` (label saja). AI diminta ±sepertiga soal bergambar dengan `gambarRef` (label tidak boleh disebut di soal). Respons `{ soal, gambarRef }`; nomor tak dikenal → 0.
- Editor memotong gambarnya otomatis (`potongGambar`) → `gambarBaru`; kalau gagal, kotak pemotong dibuka. Disimpan seperti gambar soal biasa (hanya potongan).
- Uji: `api17` (gambar materi, gambarRef), `gambar-bacaan-ui-test.js` (potongan sesuai nomor, anak melihat gambar).

## Halaman materi bertabel & bergambar bisa jadi bacaan — SELESAI, dirilis lewat PR ke main

Masukan (4 Des 2026, buku Seni Rupa SD 5 "Jenis-Jenis Simpul/Ikatan": tabel Nama | Kegunaan | Gambar, dengan coretan pensil): "tulisannya tidak terbaca terus".
- Mode "Soal sudah ada" + foto/PDF tanpa soal (halaman materi): pesan menyarankan, dan tombol **"Buat soal dari bacaan ini"** memindahkan ke mode bacaan lalu menyalin bacaan dari file yang sama (tanpa unggah ulang).
- Prompt salin bacaan: materi bertabel disalin lengkap sebagai tabel; sel gambar diisi uraian singkat "[gambar: …]"; coretan/garis bawah/nomor tulisan tangan diabaikan; teks kosong hanya bila benar-benar tidak ada tulisan materi.
- Uji: `tawar-bacaan-ui-test.js`, `api17-test.mjs`.

## Jumlah soal dari bacaan bebas — SELESAI, dirilis lewat PR ke main atas permintaan pemilik

Masukan ibu (3 Des 2026): jumlah soal "Buat dari bacaan" jangan hanya 5/10/15 dan esai jangan hanya 0–3.
- Editor: dua isian angka, **Soal pilihan ganda** dan **Soal esai** (bebas, total 1–100 = `SOAL_PER_PAKET_MAKS`; boleh semua esai). Catatan di bawahnya: total, peringatan bacaan pendek (> 20 soal, bacaan < 2.000 huruf), dan perkiraan waktu (> 30 soal).
- Soal dibuat **per bagian maks 10 soal** (`BACAAN_PER_BAGIAN`, `bagiSoalBacaan`), 3 bagian sekaligus, dengan kemajuan "(x/y bagian)" di tombol. Tiap bagian diminta memusatkan soal pada bagian bacaan yang berbeda (`bagian: {ke, dari}` di prompt) supaya tidak berulang; soal kembar dibuang; pilihan ganda dulu, esai di akhir. Bagian yang gagal dilaporkan, soal yang sudah jadi tetap bisa disimpan.
- `soalBacaanSchema`: `n` 1–10 per permintaan, `esai` ≤ `n`, `bagian` opsional. Setiap bagian memakai 1 jatah AI orang tua (100/keluarga/hari).
- Uji: `api17-test.mjs`, `bacaan-ui-test.js` (25 PG + 10 esai → 35 soal, > 100 ditolak).

## Soal menjodohkan, isi nama bagian gambar, dan isian tabel — SELESAI, sudah dicoba pemilik di preview ("aman"), dirilis lewat PR #24 ke main

Masukan pemilik (2 Des 2026): soal bergambar yang bagiannya harus diisi, dan soal mencocokkan kiri–kanan. Keputusan pemilik: anak **memilih dari daftar** (cara A), bukan mengetik; isian tabel ikut dibuat.
- Jenis soal baru `jenis: "jodoh"` (`lib/jodoh.ts`): `jodoh: { kiri, kanan, kunci }` (kanan boleh lebih banyak, sebagai pengecoh; maks 15 item kiri). Anak memilih pasangan per item kiri lewat daftar (`<select>`), lalu "Periksa".
- Penilaian oleh kode, tiga tingkat seperti esai: semua tepat = benar; sebagian = **benar dengan catatan** (dihitung benar, kartu & titik kuning, "X dari Y pasangan sudah tepat"); tidak ada = salah. Pasangan yang salah ditunjukkan pasangan benarnya. Kunci tidak dikirim ke browser.
- "Acak urutan pilihan" mengacak urutan daftar kanan (`acakJodoh`).
- **Isi nama bagian gambar** = soal jodoh dengan gambar: AI memberi letak tiap kotak kosong (`titik`, skala halaman); nomor biru 1, 2, 3 digambar di potongan (`potongGambar`), bisa digeser orang tua di layar potong. Item kiri "Nomor 1…n", daftar kanan dari bank kata di lembar (atau jawaban + 1–2 pengecoh).
- **Isian tabel**: tabel ditulis di teks bersama (sel kosong "…"), satu soal esai pendek per sel kosong.
- Baca foto/PDF & rapikan: skema AI menambah `kiri`, `kanan`, `kunciJodoh`, `titik`; AI menentukan pasangan sendiri (garis di lembar bisa jawaban siswa). Soal jodoh tidak lengkap dilaporkan sebagai terlewat.
- Editor "Cek dulu": `EditorJodoh` (ubah item kiri/kanan, pilih pasangan benar, tambah/hapus). Dashboard: hasil per pasangan + kunci. Soal mirip: contoh jodoh ditulis sebagai pasangan; jodoh bergambar dilewati.
- Uji: `jodoh-test.ts`, `api24-test.mjs`, `jodoh-ui-test.js`. `admin-test.ts` disesuaikan (5 pilihan).

## Tabel tampil sebagai tabel — SELESAI, dirilis langsung atas permintaan pemilik

Masukan pemilik (2 Des 2026, soal IPA VII dengan tabel besaran/satuan dan asam-basa): tabel tampil sebagai teks biasa, susah dibaca anak.
- `lib/tabel.ts` (`pecahTabel`): baris "| sel | sel |" (atau "a | b" berjumlah kolom sama, ≥ 2 baris) → blok tabel; baris pemisah markdown dilewati; judul kolom kalau ada pemisah atau ≥ 3 baris. `components/TeksKaya.tsx` menampilkan tabel bergaris (sel dibungkus, menggulir di tempat bila sangat lebar) + teks lain + huruf Arab.
- Dipakai di soal (`.qtext` kini `<div>`), kartu bacaan/teks bersama, kartu "Cek dulu" (`.pv-q-soal`), dan detail dashboard.
- Prompt: `ATURAN_TABEL` di baca foto (q & teksBersama; tabel bukan "perluGambar"), rapikan, salin bacaan, teks bersama, dan pembuat soal (data tabel). Soal lama yang tabelnya sudah ditulis "a | b | c" langsung tampil sebagai tabel; yang dulu diringkas jadi kalimat perlu dibaca ulang.
- Huruf Arab sudah didukung sejak 22 Nov (dikonfirmasi ke pemilik).
- Uji: `tabel-test.ts`, `tabel-ui-test.js`; `dokumen-ui-test.js` disesuaikan (`.pv-q-soal`).

## PDF panjang per 2 halaman, paket 100 soal, mapel Seni Budaya — SELESAI, dirilis langsung atas permintaan pemilik

Pemilik mengirim "LATIHAN SOAL PTS SENI BUDAYA 7" (64 soal, 5 halaman, banyak gambar not balok/recorder) (29 Nov 2026).
- `SOAL_PER_PAKET_MAKS` 50 → **100**. Mapel **Seni Budaya** di SD/SMP/SMA.
- PDF > 2 halaman dibaca **per 2 halaman, 3 bagian serentak** (`bacaPdfBertahap` di editor, `jumlahHalamanPdf` di `lib/pdfHalaman.ts`); `bacaFotoSchema.halaman` + prompt "baca HANYA soal yang DIMULAI di halaman …" (soal yang berlanjut ke halaman berikut tetap disambung; "foto" = nomor halaman asli). Rentang tanpa soal = 200 kosong. Bagian yang gagal dilaporkan, bagian lain tetap dipakai; hasil > 100 soal dipotong dengan catatan.
- Uji: `api23-test.mjs`, `dokumen-ui-test.js` (PDF sah 5 halaman → 3 permintaan, urutan benar, gambar halaman 3). `api9-test.mjs` disesuaikan (nomor di luar batas = 100).

## Esai: "benar dengan catatan" + pemeriksa lebih adil — SELESAI, dirilis langsung atas permintaan pemilik

Keluhan anak-anak (29 Nov 2026): jawaban esai Bahasa Inggris yang maknanya benar dinilai salah ("the exams were starting in six weeks" untuk "Why was Jason worried?"; "eathealthy food" dianggap tidak ada). **Keputusan pemilik mengganti aturan dua tingkat** sebelumnya menjadi tiga:
- 🟢 **Benar**: semua poin wajib ada. 🟡 **Benar dengan catatan**: sebagian (≥ 1) poin wajib ada, tanpa fakta keliru — **dihitung benar** (dapat hadiah), poin yang kurang tampil "+ Bisa dilengkapi: …" (bukan ✗), kartu & titik progres kuning. 🔴 **Salah**: tidak ada poin wajib, atau ada fakta keliru. Logika di `putuskanEsai` (`HasilEsai.catatan`), rekap di `rekapHasil`.
- Layar hasil menampilkan "Benar X · Benar dengan catatan Y · Salah Z" untuk paket berisi esai. Dashboard: "✓ Benar dengan catatan" kuning (hilang kalau orang tua mengoreksi).
- Pemeriksa: **Sonnet** (`AI_MODEL_ESAI`, effort low) menggantikan Haiku; bacaan/teks bersama ikut dikirim sebagai konteks; aturan makna tersirat, salah ketik/spasi, poin gabungan.
- Poin wajib **maks 5** (dulu 2), prompt membuat satu fakta per poin ("sebutkan tiga hal" → tiga poin).
- Uji: `api22-test.mjs`, `catatan-ui-test.js`; `esai-test.ts`, `api13-test.mjs`, `esai-ui-test.js` disesuaikan.

## Jatah pemeriksaan esai 500/anak/hari — SELESAI, dirilis atas permintaan pemilik

- Laporan pemilik (28 Nov 2026, 21.51): anak terhenti "Jatah memeriksa jawaban esai hari ini sudah habis" saat mengerjakan isian Bahasa Inggris. Kode sudah benar (yang gagal dikembalikan); dugaan: paket isian berjumlah banyak dikerjakan berulang. Bawaan `AI_LIMIT_ESAI` 100 → **500** (Haiku, biaya sangat kecil). Uji `api13-test.mjs` disesuaikan.

## Jatah AI orang tua 100/hari — SELESAI, dirilis atas persetujuan pemilik (28 Nov 2026)

- Jatah harian AI Mode admin (rapikan, baca foto/PDF, salin bacaan, soal dari bacaan) per keluarga: 30 → **100** (`AI_LIMIT_RAPIKAN`). Pengaman biaya utama kini batas pengeluaran bulanan di Claude Console. Jatah anak tidak berubah. `.env.example` dibetulkan (nama variabel `AI_LIMIT_RAPIKAN`).

## Label jenis gambar dibaca dari isinya — SELESAI, dirilis langsung ke main atas permintaan pemilik

Laporan pemilik (28 Nov 2026): "AI 400 … image was specified using the image/jpeg media type, but the image appears to be a image/png image". Browser di iPhone kadang menghasilkan PNG walau `toDataURL("image/jpeg")`, sedangkan label selalu JPEG.
- `lib/jenisGambar.ts`: jenis dari byte awal (JPEG/PNG/WEBP). `mintaJson` memakai jenis asli untuk setiap gambar (baca foto, salin bacaan); potongan gambar soal disimpan dengan jenis aslinya.
- Uji: `api18-test.mjs` (PNG berlabel JPEG dikirim sebagai image/png).

## Soal 5 pilihan (A–E) + laporan soal yang terlewat — SELESAI, dirilis langsung ke main atas permintaan pemilik (belum dicoba di preview)

Laporan pemilik (28 Nov 2026, saat memasukkan soal PJOK): baca soal tidak lengkap dan tanpa peringatan. Penyebab: `soalPilihanSchema` hanya menerima maks 4 pilihan, jadi soal A–E (umum di buku SMP/SMA) dibuang diam-diam; soal lain yang tidak lolos pemeriksaan juga dibuang tanpa kabar.
- Soal pilihan orang tua kini **maks 5 pilihan** (`PILIHAN_MAKS`, `HURUF_PILIHAN = "ABCDE"`): skema, jawaban anak (`jawabSchema` 0–4, tetap dicek terhadap jumlah pilihan soal), pembaca manual (A–E), teks kolom Soal, contoh soal mirip, tampilan editor/anak/dashboard. Soal buatan AI tetap tepat 4 pilihan.
- Prompt rapikan & baca foto: soal A–E ditulis lengkap; baca foto "ambil SEMUA soal"; indeks jawaban & `tandaFoto` 0–4.
- `saringDenganLaporan` / `saringRapikanLaporan`: soal yang tidak lolos (atau melebihi 50) masuk `dilewati`; `/api/admin/baca-foto` dan `/api/admin/rapikan` mengirimnya; editor menampilkan "N soal belum bisa dimasukkan karena tidak terbaca utuh: …".
- Uji: `api21-test.mjs`, `lima-pilihan-ui-test.js`.

## Mapel Pendidikan Jasmani (PJOK) — SELESAI, dirilis langsung ke main atas permintaan pemilik (28 Nov 2026)

- "Pendidikan Jasmani (PJOK)" ditambahkan ke `MAPEL` SD/SMP/SMA (nama resmi "Pendidikan Jasmani, Olahraga, dan Kesehatan" melebihi batas 40 huruf). Level tertinggi = Soal Tantangan. Diuji: buat soal biasa & tantangan di kelas 3/8/11, plus uji terkait.

## Teks bersama untuk beberapa soal — SELESAI, sudah dicoba pemilik di preview ("berhasil"), dirilis lewat PR ke main

Masukan pemilik (28 Nov 2026): lembar soal sering punya satu kutipan berita/cerita/tabel yang dipakai beberapa soal ("Perhatikan kutipan berita berikut!" lalu soal 3-4). Dulu teks itu hilang atau menempel di satu soal saja.
- Data: field opsional `stimulus` per soal (`SoalPilihan`, `Soal`, `SoalTanpaKunci`, maks 5.000 huruf), disalin ke setiap soal yang memakainya. Yang dikosongkan tidak disimpan (`isi()` di `lib/server/soalPilihan.ts` membuang nilai undefined).
- AI: properti `teksBersama` di skema rapikan & baca foto (`aturanTeksBersama()`), disalin utuh termasuk kalimat pengantar; baca foto juga diminta menyambung soal yang terpotong ke halaman/foto berikutnya. `tulisTeksSoal` menulis teks bersama sekali ("Teks untuk soal berikut:") di atas kelompoknya. Soal mirip: teks bersama jadi konteks contoh, soal baru wajib berdiri sendiri (bacaan singkat di dalam soal).
- Editor: teks bersama tampil sekali per kelompok ("Teks bersama untuk soal 1–2"), bisa diedit untuk semua soal kelompok sekaligus; soal berikutnya bertanda "Memakai teks bersama di atas."
- Anak: kartu "Bacaan" (komponen yang sama dengan soal dari bacaan) tampil di atas soal yang punya teks bersama, terbuka lagi saat masuk kelompok baru, hilang di soal tanpa teks bersama.
- Uji: `api20-test.mjs`, `teks-bersama-ui-test.js`.

## Anggota keluarga — SELESAI, pemilik sudah mengundang di preview; dirilis ke main atas permintaan pemilik (dicek langsung di produksi)

Permintaan pemilik (23 Nov 2026): istri ingin memakai akun Google sendiri tetapi melihat data keluarga yang sama; data yang sempat dibuat di akun istri dibuang.
- Data: `undangan/{email}` (email diundang, huruf kecil) dan `anggota/{uid}` → `familyId`. Data keluarga tetap di `families/{uidPemilik}` (kini menyimpan `emailPemilik`). Logika di `lib/server/anggota.ts`.
- `requireFamily` (`lib/server/auth.ts`): akun anggota → keluarga pemilik. Kalau ada undangan untuk email terverifikasi akun ini, akun **langsung bergabung** saat login dan `families/{uidAkun}` miliknya **dihapus** (keputusan pemilik), beserta undangan yang pernah dibuatnya. Pengaman: akun yang sudah punya anggota sendiri tidak ikut bergabung; email belum terverifikasi tidak bisa menerima undangan; undangan untuk email yang sudah anggota/diundang keluarga lain ditolak. Maksimal 5 anggota.
- Hak: anggota bisa semuanya (anak, soal pilihan, progres, Mode admin dengan PIN yang sama, unduh data). **Hanya pemilik**: mengundang/mencabut anggota dan menghapus semua data keluarga (server menolak; tombolnya hanya muncul setelah peran pemilik terkonfirmasi). Hapus keluarga ikut menghapus semua undangan & keanggotaan.
- API: `GET/POST/DELETE /api/admin/anggota` (sesi admin). UI: `components/admin/AnggotaKeluarga.tsx` di Mode admin → Pengaturan.
- Dicabut → akun itu kembali ke keluarganya sendiri yang kosong saat permintaan berikutnya. Aturan Firestore tetap menolak semua akses langsung dari browser.
- Uji: `api19-test.mjs` (26 skenario), `anggota-ui-test.js`.

## Gambar soal dari PDF + foto berbeda per soal — SELESAI, sudah dicoba pemilik di preview ("berhasil"), dirilis lewat PR ke main

Masukan istri pemilik (23 Nov 2026): (1) gambar di soal PDF tidak terbaca; (2) setelah menambah gambar dari foto sendiri di soal 1, soal 2 tidak bisa memakai foto lain (terpaku di foto soal 1).
- **PDF**: paket baru `pdfjs-dist` 6.5.438 (build legacy, worker ikut dibundel; dimuat hanya saat PDF diunggah, lewat `lib/pdfHalaman.ts`). Prompt baca PDF kini meminta letak gambar per halaman ("foto" = nomor halaman, kotak 0-1000). Halaman yang memuat gambar digambar di HP (sisi 1568 px) lalu usulan potongan dibuka otomatis seperti foto. PDF dan gambar halamannya tidak disimpan; hanya potongan. Kalau halaman gagal digambar, kembali ke catatan "tambahkan lewat Upload foto baru".
- **Bug foto per soal**: dulu begitu ada satu foto di editor, tombol soal lain hanya membuka alat potong pada foto yang sudah ada. Kini tiap soal punya "Potong dari foto yang sudah ada" dan "+ Upload foto baru"; alat potong punya "Pakai foto lain"; soal bergambar punya "Ganti dengan foto baru". Alat potong dipasang ulang (key) saat foto baru ditambahkan.
- Catatan kunci: "Di lembar soal ditandai …" (berlaku untuk foto dan PDF).
- Uji: `dokumen-ui-test.js` (PDF sah buatan dengan kotak merah → halaman digambar 1568 px, potongan merah terpasang), `gambar-ui-test.js` (soal 3 memakai foto biru baru, bukan foto pertama), `api15-test.mjs` (kotak per halaman), `foto-ui-test.js` (pemilih input disempitkan).

## Perbaikan baca foto halaman padat + batas pemakaian API — SELESAI, sudah dicoba pemilik di preview (foto LKS berhasil setelah limit Claude Console dinaikkan ## Perbaikan baca foto halaman padat — di `pengembangan`, BELUM dicoba pemilik top up), dirilis lewat PR ke main

- Gejala (22 Nov 2026): foto satu halaman LKS Pendidikan Pancasila (8 soal, 3 bergambar, jawaban disilang tangan) selalu gagal dengan "Foto belum berhasil dibaca. Coba sekali lagi." (pesan umum). Log Vercel tidak bisa dibaca dari sesi Claude, jadi penyebab pasti tidak terlihat; dugaan kuat: waktu habis (batas 100 dtk) atau balasan terpotong karena jatah token (16.000), keduanya jatuh ke pesan umum.
- Perbaikan:
  - AI tidak lagi menulis salinan teks kedua: skema baca foto hanya `soal`; teks kolom "Soal" disusun kode (`tulisTeksSoal`), kunci tebakan AI tidak ditulis. Keluaran ±separuhnya.
  - Baca foto & salin bacaan: effort `low` (tugas menyalin), `max_tokens` 32.000, batas waktu 240 dtk, `maxDuration` 300.
  - `mintaJson`: `stop_reason: "max_tokens"` → kode baru `terlalu_panjang` (502); waktu habis/JSON rusak dicatat dengan `console.error` (terlihat di log Vercel).
  - Editor: pesan spesifik untuk `terlalu_lama`/`terlalu_panjang` (sarankan foto setengah halaman/kolom), `json_rusak`, `jaringan`. Jatah dikembalikan saat gagal (sudah begitu).
  - Percobaan pemilik setelah perbaikan di atas (15.17 WIB, preview sudah kode terbaru) **masih gagal dengan pesan umum** → bukan waktu habis/terpotong/koneksi (pesannya sudah beda). Sisa kemungkinan: galat API Claude lain (mis. 400) atau galat platform. Karena log Vercel tidak terjangkau, ditambahkan **kode penyebab** di pesan: `mintaJson` mengirim `AI <status> <type>`, `handle()` mengirim `server <nama galat>`, balasan non-JSON di browser jadi `HTTP <status>`; editor menampilkan "(kode: …)". Menunggu kode dari pemilik.
  - Kode dari pemilik (15.24 WIB): **`AI 400 invalid_request_error`** → server Claude menolak permintaan; alasan lengkap kini ikut ditampilkan (dipotong 160 huruf). `mintaJson` sekarang mencoba ulang **sekali** dengan permintaan dasar (tanpa fallback beta dan tanpa effort) bila ditolak 400. Pemilik menolak pembuatan environment khusus untuk menaruh kunci API di sesi Claude, jadi uji langsung dengan Claude asli tidak dilakukan dari container.
  - **Penyebab sebenarnya ketemu (15.33 WIB)**: alasan 400 = "You have reached your specified API usage limits. You will regain access on 2026-12-01" → batas pengeluaran bulanan di Claude Console tercapai (pemilik perlu menaikkan di Settings → Limits). Galat ini sekarang jadi kode `batas_api` (503, tanpa coba ulang, jatah dikembalikan) dengan pesan pilihan pemilik: "Koneksi terputus karena limit habis. Hubungi orang tuamu." Perbaikan baca foto sebelumnya tetap dipertahankan.
  - **Kunci ditentukan AI, bukan dari tanda di lembar** (masukan pemilik: foto bisa lembar yang sudah dikerjakan anak, jadi tanda silang belum tentu benar). AI mengerjakan tiap soal (effort `medium` untuk baca foto/PDF) dan mengisi `tandaFoto` (pilihan yang ditandai/ditulis di lembar, -1 kalau tidak ada). Server: tanda = jawaban AI → `keyGuessed: false`; beda/tidak ada → `keyGuessed: true`; esai selalu dicek. Editor menampilkan "Di foto ditandai C, tapi menurut AI jawaban yang benar A. Mohon dicek." atau "Tidak ada tanda jawaban di foto…". `tandaFoto` tidak ikut disimpan.
- Uji: `api18-test.mjs` (effort/token, tanpa salinan teks, teks disusun kode, terpotong → `terlalu_panjang`, jatah kembali); `api15-test.mjs` disesuaikan dengan kalimat prompt baru.

## Soal dari bacaan + Pendidikan Agama Islam / Islamic Studies (huruf Arab) — SELESAI, sudah dicoba pemilik di preview ("aman"), dirilis lewat PR ke main

Permintaan pemilik (22 Nov 2026). Keputusan: (1) bacaan **ditampilkan** ke anak saat mengerjakan; (2) dua mapel baru **Pendidikan Agama Islam** dan **Islamic Studies**; (3) ayat/hadits berhuruf Arab yang panjang hanya dari bahan orang tua.

**1. Buat soal dari bacaan** (Mode admin → Soal pilihan → "Cara membuat soal: Buat dari bacaan")
- Langkah 1: bacaan diketik/ditempel, atau foto (maks 5) / PDF disalin AI lewat `POST /api/admin/salin-bacaan` (`promptSalinBacaan`, model baca foto, log `salin_bacaan`), atau Word dibaca di HP. Teks masuk ke kolom "Bacaan atau materi" dan bisa diperbaiki. Foto/file tidak disimpan.
- Langkah 2: "Buat soal dari bacaan" → `POST /api/admin/soal-bacaan {kelas, mapel, teks, n: 5|10|15, level, esai: 0-3}` (`promptSoalBacaan({untuk: "orang tua"})`, model soal, effort high untuk sulit, format rapikan termasuk esai, log `soal_bacaan`). Jawaban wajib didukung isi bacaan. Hasil masuk "Cek dulu" (catatan umum "Soal dibuat AI dari bacaan"), lalu disimpan sebagai paket biasa dengan `dariBacaan: true` dan bacaan di `sourceText`. Kedua langkah memakai jatah "rapikan" keluarga.
- Anak: `POST /api/soal/pilihan` mengirim `bacaan`; layar mengerjakan menampilkan kartu "Bacaan" (bisa ditutup, tinggi maks 45vh dengan gulir). "Buat soal mirip" untuk paket bacaan membuat soal baru dari bacaan yang sama (`untuk: "anak"`, pilihan ganda, bacaan ikut tampil). Bacaan tidak disalin ke dokumen sesi.

**2. Pendidikan Agama Islam & Islamic Studies + huruf Arab**
- Dua mapel baru di SD/SMP/SMA (`MAPEL_ISLAM`). PAI: soal Bahasa Indonesia. **Islamic Studies: soal bahasa Inggris sederhana** (asumsi: pelajaran berbahasa Inggris di sekolah), pembahasan Bahasa Indonesia. Level tertinggi = Soal Tantangan.
- `aturanIslam()` di semua prompt pembuat soal: AI tidak menulis teks Arab ayat/hadits dari ingatan (kecuali basmalah, ta'awudz, Al-Fatihah); kutipan Arab boleh disalin persis dari bacaan/contoh soal orang tua; tidak mengarang hadits; hindari soal khilafiyah.
- `ATURAN_ARAB` di baca foto, rapikan, salin bacaan, soal bacaan: huruf Arab + harakat disalin persis, tanpa transliterasi/terjemahan.
- Tampilan: font **Noto Naskh Arabic** (`--font-arab`, juga cadangan di `--font-body`). `components/TeksCampur.tsx` + `lib/arab.ts` memecah potongan Arab menjadi `<span lang="ar" class="ar">` (isolasi bidi, rtl, 1,3× lebih besar). Dipakai di soal, pilihan, kunci, penjelasan, bacaan, kartu "Cek dulu", dan detail dashboard. Elemen soal/pilihan memakai `dir="auto"` (pilihan yang seluruhnya Arab rata kanan).
- Uji: `api17-test.mjs` (salin bacaan, soal bacaan, paket & sesi bacaan, soal mirip bacaan, aturan PAI/Islamic Studies), `bacaan-ui-test.js` (editor mode bacaan, anak dengan bacaan, huruf Arab rtl/font/ukuran). Pemeriksa target sentuh di `esai-ui-test.js` & `gambar-ui-test.js` kini melewati radio tersembunyi milik segmen (opacity 0; yang disentuh adalah labelnya).
- Perlu dicoba dengan Claude asli: mutu salinan huruf Arab dari foto buku, dan mutu soal dari bacaan.

## Upgrade keamanan Next.js — SELESAI, sudah dicoba pemilik di preview (login iPhone aman), dirilis lewat PR ke main

- `next` dan `eslint-config-next` 16.4.3 → **16.4.6** (perbaikan GHSA-mfr8-8qww-v76h & GHSA-vc7v-qv4w-wrv8, kebocoran cache `'use cache'`; app ini tidak memakai `'use cache'`, jadi sebenarnya tidak terdampak). `npm audit fix` (tanpa `--force`) juga menaikkan `fast-xml-parser` 5.11.2 → 5.12.1 dan `firebase` 13.1.0 → 13.4.0 (minor).
- Semua uji unit, API (api–api16), dan UI dijalankan ulang di emulator: lulus. Build produksi tidak lagi menampilkan peringatan keamanan.
- Sisa `npm audit` yang sengaja dibiarkan: `@grpc/grpc-js` (lewat `@firebase/firestore`) dan `uuid` (lewat `firebase-admin`/`gaxios`). Perbaikannya butuh `--force` yang memasang versi major lain (firebase 9 / firebase-admin 14) dan merusak. Celahnya mengenai server gRPC dan pemakaian `uuid` dengan buffer, yang tidak dipakai app ini. Tunggu rilis firebase/firebase-admin berikutnya.
- Perlu dicoba di preview: **login Google dari iPhone** (karena firebase ikut naik), membuat soal, dan mode admin.

## Perbaikan login di Safari iPhone (setelah rilis)

- Gejala: di HP pemilik muncul "Unable to process request due to missing initial state" di `markas-latihan.firebaseapp.com`. Pop-up login diblokir → app beralih ke `signInWithRedirect` → Safari memisahkan penyimpanan antar-situs, jadi redirect ke domain lain gagal.
- Perbaikan (opsi 3 dokumentasi Firebase "redirect best practices"): `authDomain` = host app sendiri (`lib/firebase/client.ts`, kecuali localhost/emulator) dan `next.config.ts` meneruskan `/__/auth/*` ke `markas-latihan.firebaseapp.com`.
- **Wajib di Google Cloud Console** (proyek markas-latihan → APIs & Services → Credentials → OAuth client "Web client (auto created by Google Service)") → Authorized redirect URIs: `https://markas-latihan.vercel.app/__/auth/handler` dan `https://markas-latihan-git-pengembangan-minions-3f7b.vercel.app/__/auth/handler`. Tanpa ini login Google gagal (redirect_uri_mismatch). Domain baru (mis. markaslatihan.com) juga perlu ditambahkan di sini.
- Container Claude tidak bisa menjangkau firebaseapp.com, jadi penerusan hanya bisa diuji di preview.
- Status: pemilik sudah menambahkan kedua redirect URI, login berhasil di preview dari iPhone yang sebelumnya gagal, lalu dirilis ke produksi lewat PR #2.

## Keputusan teknis penting

- **Firebase** (bukan Supabase): login Google saja; semua data lewat route server dengan Admin SDK; `firestore.rules` menolak semua akses browser.
- **`firebase-admin` 13.10.0** (bukan 14): v14 butuh Node ≥ 22.12 untuk `jose` ESM dan gagal di Vercel. `package.json` juga mengunci `engines.node = 22.x`.
- Firestore memakai **REST** (`preferRest`) di server; di emulator memakai jalur bawaan (`lib/firebase/admin.ts`).
- Kode khusus emulator dikunci `NEXT_PUBLIC_USE_FIREBASE_EMULATOR` yang diberi nilai bawaan `"0"` di `next.config.ts`, supaya terbuang dari build asli. Cek: `grep -rl __masukUji .next/static` harus kosong.
- **Claude API**: `claude-sonnet-5-5`, effort `medium`, structured outputs, `fallbacks: "default"` + beta `server-side-fallback-2026-07-01` (tidak untuk Haiku 5.5). Jatah 20/anak, 60/keluarga per hari WIB dalam transaksi. Log token di `families/{uid}/logAi`.
- Vercel Preview menyimpan Firebase dengan nama salah ketik `FIREBASE_SERVICE_ACOUNT`; `lib/firebase/admin.ts` sementara menerima kedua nama. Hapus cadangan itu setelah pemilik mengganti nama variabelnya.

## Pengujian

Kunci asli tidak tersedia di container; uji memakai Firebase Emulator (butuh Java) dan server Claude tiruan. Skrip ada di [`../scripts/uji`](../scripts/uji).

```bash
npm run emulators                                   # terminal 1
node scripts/uji/mock-claude.mjs /tmp/mock.log      # terminal 2 (port 4010)
NEXT_PUBLIC_USE_FIREBASE_EMULATOR=1 npm run build
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
  ANTHROPIC_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=sk-tiruan npx next start -p 3100
node scripts/uji/api-test.mjs; node scripts/uji/api5-test.mjs; node scripts/uji/api6-test.mjs /tmp/mock.log
node scripts/uji/api7-test.mjs                      # cek jawaban, hadiah, riwayat, statistik, soal contoh
node scripts/uji/api8-test.mjs                      # PIN admin, sesi admin, soal pilihan, rapikan
node scripts/uji/api9-test.mjs /tmp/mock.log        # soal pilihan di sisi anak, soal mirip
node scripts/uji/api16-test.mjs /tmp/mock.log       # level sulit diperketat + olimpiade/tantangan
node scripts/uji/api17-test.mjs /tmp/mock.log       # soal dari bacaan + PAI/Islamic Studies
node scripts/uji/api10-test.mjs                     # ekspor & hapus data keluarga (mode login-lama: ADMIN_LOGIN_ULANG_DETIK=1)
node scripts/uji/api11-test.mjs                     # dashboard progres orang tua
node scripts/uji/api12-test.mjs /tmp/mock.log       # baca foto soal
node scripts/uji/api13-test.mjs /tmp/mock.log       # soal esai: rapikan, periksa per poin, jatah, koreksi orang tua
node scripts/uji/api14-test.mjs /tmp/mock.log       # gambar soal: kotak usulan, simpan potongan, klaim & bersihkan
node scripts/uji/api15-test.mjs /tmp/mock.log       # baca PDF soal
# (api8-test.mjs reset-lama: jalankan server dengan ADMIN_LOGIN_ULANG_DETIK=1)
node scripts/uji/markas-test.js /tmp/shots          # Playwright, layar 390px
node scripts/uji/latihan-ui-test.js /tmp/shots      # Playwright: memuat, HUD 4 dunia, hasil, saran
node scripts/uji/admin-ui-test.js /tmp/shots        # Playwright: mode admin
node scripts/uji/pilihan-ui-test.js /tmp/shots      # Playwright: soal pilihan di markas
node scripts/uji/data-keluarga-ui-test.js /tmp/shots # Playwright: unduh & hapus data keluarga
node scripts/uji/progres-ui-test.js /tmp/shots      # Playwright: dashboard progres
node scripts/uji/foto-ui-test.js /tmp/shots /tmp/mock.log # Playwright: foto / upload soal
node scripts/uji/esai-ui-test.js /tmp/shots         # Playwright: soal esai (anak, dashboard, editor) + axe
node scripts/uji/gambar-ui-test.js /tmp/shots       # Playwright: potong gambar (seret, sudut, keyboard), anak & perbesar + axe
node scripts/uji/dokumen-ui-test.js /tmp/shots /tmp/mock.log # Playwright: upload PDF & Word (.docx)
node scripts/uji/a11y-test.js /tmp/shots           # Playwright + axe-core: aksesibilitas semua layar
node scripts/uji/kontras-test.mjs                   # kontras token 6 tema (tanpa server)
node scripts/uji/akhir-test.js                      # uji akhir brief 15 (pembuka, SMP→SMA, kunci API di jaringan)
npx tsx scripts/uji/hadiah-test.ts; npx tsx scripts/uji/latihan-test.ts; npx tsx scripts/uji/acak-test.ts; npx tsx scripts/uji/esai-test.ts; npx tsx scripts/uji/gambar-test.ts; npx tsx scripts/uji/admin-test.ts; npx tsx scripts/uji/progres-test.ts
```

Login Google asli (popup) tidak bisa diuji di container karena `apis.google.com` diblokir; build emulator menyediakan `window.__masukUji(email)`.

## Catatan kerja dengan pemilik

- Pemilik bekerja dari iPad (Safari). Beri langkah satu per satu, sertakan tautan langsung (mis. `https://vercel.com/minions-3f7b/markas-latihan/settings/environment-variables`).
- Sambungan Vercel di sesi Claude tidak bisa membuat project/deploy/membaca log; deploy dipicu dengan push ke branch. Tidak ada akses ke `*.vercel.app` dari container.
- Safari iPad mengunduh respons JSON, jadi pemeriksaan untuk pemilik dibuat sebagai halaman (`/sehat`), bukan endpoint mentah.
- Domain baru (rencana `markaslatihan.com`, beli di Vercel) harus ditambahkan ke Firebase → Authentication → Authorized domains.
