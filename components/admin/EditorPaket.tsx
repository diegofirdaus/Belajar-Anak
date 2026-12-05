"use client";

import { TeksKaya } from "@/components/TeksKaya";
import { adaTabel } from "@/lib/tabel";
import { TeksCampur } from "@/components/TeksCampur";
import { useId, useRef, useState } from "react";
import { Segment } from "@/components/Segment";
import { useToast } from "@/components/Toast";
import { api, apiMessage, ApiFailure } from "@/lib/api";
import { GambarSoal, muat as muatGambarSoal } from "@/components/GambarSoal";
import { merujukPilihanLain } from "@/lib/acakPilihan";
import { bacaDocx, keBase64 } from "@/lib/docx";
import { potongGambar, putarGambar, siapkanFoto } from "@/lib/foto";
import { gambarHalamanPdf, jumlahHalamanPdf } from "@/lib/pdfHalaman";
import { kotakTengah, type Kotak, type Putar } from "@/lib/gambarSoal";
import { PotongGambar } from "./PotongGambar";
import { JENJANG_INFO, MAPEL, jenjangOf, kelasInJenjang, kelasShort, type Jenjang } from "@/lib/kelas";
import {
  BACAAN_MIN,
  bagiSoalBacaan,
  SOAL_PER_PAKET_MAKS,
  STIMULUS_MAKS,
  FOTO_MAKS,
  JUDUL_MAKS,
  PDF_BASE64_MAKS,
  POIN_HURUF_MAKS,
  POIN_PELENGKAP_MAKS,
  POIN_WAJIB_MAKS,
  TEKS_ADMIN_MAKS,
  GAMBAR_BACAAN_MAKS,
  WAJIB_BACAAN_MAKS,
  WAJIB_BARIS_MAKS,
  HINDARI_MAKS,
  bacaManual,
  bacaWajib,
  bagiWajib,
  type LevelBacaan,
  judulBawaan,
  tulisTeksSoal,
  type KunciEsai,
  type PaketPilihan,
  type SoalPilihan,
} from "@/lib/soalPilihan";
import { JODOH_MAKS, hurufKiri, type KunciJodoh } from "@/lib/jodoh";

const HURUF = "ABCDE";
const TERIMA_AI = "image/*,application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc";
const TERIMA_TANPA_AI = ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc";
const jenisFile = (f: File) =>
  f.type === "application/pdf" || /\.pdf$/i.test(f.name)
    ? "pdf"
    : /\.docx$/i.test(f.name) || f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ? "docx"
      : /\.doc$/i.test(f.name) || f.type === "application/msword"
        ? "doc"
        : f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)
          ? "foto"
          : "lain";

/** Soal di editor + data sementara gambar (tidak ikut disimpan di paket). */
type SoalEditor = SoalPilihan & {
  /** Usulan letak gambar dari AI saat membaca foto. */
  kotakUsulan?: Kotak;
  /** Potongan yang sudah dipilih tapi belum diunggah (base64 JPEG). */
  gambarBaru?: string;
  potongTerbuka?: boolean;
  /** Pilihan yang ditandai di lembar foto/PDF (jawaban anak/kunci tertulis), -1 = tidak ada tanda. Pembanding kunci AI. */
  tandaFoto?: number;
  /** Soal dari bacaan yang dibuat untuk hal wajib orang tua (teks baris itu). Hanya di editor. */
  dariWajib?: string;
};

const keSoal = ({ kotakUsulan: _k, gambarBaru: _g, potongTerbuka: _p, tandaFoto: _t, dariWajib: _w, ...q }: SoalEditor): SoalPilihan => q;
/** Isian jumlah soal → bilangan bulat 0..SOAL_PER_PAKET_MAKS+ (kosong/tidak sah = 0). */
const angkaBacaan = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

const denganTanda = (q: SoalPilihan, t: number | null | undefined): SoalEditor => (q.jenis ? q : { ...q, tandaFoto: t ?? -1 });
const adaGambar = (q: SoalEditor) => Boolean(q.gambarBaru || q.gambarId);
/** Peringatan untuk soal yang terbaca AI tetapi tidak bisa dimasukkan (tidak lolos pemeriksaan). */
const catatanDilewati = (d: string[] | undefined) =>
  d?.length
    ? `${d.length} soal belum bisa dimasukkan karena tidak terbaca utuh: ${d.slice(0, 5).map((x) => `"${x}"`).join(", ")}${d.length > 5 ? ", …" : ""}. Lengkapi soal itu di kolom Soal (nomor, pilihan A–E, "Kunci: …"), lalu tekan "Rapikan soal".`
    : "";
/** PDF panjang dibaca per 2 halaman, 3 bagian sekaligus. */
const HALAMAN_PER_BAGIAN = 2;
const BAGIAN_SERENTAK = 3;
const kurangiGerak = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const CONTOH = `Ketik atau tempel soal di sini. Tidak harus rapi. Contoh:

1. Hasil dari 3/4 + 1/4 adalah...
A. 1/2
B. 1
C. 4/8
D. 2
Kunci: B

2. Ibu punya 12 kue, lalu dibagi rata ke 4 anak. Tiap anak dapat berapa kue?`;

const CONTOH_BACAAN = `Ketik, tempel, atau foto/upload bacaan di sini: cerita, artikel, atau ringkasan materi dari buku.

AI akan membuat soal yang jawabannya ada di bacaan ini. Anak bisa membaca bacaannya saat mengerjakan.`;


/** Editor soal pilihan (brief 7.8): ketik bebas → rapikan (AI atau pembaca manual) → cek → simpan. */
export function EditorPaket({
  sesi,
  paket,
  kelasAwal,
  aiTersedia,
  onSelesai,
  onBatal,
  onSesiHabis,
}: {
  sesi: string;
  paket: PaketPilihan | null;
  kelasAwal: number;
  aiTersedia: boolean;
  onSelesai: () => void;
  onBatal: () => void;
  onSesiHabis: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [judul, setJudul] = useState(paket?.title ?? "");
  const [kelas, setKelas] = useState(paket?.kelas ?? kelasAwal);
  const [mapel, setMapel] = useState(paket?.subject ?? MAPEL[jenjangOf(kelasAwal)][0]);
  const [teks, setTeks] = useState(paket?.sourceText ?? "");
  const [soal, setSoal] = useState<SoalEditor[]>(() => paket?.questions.map((q) => structuredClone(q)) ?? []);
  /** Foto yang dibaca di editor ini (data URL), hanya di memori HP untuk memotong gambar soal. */
  const [foto, setFoto] = useState<string[]>([]);
  const [acakPilihan, setAcakPilihan] = useState(paket?.acakPilihan ?? true);
  /** Mode "Buat soal dari bacaan": teks = bacaan, AI membuat soal; bacaan tampil ke anak. */
  const [dariBacaan, setDariBacaan] = useState(paket?.dariBacaan ?? false);
  // Jumlah soal dari bacaan: bebas (pilihan ganda + esai, total maks SOAL_PER_PAKET_MAKS), disimpan sebagai teks isian.
  const [pgBacaan, setPgBacaan] = useState("10");
  const [levelBacaan, setLevelBacaan] = useState<LevelBacaan>("campuran");
  /** Hal yang wajib ditanyakan (satu per baris), ditulis orang tua. Hanya di editor, tidak disimpan. */
  const [wajibBacaan, setWajibBacaan] = useState("");
  const [esaiBacaan, setEsaiBacaan] = useState("0");
  const [progresBacaan, setProgresBacaan] = useState<string | null>(null);
  /** File yang tidak berisi soal (mis. halaman materi) di mode "Soal sudah ada": tawarkan dibuat soal dari bacaan. */
  const [tawarBacaan, setTawarBacaan] = useState<File[] | null>(null);
  const fileTerakhir = useRef<File[]>([]);
  /** Gambar materi di foto/PDF bacaan (letak di `foto`), untuk soal bergambar. Hanya di memori HP. */
  const [gambarBacaan, setGambarBacaan] = useState<{ label: string; kotak: Kotak; putar?: Putar }[]>([]);
  const [teksBerubah, setTeksBerubah] = useState(false);
  const [galat, setGalatAtas] = useState<string | null>(null);
  /** Pesan gagal simpan: tampil di dekat tombol Simpan (pesan di atas tidak terlihat dari bawah layar HP). */
  const [galatSimpan, setGalatSimpan] = useState<string | null>(null);
  // Satu pesan saja yang tampil: pesan di atas (rapikan/baca file) menggantikan pesan gagal simpan, dan sebaliknya.
  const setGalat = (g: string | null) => {
    setGalatAtas(g);
    setGalatSimpan(null);
  };
  const [merapikan, setMerapikan] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [pakaiAi, setPakaiAi] = useState(aiTersedia);
  const kartuCek = useRef<HTMLDivElement>(null);
  /** Teks status saat membaca foto/PDF/Word, atau null. */
  const [membaca, setMembaca] = useState<string | null>(null);

  const jenjang = jenjangOf(kelas);
  const daftarMapel = MAPEL[jenjang];
  const mapelAktif = daftarMapel.includes(mapel) ? mapel : daftarMapel[0];

  function gantiJenjang(j: Jenjang) {
    setKelas(JENJANG_INFO[j].kelas[0]);
  }

  const pesanSimpan = useRef<HTMLParagraphElement>(null);
  function gagalSimpan(pesan: string, nomor?: number) {
    setGalatAtas(null);
    setGalatSimpan(pesan);
    requestAnimationFrame(() => {
      const kartu = nomor !== undefined ? kartuCek.current?.querySelectorAll("li.pv-q")[nomor] : null;
      (kartu ?? pesanSimpan.current)?.scrollIntoView({ behavior: kurangiGerak() ? "auto" : "smooth", block: kartu ? "start" : "center" });
    });
  }

  function tampilkanCek() {
    requestAnimationFrame(() => kartuCek.current?.scrollIntoView({ behavior: kurangiGerak() ? "auto" : "smooth", block: "start" }));
  }

  function bacaTanpaAi(awalan = "", teksDipakai: string = teks) {
    const r = bacaManual(teksDipakai);
    setSoal(r.soal);
    setTeksBerubah(false);
    const pesan = r.galat.slice(0, 4).join(" ");
    if (!r.soal.length && !r.galat.length) setGalat('Belum ada soal yang terbaca. Mulai setiap soal dengan nomor, misalnya "1. ...".');
    else setGalat((awalan + pesan).trim() || null);
    if (r.soal.length) tampilkanCek();
  }

  /** Upload soal: foto (maks 5), satu PDF, atau satu file Word (.docx). File tidak disimpan. */
  async function unggah(daftar: FileList | null) {
    if (!daftar?.length) return;
    const semua = [...daftar];
    setTawarBacaan(null);
    fileTerakhir.current = semua;
    if (dariBacaan) return unggahBacaan(semua);
    return bacaSoalDariFile(semua);
  }

  /** Pindah ke mode bacaan dan salin bacaan dari file yang tadi tidak berisi soal. */
  function pakaiSebagaiBacaan() {
    const f = tawarBacaan;
    if (!f) return;
    setTawarBacaan(null);
    setDariBacaan(true);
    void unggahBacaan(f);
  }

  async function bacaSoalDariFile(semua: File[]) {
    const dokumen = semua.find((f) => ["pdf", "docx", "doc"].includes(jenisFile(f)));
    if (dokumen) {
      const lain = semua.length - 1;
      const catatan = lain ? `Satu file dibaca sekali unggah; ${lain} file lainnya tidak dibaca.` : "";
      const jenis = jenisFile(dokumen);
      if (jenis === "doc") return setGalat("File Word lama (.doc) belum bisa dibaca. Simpan ulang sebagai .docx atau PDF di Word, lalu unggah lagi.");
      return jenis === "pdf" ? bacaPdf(dokumen, catatan) : bacaWord(dokumen, catatan);
    }
    if (!pakaiAi) return setGalat("Tanpa AI, hanya file Word (.docx) yang bisa dibaca.");
    const fotoSaja = semua.filter((f) => jenisFile(f) === "foto");
    if (!fotoSaja.length) return setGalat("File itu bukan foto, PDF, atau Word. Pilih file soal, ya.");
    return bacaFoto(fotoSaja);
  }

  /** Tambahkan teks bacaan ke kolom Bacaan (dipotong di batas maksimal). */
  function tambahBacaan(isi: string, catatanAwal: string[], sumber: string) {
    const gabung = teks.trim() ? `${teks.trimEnd()}\n\n${isi}` : isi;
    setTeks(gabung.slice(0, TEKS_ADMIN_MAKS));
    setTeksBerubah(true);
    const catatan = [...catatanAwal, gabung.length > TEKS_ADMIN_MAKS ? "Bacaan terlalu panjang; hanya 20.000 karakter pertama yang dipakai." : ""];
    setGalat(catatan.filter(Boolean).join(" ") || null);
    toast(`Bacaan dari ${sumber} sudah masuk. Cek teksnya, lalu tekan "Buat soal dari bacaan".`);
  }

  /** Mode bacaan: foto/PDF disalin AI menjadi teks, Word diambil di HP. Belum membuat soal. */
  async function unggahBacaan(semua: File[]) {
    const dokumen = semua.find((f) => ["pdf", "docx", "doc"].includes(jenisFile(f)));
    const catatan = dokumen && semua.length > 1 ? [`Satu file dibaca sekali unggah; ${semua.length - 1} file lainnya tidak dibaca.`] : [];
    if (dokumen) {
      const jenis = jenisFile(dokumen);
      if (jenis === "doc") return setGalat("File Word lama (.doc) belum bisa dibaca. Simpan ulang sebagai .docx atau PDF di Word, lalu unggah lagi.");
      if (jenis === "docx") {
        setGalat(null);
        setMembaca("Membaca file Word…");
        try {
          const isi = await bacaDocx(dokumen);
          if (!isi.trim()) return setGalat("File Word itu tidak berisi teks. Kalau bacaannya berupa gambar, simpan sebagai PDF atau foto halamannya.");
          tambahBacaan(isi, catatan, "file Word");
        } catch (e) {
          setGalat(e instanceof Error ? e.message : "File Word tidak bisa dibuka.");
        } finally {
          setMembaca(null);
        }
        return;
      }
    }
    if (!pakaiAi) return setGalat("Membaca foto atau PDF butuh AI, dan AI sedang tidak tersedia. Ketik atau tempel bacaannya.");
    const fotoSaja = semua.filter((f) => jenisFile(f) === "foto").slice(0, FOTO_MAKS);
    if (!dokumen && !fotoSaja.length) return setGalat("File itu bukan foto, PDF, atau Word. Pilih file bacaan, ya.");
    if (!dokumen && semua.length > FOTO_MAKS) catatan.push(`Maksimal ${FOTO_MAKS} foto sekali unggah; ${semua.length - FOTO_MAKS} foto lainnya tidak dibaca.`);
    const sumber = dokumen ? "PDF" : `${fotoSaja.length} foto`;
    setGalat(null);
    setMembaca(dokumen ? "Membaca PDF…" : `Membaca ${fotoSaja.length} foto…`);
    // Bacaan baru (kolom kosong) mengganti daftar gambar lama; kalau ditambahkan, gambar ikut ditambahkan.
    const baru = !teks.trim();
    try {
      let hasil: Awaited<ReturnType<typeof api.salinBacaan>>;
      let gambar: { label: string; kotak: Kotak; putar?: Putar }[] = [];
      if (dokumen) {
        const data = await keBase64(dokumen);
        if (data.length > PDF_BASE64_MAKS) return setGalat("PDF terlalu besar (maksimal ±3 MB). Simpan ulang hanya halaman bacaannya, atau foto halamannya.");
        if (!data.startsWith("JVBERi")) return setGalat("File itu bukan PDF yang bisa dibaca.");
        hasil = await api.salinBacaan(sesi, { kelas, mapel: mapelAktif, pdf: { data } });
        // Halaman PDF yang memuat gambar materi digambar di HP supaya gambarnya bisa dipotong.
        const halaman = [...new Set((hasil.gambar ?? []).map((g) => g.kotak.foto + 1))];
        if (halaman.length) {
          setMembaca("Menyiapkan gambar dari PDF…");
          try {
            const peta = await gambarHalamanPdf(new Uint8Array(await dokumen.arrayBuffer()), halaman);
            const urutan = [...peta.keys()];
            const awal = baru ? 0 : foto.length;
            setFoto((f) => [...(baru ? [] : f), ...urutan.map((no) => peta.get(no)!)]);
            gambar = (hasil.gambar ?? []).flatMap((g) => {
              const posisi = urutan.indexOf(g.kotak.foto + 1);
              return posisi >= 0 ? [{ label: g.label, kotak: { ...g.kotak, foto: awal + posisi }, putar: g.putar }] : [];
            });
          } catch (e) {
            console.error("Halaman PDF tidak bisa digambar:", e);
          }
        }
      } else {
        const siap = await siapkanFoto(fotoSaja);
        hasil = await api.salinBacaan(sesi, { kelas, mapel: mapelAktif, gambar: siap });
        const awal = baru ? 0 : foto.length;
        setFoto((f) => [...(baru ? [] : f), ...siap.map((g) => `data:image/jpeg;base64,${g.data}`)]);
        gambar = (hasil.gambar ?? []).map((g) => ({ label: g.label, kotak: { ...g.kotak, foto: g.kotak.foto + awal }, putar: g.putar }));
      }
      setGambarBacaan((lama) => [...(baru ? [] : lama), ...gambar].slice(0, GAMBAR_BACAAN_MAKS));
      if (gambar.length) catatan.push(`${gambar.length} gambar materi ditemukan; sebagian soal akan memakai gambar itu.`);
      tambahBacaan(hasil.teks, catatan, sumber);
    } catch (e) {
      const code = e instanceof ApiFailure ? e.code : "";
      if (code === "kurang_lengkap") setGalat(`Tidak ada bacaan yang terbaca dari ${sumber}. ${dokumen ? "" : "Coba foto lebih dekat dan terang, satu halaman per foto."}`.trim());
      else galatBaca(e, dokumen ? "PDF" : "foto");
    } finally {
      setMembaca(null);
    }
  }

  /** Mode bacaan: AI membuat soal dari bacaan; hasilnya menggantikan soal di kartu "Cek dulu". */
  async function buatDariBacaan() {
    const bacaan = teks.trim();
    if (bacaan.length < BACAAN_MIN) return setGalat("Bacaannya terlalu pendek untuk dibuatkan soal. Tambahkan minimal beberapa kalimat, atau foto/upload bacaannya.");
    if (!pakaiAi) return setGalat("Membuat soal dari bacaan butuh AI, dan AI sedang tidak tersedia.");
    const pg = angkaBacaan(pgBacaan);
    const esai = angkaBacaan(esaiBacaan);
    if (pg + esai < 1) return setGalat("Isi jumlah soal pilihan ganda atau esai (minimal 1).");
    if (pg + esai > SOAL_PER_PAKET_MAKS) return setGalat(`Jumlah soal paling banyak ${SOAL_PER_PAKET_MAKS} per paket (sekarang ${pg + esai}). Kurangi jumlahnya, atau buat paket kedua.`);
    const wajib = bacaWajib(wajibBacaan).map((w) => w.slice(0, WAJIB_BARIS_MAKS));
    if (wajib.length > WAJIB_BACAAN_MAKS) return setGalat(`Yang wajib ditanyakan paling banyak ${WAJIB_BACAAN_MAKS} baris (sekarang ${wajib.length}).`);
    if (wajib.length > pg + esai)
      return setGalat(`Ada ${wajib.length} hal yang wajib ditanyakan, tapi jumlah soal hanya ${pg + esai}. Tambah jumlah soal, atau kurangi daftarnya.`);
    setGalat(null);
    setMerapikan(true);
    // Soal banyak dibuat per bagian (maks BACAAN_PER_BAGIAN soal), 3 bagian sekaligus, supaya cepat dan tidak habis waktu.
    const labelGambar = gambarBacaan.map((g) => g.label);
    type Hasil = { q: SoalPilihan; ref: number; wajib?: string };
    let galatPertama: unknown = null;
    let gagal = 0;
    /** Satu putaran: minta `pgN` pilihan ganda + `esaiN` esai (dengan hal wajib `w`), hindari soal yang sudah ada. */
    const putaran = async (pgN: number, esaiN: number, w: string[], hindari: string[], label: string) => {
      const bagian = bagiSoalBacaan(pgN, esaiN);
      const wajibBagian = bagiWajib(w, bagian);
      const hasilBagian: (Hasil[] | null)[] = bagian.map(() => null);
      let selesai = 0;
      if (bagian.length > 1) setProgresBacaan(`${label} (0/${bagian.length} bagian)`);
      let berikut = 0;
      const pekerja = async () => {
        while (berikut < bagian.length) {
          const k = berikut++;
          try {
            const h = await api.soalBacaan(sesi, {
              kelas,
              mapel: mapelAktif,
              teks: bacaan,
              n: bagian[k].pg + bagian[k].esai,
              level: levelBacaan,
              esai: bagian[k].esai,
              ...(bagian.length > 1 ? { bagian: { ke: k + 1, dari: bagian.length } } : {}),
              ...(labelGambar.length ? { gambar: labelGambar } : {}),
              ...(wajibBagian[k].length ? { wajib: wajibBagian[k] } : {}),
              ...(hindari.length ? { hindari: hindari.slice(-HINDARI_MAKS).map((h) => h.slice(0, WAJIB_BARIS_MAKS)) } : {}),
            });
            hasilBagian[k] = h.soal.map((q, i) => ({ q, ref: h.gambarRef?.[i] ?? 0, wajib: wajibBagian[k][(h.wajibRef?.[i] ?? 0) - 1] }));
          } catch (e) {
            galatPertama ??= e;
            gagal++;
          }
          selesai++;
          if (bagian.length > 1) setProgresBacaan(`${label} (${selesai}/${bagian.length} bagian)`);
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, bagian.length) }, pekerja));
      return hasilBagian.flatMap((h) => h ?? []);
    };
    const kunciSoal = (q: SoalPilihan) => q.q.toLowerCase().replace(/\s+/g, " ").trim();
    /** Gabung tanpa soal kembar (teks sama). */
    const gabung = (lama: Hasil[], baru: Hasil[]) => {
      const dilihat = new Set(lama.map((x) => kunciSoal(x.q)));
      return [...lama, ...baru.filter((x) => !dilihat.has(kunciSoal(x.q)) && dilihat.add(kunciSoal(x.q)))];
    };
    try {
      let semua = gabung([], await putaran(pg, esai, wajib, [], `Membuat ${pg + esai} soal…`));
      // Kurang (soal dibuang saringan/kembar, bagian gagal) atau ada hal wajib terlewat → sekali lagi minta penggantinya.
      const hitung = () => ({ pg: semua.filter((x) => !x.q.esai).length, esai: semua.filter((x) => x.q.esai).length });
      const terlewatDari = () => wajib.filter((w) => !semua.some((x) => x.wajib === w));
      const awal = hitung();
      const kurangPg = Math.max(0, pg - awal.pg);
      const kurangEsai = Math.max(0, esai - awal.esai);
      const lewat = terlewatDari();
      const jatahHabis = galatPertama instanceof ApiFailure && galatPertama.code === "jatah_habis";
      if (semua.length && !jatahHabis && (kurangPg + kurangEsai > 0 || lewat.length)) {
        // Hal wajib terlewat butuh tempat: ditambah ke pilihan ganda (soal AI biasa yang berlebih dibuang di bawah).
        const tambahPg = Math.max(kurangPg, lewat.length - kurangEsai);
        semua = gabung(semua, await putaran(tambahPg, kurangEsai, lewat, semua.map((x) => x.q.q), "Melengkapi soal…"));
      }
      // Jumlah per jenis tidak melebihi permintaan: yang dibuang lebih dulu soal AI biasa yang paling akhir.
      const rapikanJumlah = (daftar: Hasil[], target: number) => {
        let lebih = daftar.length - target;
        return [...daftar].reverse().filter((x) => (lebih > 0 && !x.wajib ? (lebih--, false) : true)).reverse();
      };
      const terpilih = [
        ...rapikanJumlah(semua.filter((x) => !x.q.esai), pg),
        ...rapikanJumlah(semua.filter((x) => x.q.esai), esai),
      ];
      if (!terpilih.length) throw galatPertama ?? new ApiFailure("kurang_lengkap", "kurang_lengkap");
      // Soal bergambar: gambar materi dipotong otomatis dari foto/PDF yang masih ada di HP.
      // Kalau gagal dipotong, kotak pemotong dibuka supaya bisa diatur sendiri.
      const unik: SoalEditor[] = await Promise.all(
        terpilih.map(async ({ q: dasar, ref, wajib: w }) => {
          const q: SoalEditor = w ? { ...dasar, dariWajib: w } : dasar;
          const g = ref > 0 ? gambarBacaan[ref - 1] : undefined;
          const url = g ? foto[g.kotak.foto] : undefined;
          if (!g || !url) return { ...q, perluGambar: undefined };
          try {
            const potongan = await potongGambar(url, g.kotak);
            // Halaman difoto terbalik/miring: potongan diputar supaya tegak.
            const gambarBaru = g.putar ? await putarGambar(`data:image/jpeg;base64,${potongan}`, g.putar) : potongan;
            return { ...q, perluGambar: true, kotakUsulan: g.kotak, gambarBaru };
          } catch {
            return { ...q, perluGambar: true, kotakUsulan: g.kotak, potongTerbuka: true };
          }
        }),
      );
      setSoal(unik);
      setTeksBerubah(false);
      const kurang = pg + esai - unik.length;
      // Hal wajib yang tidak ditandai di soal mana pun: diberi tahu supaya bisa ditambah sendiri atau dibuat ulang.
      const tertanya = new Set(unik.map((q) => q.dariWajib).filter(Boolean));
      const terlewat = wajib.filter((w) => !tertanya.has(w));
      toast(`${unik.length} soal dibuat dari bacaan. Cek dulu sebelum disimpan.`);
      const pesan: string[] = [];
      if (kurang > 0)
        pesan.push(
          `${unik.length} dari ${pg + esai} soal berhasil dibuat${gagal && kurang > 0 ? ` (${gagal} bagian gagal${galatPertama instanceof ApiFailure && galatPertama.code === "jatah_habis" ? " karena jatah AI hari ini habis" : ""})` : ""}. Soal yang sudah ada bisa disimpan; untuk menambah, buat paket kedua.`,
        );
      if (terlewat.length)
        pesan.push(`Belum ketemu soal untuk ${terlewat.length === 1 ? "hal wajib ini" : `${terlewat.length} hal wajib ini`}: ${terlewat.map((w) => `"${w}"`).join(", ")}. Tekan "Buat ulang", atau tambahkan soalnya sendiri.`);
      if (pesan.length) setGalat(pesan.join(" "));
      tampilkanCek();
    } catch (e) {
      const code = e instanceof ApiFailure ? e.code : "";
      if (code === "admin_perlu") return onSesiHabis();
      if (code === "ai_belum_siap") {
        setPakaiAi(false);
        setGalat("Membuat soal dari bacaan butuh AI, dan AI sedang tidak tersedia.");
      } else if (code === "ditolak") setGalat("Bacaan itu tidak bisa diproses. Coba periksa isinya.");
      else if (code === "kurang_lengkap") setGalat('Soalnya belum lengkap. Tekan "Buat soal dari bacaan" sekali lagi.');
      else if (["terlalu_cepat", "terlalu_lama", "jatah_habis", "tidak_valid", "batas_api"].includes(code)) setGalat(apiMessage(e));
      else setGalat(`Soal belum berhasil dibuat (kode: ${e instanceof ApiFailure && e.message !== e.code ? e.message : e instanceof ApiFailure ? e.code : "jaringan"}). Tekan "Buat soal dari bacaan" sekali lagi.`);
    } finally {
      setMerapikan(false);
      setProgresBacaan(null);
    }
  }

  /** Hasil baca foto/PDF: teks masuk ke kolom Soal, soal ke kartu "Cek dulu". */
  function terapkanBacaan(hasil: { teks: string; soal: SoalPilihan[] }, soalBaru: SoalEditor[], sumber: string, catatanAwal: string[]) {
    const kosong = !teks.trim();
    setTeks((t) => (kosong ? hasil.teks : `${t.trimEnd()}\n\n${hasil.teks}`));
    if (kosong || !teksBerubah) {
      // Soal yang sudah dirapikan tetap; soal baru ditambahkan di belakang.
      setSoal((lama) => [...(kosong ? [] : lama), ...soalBaru]);
      setTeksBerubah(false);
    } else {
      setTeksBerubah(true);
    }
    const catatan = [...catatanAwal];
    if (!kosong && teksBerubah) catatan.push(`Teks dari ${sumber} sudah ditambahkan. Tekan "Rapikan soal" supaya soal yang Anda ketik ikut dirapikan.`);
    setGalat(catatan.join(" ") || null);
    toast(`${hasil.soal.length} soal terbaca dari ${sumber}.`);
    if (kosong || !teksBerubah) tampilkanCek();
  }

  function galatBaca(e: unknown, sumber: "foto" | "PDF") {
    const code = e instanceof ApiFailure ? e.code : "";
    if (code === "admin_perlu") return onSesiHabis();
    if (code === "ai_belum_siap") {
      setPakaiAi(false);
      setGalat(`Membaca ${sumber} butuh AI, dan AI sedang tidak tersedia. Ketik soalnya, atau unggah file Word (.docx).`);
    } else if (code === "kurang_lengkap") {
      // Sering terjadi karena halaman berisi materi/bacaan, bukan soal: tawarkan membuat soal dari bacaan itu.
      setTawarBacaan(fileTerakhir.current.length ? fileTerakhir.current : null);
      setGalat(
        `Tidak ada soal yang terbaca dari ${sumber === "foto" ? "foto" : "PDF"} itu. Kalau isinya materi atau bacaan (bukan soal), tekan "Buat soal dari bacaan ini".`,
      );
    }
    else if (code === "ditolak") setGalat(`${sumber === "foto" ? "Foto" : "PDF"} itu tidak bisa diproses. Coba halaman soal yang lain.`);
    else if (code === "terlalu_lama" || code === "terlalu_panjang")
      setGalat(
        sumber === "foto"
          ? "Halaman ini terlalu padat untuk dibaca sekaligus. Coba foto setengah halaman saja (misalnya kolom kiri dulu, lalu kolom kanan), atau kirim fotonya satu per satu. Jatah tidak berkurang."
          : "PDF ini terlalu panjang untuk dibaca sekaligus. Simpan ulang beberapa halaman saja, lalu unggah lagi. Jatah tidak berkurang.",
      );
    else if (code === "json_rusak") setGalat(`Hasil bacaan ${sumber} belum tersusun rapi. Coba sekali lagi; kalau tetap gagal, foto lebih dekat atau setengah halaman saja.`);
    else if (code === "jaringan") setGalat("Koneksi terputus saat mengirim. Pastikan internet stabil, lalu coba lagi.");
    else if (code === "terlalu_cepat" || code === "jatah_habis" || code === "tidak_valid" || code === "batas_api") setGalat(apiMessage(e));
    else if (!(e instanceof ApiFailure)) setGalat(e instanceof Error ? e.message : "File tidak bisa dibuka.");
    else {
      const kode = e.message && e.message !== code ? e.message : code;
      setGalat(`${sumber === "foto" ? "Foto" : "PDF"} belum berhasil dibaca (kode: ${kode}). Coba sekali lagi; kalau tetap gagal, kirimkan kode ini.`);
    }
  }

  /** Foto: dibaca AI; foto disimpan di memori untuk memotong gambar soal, tidak disimpan di server. */
  async function bacaFoto(semua: File[]) {
    const files = semua.slice(0, FOTO_MAKS);
    setGalat(null);
    setMembaca(`Membaca ${files.length} foto…`);
    try {
      const gambar = await siapkanFoto(files);
      const hasil = await api.bacaFoto(sesi, { kelas, mapel: mapelAktif, gambar });
      const awalFoto = foto.length;
      setFoto((f) => [...f, ...gambar.map((g) => `data:image/jpeg;base64,${g.data}`)]);
      const soalFoto: SoalEditor[] = hasil.soal.map((q0, i) => {
        const q = denganTanda(q0, hasil.tanda?.[i]);
        const k = hasil.kotak?.[i];
        return k ? { ...q, kotakUsulan: { ...k, foto: k.foto + awalFoto }, potongTerbuka: true } : q;
      });
      const catatan = semua.length > FOTO_MAKS ? [`Maksimal ${FOTO_MAKS} foto sekali unggah; ${semua.length - FOTO_MAKS} foto lainnya tidak dibaca.`] : [];
      const lewat = catatanDilewati(hasil.dilewati);
      if (lewat) catatan.push(lewat);
      terapkanBacaan(hasil, soalFoto, `${files.length} foto`, catatan);
    } catch (e) {
      galatBaca(e, "foto");
    } finally {
      setMembaca(null);
    }
  }

  /**
   * PDF lebih dari 2 halaman dibaca per 2 halaman (3 bagian sekaligus) supaya tiap permintaan cepat selesai,
   * lalu digabung berurutan. Bagian yang gagal dilaporkan; bagian lain tetap dipakai.
   */
  async function bacaPdfBertahap(file: File, data: string) {
    let jumlah = 0;
    try {
      jumlah = await jumlahHalamanPdf(new Uint8Array(await file.arrayBuffer()));
    } catch (e) {
      console.warn("Jumlah halaman PDF tidak bisa dihitung, dibaca sekaligus:", e);
      jumlah = 0; // tidak bisa dihitung di HP: dibaca sekaligus
    }
    const dasar = { kelas, mapel: mapelAktif, pdf: { data } };
    if (jumlah <= HALAMAN_PER_BAGIAN) return { ...(await api.bacaFoto(sesi, dasar)), gagal: [] as string[] };
    const bagian = Array.from({ length: Math.ceil(jumlah / HALAMAN_PER_BAGIAN) }, (_, i) => ({
      dari: i * HALAMAN_PER_BAGIAN + 1,
      sampai: Math.min(jumlah, (i + 1) * HALAMAN_PER_BAGIAN),
    }));
    let selesai = 0;
    setMembaca(`Membaca PDF ${jumlah} halaman… (0/${bagian.length})`);
    const hasil: (Awaited<ReturnType<typeof api.bacaFoto>> | ApiFailure | Error)[] = Array(bagian.length);
    let berikut = 0;
    const pekerja = async () => {
      while (berikut < bagian.length) {
        const i = berikut++;
        try {
          hasil[i] = await api.bacaFoto(sesi, { ...dasar, halaman: bagian[i] });
        } catch (e) {
          hasil[i] = e instanceof Error ? e : new Error(String(e));
        }
        selesai++;
        setMembaca(`Membaca PDF ${jumlah} halaman… (${selesai}/${bagian.length})`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(BAGIAN_SERENTAK, bagian.length) }, pekerja));
    const berhasil = hasil.filter((h): h is Awaited<ReturnType<typeof api.bacaFoto>> => !(h instanceof Error));
    if (!berhasil.length) throw hasil[0];
    const gagal = hasil.flatMap((h, i) => {
      if (!(h instanceof Error)) return [];
      const r = bagian[i];
      const nama = r.dari === r.sampai ? `Halaman ${r.dari}` : `Halaman ${r.dari}–${r.sampai}`;
      if (h instanceof ApiFailure && h.code === "admin_perlu") return [`${nama} belum terbaca karena sesi admin habis.`];
      return [`${nama} belum terbaca (${h instanceof ApiFailure ? apiMessage(h) : h.message}). Unggah ulang PDF itu, atau foto halamannya.`];
    });
    const semuaSoal = berhasil.flatMap((h) => h.soal);
    if (!semuaSoal.length) throw new ApiFailure("kurang_lengkap");
    // Satu paket maksimal SOAL_PER_PAKET_MAKS soal; sisanya dilaporkan.
    const soal = semuaSoal.slice(0, SOAL_PER_PAKET_MAKS);
    if (semuaSoal.length > soal.length)
      gagal.push(`${semuaSoal.length - soal.length} soal terakhir tidak dimasukkan (maksimal ${SOAL_PER_PAKET_MAKS} soal per paket). Buat paket kedua untuk sisanya.`);
    return {
      teks: tulisTeksSoal(soal),
      soal,
      kotak: berhasil.flatMap((h) => h.kotak).slice(0, soal.length),
      tanda: berhasil.flatMap((h) => h.tanda ?? h.soal.map(() => null)).slice(0, soal.length),
      dilewati: berhasil.flatMap((h) => h.dilewati ?? []),
      gagal,
    };
  }

  /** PDF: dikirim utuh ke AI (maks ±3 MB) lalu dibuang. Gambar soal bisa ditambahkan dari foto/tangkapan layar. */
  async function bacaPdf(file: File, catatanAwal: string) {
    if (!pakaiAi) return setGalat("Membaca PDF butuh AI, dan AI sedang tidak tersedia. Unggah file Word (.docx), atau ketik soalnya.");
    setGalat(null);
    setMembaca("Membaca PDF…");
    try {
      const data = await keBase64(file);
      if (data.length > PDF_BASE64_MAKS)
        return setGalat("PDF terlalu besar (maksimal ±3 MB). Simpan ulang hanya halaman soalnya, atau foto halamannya.");
      if (!data.startsWith("JVBERi")) return setGalat("File itu bukan PDF yang bisa dibaca.");
      const hasil = await bacaPdfBertahap(file, data);
      const catatan = catatanAwal ? [catatanAwal] : [];
      if (hasil.gagal.length) catatan.push(hasil.gagal.join(" "));
      const lewat = catatanDilewati(hasil.dilewati);
      if (lewat) catatan.push(lewat);
      let soalPdf: SoalEditor[] = hasil.soal.map((q, i) => denganTanda(q, hasil.tanda?.[i]));
      // Halaman yang memuat gambar soal digambar di HP, lalu usulan potongannya dibuka seperti dari foto.
      const halaman = [...new Set(hasil.kotak.flatMap((k) => (k ? [k.foto + 1] : [])))];
      let halamanGagal = false;
      if (halaman.length) {
        setMembaca("Menyiapkan gambar dari PDF…");
        try {
          const gambar = await gambarHalamanPdf(new Uint8Array(await file.arrayBuffer()), halaman);
          const urutan = [...gambar.keys()];
          const awalFoto = foto.length;
          setFoto((f) => [...f, ...urutan.map((no) => gambar.get(no)!)]);
          soalPdf = soalPdf.map((q, i) => {
            const k = hasil.kotak[i];
            const posisi = k ? urutan.indexOf(k.foto + 1) : -1;
            return k && posisi >= 0 ? { ...q, kotakUsulan: { ...k, foto: awalFoto + posisi }, potongTerbuka: true } : q;
          });
        } catch (e) {
          console.error("Halaman PDF tidak bisa digambar:", e);
          halamanGagal = true;
        }
      }
      const tanpaUsulan = soalPdf.some((q) => q.perluGambar && !q.kotakUsulan);
      if (halamanGagal || tanpaUsulan)
        catatan.push('Ada soal yang butuh gambar: tambahkan gambarnya lewat "+ Upload foto baru" di soal itu (bisa dari tangkapan layar PDF).');
      terapkanBacaan(hasil, soalPdf, "PDF", catatan);
    } catch (e) {
      galatBaca(e, "PDF");
    } finally {
      setMembaca(null);
    }
  }

  /** Word (.docx): teksnya diambil di HP (file tidak dikirim), dimasukkan ke kolom Soal, lalu dirapikan. */
  async function bacaWord(file: File, catatanAwal: string) {
    setGalat(null);
    setMembaca("Membaca file Word…");
    let isi: string;
    try {
      isi = await bacaDocx(file);
    } catch (e) {
      setMembaca(null);
      return setGalat(e instanceof Error ? e.message : "File Word tidak bisa dibuka.");
    }
    setMembaca(null);
    if (!isi.trim()) return setGalat("File Word itu tidak berisi teks. Kalau soalnya berupa gambar, simpan sebagai PDF atau foto halamannya.");
    const gabung = (teks.trim() ? `${teks.trimEnd()}\n\n${isi}` : isi).slice(0, TEKS_ADMIN_MAKS);
    setTeks(gabung);
    const terpotong = (teks.trim() ? teks.trimEnd().length + 2 : 0) + isi.length > TEKS_ADMIN_MAKS;
    const catatan = [catatanAwal, terpotong ? "Teks terlalu panjang; hanya 20.000 karakter pertama yang dipakai." : ""].filter(Boolean).join(" ");
    await rapikan(gabung, catatan);
  }

  async function rapikan(teksDipakai: string = teks, catatan = "") {
    if (!teksDipakai.trim()) return setGalat("Ketik atau tempel soalnya dulu, ya.");
    setGalat(catatan || null);
    if (!pakaiAi) return bacaTanpaAi(catatan ? `${catatan} ` : "", teksDipakai);
    setMerapikan(true);
    try {
      const { soal: hasil, dilewati } = await api.rapikan(sesi, { kelas, mapel: mapelAktif, teks: teksDipakai });
      const lewat = catatanDilewati(dilewati);
      if (lewat) setGalat([catatan, lewat].filter(Boolean).join(" "));
      // Gambar yang sudah dipotong/diusulkan tetap menempel pada soal dengan teks yang sama.
      setSoal((lama) =>
        hasil.map((q): SoalEditor => {
          const x = lama.find((l) => l.q === q.q && (adaGambar(l) || l.kotakUsulan));
          return x ? { ...q, gambarId: x.gambarId, gambarBaru: x.gambarBaru, kotakUsulan: x.kotakUsulan, perluGambar: x.perluGambar || q.perluGambar } : q;
        }),
      );
      setTeksBerubah(false);
      tampilkanCek();
    } catch (e) {
      const code = e instanceof ApiFailure ? e.code : "";
      if (code === "admin_perlu") return onSesiHabis();
      if (code === "ai_belum_siap") {
        setPakaiAi(false);
        bacaTanpaAi('AI belum bisa dipakai, jadi soal dibaca dari format nomor, pilihan, dan "Kunci: ...". ', teksDipakai);
      } else if (code === "ditolak") setGalat("Teks itu tidak bisa diproses. Coba periksa isinya.");
      else if (["terlalu_cepat", "jatah_habis", "tidak_valid", "batas_api", "terlalu_lama"].includes(code)) setGalat(apiMessage(e));
      else setGalat(`Soal belum berhasil dirapikan (kode: ${e instanceof ApiFailure && e.message !== e.code ? e.message : e instanceof ApiFailure ? e.code : "jaringan"}). Tekan "Rapikan soal" sekali lagi.`);
    } finally {
      setMerapikan(false);
    }
  }

  function pilihKunci(i: number, k: number) {
    setSoal((daftar) => daftar.map((q, j) => (j === i ? { ...q, answer: k, keyGuessed: false } : q)));
  }

  function ubahJodoh(i: number, jodoh: KunciJodoh) {
    setSoal((daftar) => daftar.map((q, j) => (j === i ? { ...q, jodoh, keyGuessed: false } : q)));
  }

  function ubahEsai(i: number, esai: KunciEsai) {
    setSoal((daftar) => daftar.map((q, j) => (j === i ? { ...q, esai, keyGuessed: false } : q)));
  }

  /** Indeks soal terakhir yang memakai teks bersama yang sama dengan soal i (berurutan). */
  const akhirKelompok = (i: number) => {
    let j = i;
    while (j + 1 < soal.length && soal[j + 1].stimulus !== undefined && soal[j + 1].stimulus === soal[i].stimulus) j++;
    return j;
  };

  /** Ubah teks bersama satu kelompok soal sekaligus. Dikosongkan → disimpan tanpa teks bersama. */
  function ubahStimulus(i: number, nilai: string) {
    const akhir = akhirKelompok(i);
    setSoal((daftar) => daftar.map((q, j) => (j >= i && j <= akhir ? { ...q, stimulus: nilai } : q)));
  }

  const ubahSoal = (i: number, f: (q: SoalEditor) => SoalEditor) => setSoal((daftar) => daftar.map((q, j) => (j === i ? f(q) : q)));

  /** Putar gambar soal 90° searah jarum jam (gambar tersimpan ikut diputar; disimpan ulang sebagai gambar baru). */
  async function putarSoal(i: number) {
    const q = soal[i];
    try {
      const url = q.gambarBaru ? `data:image/jpeg;base64,${q.gambarBaru}` : q.gambarId ? await muatGambarSoal(q.gambarId) : null;
      if (!url) return;
      const data = await putarGambar(url, 90);
      ubahSoal(i, (x) => (x.q === q.q ? { ...x, gambarBaru: data, gambarId: undefined } : x));
    } catch {
      setGalat(`Gambar soal nomor ${i + 1} belum bisa diputar. Coba sekali lagi.`);
    }
  }

  /** Foto baru khusus untuk memotong gambar (tanpa AI), mis. saat mengubah paket lama. */
  async function fotoUntukGambar(i: number, daftar: FileList | null) {
    const f = daftar?.[0];
    if (!f) return;
    try {
      const [g] = await siapkanFoto([f]);
      const indeks = foto.length;
      setFoto((x) => [...x, `data:image/jpeg;base64,${g.data}`]);
      ubahSoal(i, (q) => ({ ...q, kotakUsulan: kotakTengah(indeks), potongTerbuka: true }));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Foto tidak bisa dibuka.");
    }
  }

  /** Tombol unggah foto baru untuk gambar soal nomor i (setiap soal bisa memakai foto yang berbeda). */
  const unggahFotoBaru = (i: number, label: string) => (
    <span className="foto-gambar">
      <input
        id={`${id}-gbr-${i}`}
        className="sr-only"
        type="file"
        accept="image/*"
        onChange={(e) => {
          void fotoUntukGambar(i, e.target.files).finally(() => {
            e.target.value = "";
          });
        }}
      />
      <label htmlFor={`${id}-gbr-${i}`} className="linkbtn">
        {label}
      </label>
    </span>
  );

  function hapusSoal(i: number) {
    setSoal((daftar) => daftar.filter((_, j) => j !== i));
  }

  async function simpan() {
    // Soal di kartu "Cek dulu" yang disimpan; teks di kolom atas yang berubah setelah dirapikan tidak menghalangi simpan.
    if (!soal.length) return gagalSimpan(dariBacaan ? 'Tekan "Buat soal dari bacaan" dulu supaya soalnya bisa dicek sebelum disimpan.' : 'Tekan "Rapikan soal" dulu supaya soalnya bisa dicek sebelum disimpan.');
    if (dariBacaan && !teks.trim()) return gagalSimpan("Bacaannya masih kosong. Bacaan ini yang akan dibaca anak saat mengerjakan.");
    const terbuka = soal.findIndex((q) => q.potongTerbuka);
    if (terbuka >= 0)
      return gagalSimpan(
        `Gambar soal nomor ${terbuka + 1} belum selesai dipotong. Tekan "Pakai gambar ini" kalau gambarnya sudah pas, atau "Batal" kalau soal itu tidak perlu gambar.`,
        terbuka,
      );
    setGalat(null);
    setMenyimpan(true);
    // Unggah potongan gambar baru dulu (satu per satu), lalu simpan paket dengan id gambarnya.
    const siap: SoalEditor[] = [];
    try {
      for (const q of soal) {
        if (!q.gambarBaru) {
          siap.push(q);
          continue;
        }
        const gambarId = await api.simpanGambar(sesi, q.gambarBaru);
        siap.push({ ...q, gambarId, gambarBaru: undefined });
      }
    } catch (e) {
      setSoal((lama) => lama.map((q, i) => siap[i] ?? q));
      setMenyimpan(false);
      if (e instanceof ApiFailure && e.code === "admin_perlu") return onSesiHabis();
      return gagalSimpan(`Gambar soal belum berhasil disimpan. ${apiMessage(e)}`);
    }
    setSoal(siap);
    const bersih = siap.map(keSoal).map((q) =>
      q.esai
        ? { ...q, esai: { contoh: q.esai.contoh.trim(), wajib: q.esai.wajib.map((x) => x.trim()).filter(Boolean), pelengkap: q.esai.pelengkap.map((x) => x.trim()).filter(Boolean) } }
        : q.jodoh
          ? { ...q, jodoh: { ...q.jodoh, kiri: q.jodoh.kiri.map((x) => x.trim()), kanan: q.jodoh.kanan.map((x) => x.trim()) } }
          : q,
    );
    const jodohKurang = bersih.findIndex(
      (q) => q.jodoh && (q.jodoh.kiri.length < 2 || [...q.jodoh.kiri, ...q.jodoh.kanan].some((x) => !x) || q.jodoh.kunci.some((k) => k < 0 || k >= q.jodoh!.kanan.length)),
    );
    if (jodohKurang >= 0) {
      setMenyimpan(false);
      return gagalSimpan(`Soal menjodohkan nomor ${jodohKurang + 1} belum lengkap. Isi semua item (minimal 2) dan pilih pasangan yang benar untuk setiap item.`, jodohKurang);
    }
    const tanpaPoin = bersih.findIndex((q) => q.esai && !q.esai.wajib.length);
    if (tanpaPoin >= 0) {
      setMenyimpan(false);
      return gagalSimpan(`Soal esai nomor ${tanpaPoin + 1} belum punya poin wajib. Isi minimal 1 poin yang harus ada di jawaban anak.`, tanpaPoin);
    }
    try {
      await api.simpanPaket(
        sesi,
        { title: judul.trim() || judulBawaan(mapelAktif, kelas), kelas, subject: mapelAktif, sourceText: teks, questions: bersih, acakPilihan, dariBacaan },
        paket?.id,
      );
      toast(`Tersimpan. Muncul untuk ${kelasShort(kelas)} di pelajaran ${mapelAktif}.`);
      onSelesai();
    } catch (e) {
      if (e instanceof ApiFailure && e.code === "admin_perlu") return onSesiHabis();
      gagalSimpan(`Belum tersimpan. ${apiMessage(e)}`);
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <>
      <div className="card">
        {(pakaiAi || dariBacaan) && (
          <Segment
            label="Cara membuat soal"
            columns={2}
            options={[
              { value: "jadi", label: "Soal sudah ada" },
              { value: "bacaan", label: "Buat dari bacaan" },
            ]}
            value={dariBacaan ? "bacaan" : "jadi"}
            onChange={(v) => {
              setDariBacaan(v === "bacaan");
              setGalat(null);
            }}
          />
        )}
        <div className="field">
          <label htmlFor={`${id}-judul`}>Judul paket</label>
          <input
            id={`${id}-judul`}
            className="input"
            type="text"
            maxLength={JUDUL_MAKS}
            placeholder="contoh: Latihan UTS Pecahan"
            value={judul}
            onChange={(e) => setJudul(e.target.value)}
          />
        </div>
        <div className="two-col">
          <div className="field">
            <label htmlFor={`${id}-jenjang`}>Untuk jenjang</label>
            <select id={`${id}-jenjang`} value={jenjang} onChange={(e) => gantiJenjang(e.target.value as Jenjang)}>
              {(Object.keys(JENJANG_INFO) as Jenjang[]).map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-kelas`}>Kelas</label>
            <select id={`${id}-kelas`} value={kelas} onChange={(e) => setKelas(Number(e.target.value))}>
              {JENJANG_INFO[jenjang].kelas.map((k) => (
                <option key={k} value={k}>
                  {jenjang === "SD" ? `Kelas ${k}` : `Kelas ${k} (kelas ${kelasInJenjang(k)} ${jenjang})`}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${id}-mapel`}>Mata pelajaran</label>
          <select id={`${id}-mapel`} value={mapelAktif} onChange={(e) => setMapel(e.target.value)}>
            {daftarMapel.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-teks`}>{dariBacaan ? "Bacaan atau materi" : "Soal"}</label>
          <textarea
            id={`${id}-teks`}
            maxLength={TEKS_ADMIN_MAKS}
            placeholder={dariBacaan ? CONTOH_BACAAN : CONTOH}
            className={dariBacaan ? "teks-bacaan" : undefined}
            dir="auto"
            value={teks}
            onChange={(e) => {
              setTeks(e.target.value);
              setTeksBerubah(true);
              // Bacaan dikosongkan = mulai bacaan baru; gambar materi lama tidak dipakai lagi.
              if (!e.target.value.trim()) setGambarBacaan([]);
            }}
          />
          <span className="pv-note">
            {dariBacaan
              ? "Bacaan ini disimpan dan tampil di atas soal saat anak mengerjakan. Perbaiki kalau ada kata yang salah terbaca."
              : pakaiAi
              ? "AI akan memecah teks jadi soal, pilihan, dan kunci jawaban. Kalau pilihan atau kunci belum ada, AI melengkapinya dan memberi tanda supaya bisa Anda cek."
              : 'Tulis setiap soal dengan nomor, pilihan A sampai D, dan baris "Kunci: ..." supaya bisa dibaca.'}
          </span>
        </div>
        <div className="foto-soal">
          <input
            id={`${id}-foto`}
            className="sr-only"
            type="file"
            accept={pakaiAi ? TERIMA_AI : TERIMA_TANPA_AI}
            multiple={pakaiAi}
            disabled={membaca !== null || merapikan}
            onChange={(e) => {
              const f = e.target.files;
              void unggah(f).finally(() => {
                e.target.value = "";
              });
            }}
          />
          <label htmlFor={`${id}-foto`} className={membaca !== null ? "btn ghost foto-btn sibuk" : "btn ghost foto-btn"} aria-disabled={membaca !== null || undefined}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            {membaca ?? (dariBacaan ? "Foto / upload bacaan" : pakaiAi ? "Foto / upload soal" : "Upload file Word (.docx)")}
          </label>
          <span className="pv-note">
            {dariBacaan
              ? `Bisa foto (maksimal ${FOTO_MAKS} sekali unggah), satu PDF (maksimal ±3 MB), atau satu file Word (.docx). Hanya teks bacaannya yang disimpan; foto dan file dibuang. Hindari memotret nama, nama sekolah, atau wajah anak.`
              : pakaiAi
              ? `Bisa foto (maksimal ${FOTO_MAKS} sekali unggah), satu PDF (maksimal ±3 MB), atau satu file Word (.docx). File hanya dibaca untuk mengambil soal, lalu dibuang (tidak disimpan). Hindari memotret nama, nama sekolah, atau wajah anak.`
              : "Teks soal di file Word (.docx) diambil di HP ini, lalu dibaca dari format nomor, pilihan, dan \"Kunci: ...\"."}
          </span>
        </div>
        {dariBacaan && (
          <>
            <div className="jumlah-bacaan">
              <div className="field">
                <label htmlFor={`${id}-pg`}>Soal pilihan ganda</label>
                <input
                  id={`${id}-pg`}
                  className="input num"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={SOAL_PER_PAKET_MAKS}
                  value={pgBacaan}
                  onChange={(e) => setPgBacaan(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`${id}-esai`}>Soal esai</label>
                <input
                  id={`${id}-esai`}
                  className="input num"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={SOAL_PER_PAKET_MAKS}
                  value={esaiBacaan}
                  aria-describedby={`${id}-jumlah-catatan`}
                  onChange={(e) => setEsaiBacaan(e.target.value)}
                />
              </div>
            </div>
            <p id={`${id}-jumlah-catatan`} className="pv-note">
              Total {angkaBacaan(pgBacaan) + angkaBacaan(esaiBacaan)} soal (maksimal {SOAL_PER_PAKET_MAKS}). Esai = anak mengetik jawaban.
              {angkaBacaan(pgBacaan) + angkaBacaan(esaiBacaan) > 20 && teks.trim().length < 2000
                ? " Bacaannya pendek untuk soal sebanyak ini, jadi sebagian soal bisa mirip-mirip."
                : ""}
              {angkaBacaan(pgBacaan) + angkaBacaan(esaiBacaan) > 30 ? " Soal sebanyak ini butuh 1–3 menit untuk dibuat." : ""}
            </p>
            <div className="field">
              <label htmlFor={`${id}-wajib`}>Yang wajib ditanyakan (boleh kosong)</label>
              <textarea
                id={`${id}-wajib`}
                className="input"
                rows={4}
                placeholder={"Satu hal per baris, misalnya:\nKegunaan simpul pangkal\nApa beda simpul mati dan simpul hidup?"}
                aria-describedby={`${id}-wajib-catatan`}
                value={wajibBacaan}
                onChange={(e) => setWajibBacaan(e.target.value)}
              />
              <span id={`${id}-wajib-catatan`} className="pv-note">
                {bacaWajib(wajibBacaan).length
                  ? `${bacaWajib(wajibBacaan).length} hal ini pasti ditanyakan (satu soal per baris); sisanya ${Math.max(0, angkaBacaan(pgBacaan) + angkaBacaan(esaiBacaan) - bacaWajib(wajibBacaan).length)} soal dibuat AI dari bacaan.`
                  : "Tulis topik atau pertanyaan yang harus ada, satu per baris. AI membuat satu soal untuk tiap baris, sisanya soal lain dari bacaan."}
              </span>
            </div>
            <Segment
              label="Tingkat soal"
              columns={2}
              options={[
                { value: "campuran", label: "Campuran" },
                { value: "mudah", label: "Mudah" },
                { value: "sedang", label: "Sedang" },
                { value: "sulit", label: "Sulit" },
              ]}
              value={levelBacaan}
              onChange={setLevelBacaan}
            />
          </>
        )}
        {galat && (
          <p className="form-msg" role="alert">
            {galat}
          </p>
        )}
        {tawarBacaan && !dariBacaan && (
          <button className="btn ghost" type="button" onClick={pakaiSebagaiBacaan} disabled={membaca !== null}>
            Buat soal dari bacaan ini
          </button>
        )}
        {dariBacaan ? (
          <button className="btn" type="button" onClick={buatDariBacaan} disabled={merapikan || membaca !== null}>
            {merapikan ? (progresBacaan ?? "Membuat soal dari bacaan…") : soal.length ? "Buat ulang soal dari bacaan" : "Buat soal dari bacaan"}
          </button>
        ) : (
          <button className="btn" type="button" onClick={() => rapikan()} disabled={merapikan || membaca !== null}>
            {merapikan ? "Merapikan soal…" : "Rapikan soal"}
          </button>
        )}
      </div>

      {soal.length > 0 && (
        <div className="card" ref={kartuCek} aria-labelledby={`${id}-cek`}>
          <div className="split">
            <h2 id={`${id}-cek`}>Cek dulu sebelum simpan</h2>
            <span className="muted num">{soal.length} soal</span>
          </div>
          <p className="pv-note">
            {dariBacaan && "Soal dibuat AI dari bacaan. Periksa apakah kunci jawabannya sesuai bacaan. "}
            {soal.some((q) => q.dariWajib) && `${soal.filter((q) => q.dariWajib).length} soal dibuat dari daftar wajib Anda (bertanda ★ dan garis oranye). `}
            Ketuk pilihan untuk menjadikannya kunci jawaban.
            {soal.some((q) => q.esai) && " Soal esai dinilai benar kalau semua poin wajib ada di jawaban anak (kata boleh beda) dan tidak ada fakta yang keliru."}
          </p>
          <label className="saklar">
            <input type="checkbox" role="switch" checked={acakPilihan} onChange={(e) => setAcakPilihan(e.target.checked)} />
            <span className="saklar-teks">
              <strong>Acak urutan pilihan</strong>
              <span className="pv-note">
                {acakPilihan
                  ? "Setiap kali dikerjakan, urutan A–D diacak dan letak jawaban benar berpindah. Urutan soal tetap."
                  : "Pilihan tampil persis seperti urutan di sini."}
              </span>
            </span>
          </label>
          <ol className="pv">
            {soal.map((q, i) => (
              <li
                key={`${i}-${q.q}`}
                className={`pv-q${q.keyGuessed || (q.perluGambar && !adaGambar(q)) ? " warn" : ""}${q.dariWajib ? " wajib" : ""}`}
              >
                {q.stimulus !== undefined && q.stimulus !== soal[i - 1]?.stimulus && (
                  <div className="field stimulus-edit">
                    <label htmlFor={`${id}-stim-${i}`}>
                      Teks bersama untuk soal {i + 1}
                      {akhirKelompok(i) > i ? `–${akhirKelompok(i) + 1}` : ""} (tampil di atas soal)
                    </label>
                    {adaTabel(q.stimulus) ? (
                      <>
                        {/* Tabel: tampilkan seperti yang dilihat anak; teks mentah "| … |" hanya saat diubah. */}
                        <div className="stimulus-pratinjau" dir="auto">
                          <TeksKaya teks={q.stimulus} paragraf />
                        </div>
                        <details className="stimulus-ubah">
                          <summary>Ubah teks bersama</summary>
                          <textarea
                            id={`${id}-stim-${i}`}
                            dir="auto"
                            maxLength={STIMULUS_MAKS}
                            value={q.stimulus}
                            onChange={(e) => ubahStimulus(i, e.target.value)}
                          />
                          <span className="pv-note">Tabel ditulis per baris: | sel | sel |. Kosongkan kalau soal ini tidak butuh teks bersama.</span>
                        </details>
                      </>
                    ) : (
                      <>
                        <textarea
                          id={`${id}-stim-${i}`}
                          dir="auto"
                          maxLength={STIMULUS_MAKS}
                          value={q.stimulus}
                          onChange={(e) => ubahStimulus(i, e.target.value)}
                        />
                        <span className="pv-note">Kosongkan kalau soal ini tidak butuh teks bersama.</span>
                      </>
                    )}
                  </div>
                )}
                {q.stimulus !== undefined && q.stimulus === soal[i - 1]?.stimulus && (
                  <span className="pv-note">Memakai teks bersama di atas.</span>
                )}
                {q.dariWajib && <span className="tag-wajib">★ Permintaan Anda: {q.dariWajib}</span>}
                <div className="pv-q-soal">
                  {i + 1}. <TeksKaya teks={q.q} />
                </div>
                {q.esai && <span className="tag-esai">Esai · anak mengetik jawaban</span>}
                {q.jodoh && <span className="tag-esai">Menjodohkan · anak memilih pasangan</span>}
                {q.keyGuessed && (
                  <span className="pv-note warn">
                    {q.jodoh
                      ? "Pasangan yang benar dipilih AI. Mohon dicek."
                      : q.esai
                      ? "Jawaban dibuat AI. Mohon dicek."
                      : q.tandaFoto !== undefined && q.tandaFoto >= 0 && q.tandaFoto !== q.answer
                        ? `Di lembar soal ditandai ${HURUF[q.tandaFoto]}, tapi menurut AI jawaban yang benar ${HURUF[q.answer]}. Mohon dicek.`
                        : q.tandaFoto === -1
                          ? "Tidak ada tanda jawaban di lembar soal, jadi kunci dipilih AI. Mohon dicek."
                          : "Kunci dipilih AI. Mohon dicek."}
                  </span>
                )}
                {q.perluGambar && !adaGambar(q) && !q.potongTerbuka && (
                  <span className="pv-note warn">Soal ini butuh gambar. Potong gambarnya dari foto, atau hapus/ubah soalnya supaya tanpa gambar.</span>
                )}
                {q.potongTerbuka && foto.length > 0 ? (
                  <>
                    <PotongGambar
                      key={`${q.kotakUsulan?.foto ?? -1}-${foto.length}`}
                      nomor={i + 1}
                      foto={foto}
                      awal={q.kotakUsulan ?? kotakTengah(foto.length - 1)}
                      onPakai={(data) => ubahSoal(i, (x) => ({ ...x, gambarBaru: data, potongTerbuka: false }))}
                      onBatal={() => ubahSoal(i, (x) => ({ ...x, potongTerbuka: false }))}
                    />
                    <div className="row-btns">{unggahFotoBaru(i, "Pakai foto lain")}</div>
                  </>
                ) : adaGambar(q) ? (
                  <div className="gambar-editor">
                    <GambarSoal id={q.gambarId} data={q.gambarBaru} alt={`Gambar soal ${i + 1}`} />
                    <div className="row-btns">
                      {foto.length > 0 && (
                        <button type="button" className="linkbtn" onClick={() => ubahSoal(i, (x) => ({ ...x, potongTerbuka: true }))}>
                          Potong ulang
                        </button>
                      )}
                      <button type="button" className="linkbtn" onClick={() => putarSoal(i)}>
                        Putar ↻
                      </button>
                      {unggahFotoBaru(i, "Ganti dengan foto baru")}
                      <button
                        type="button"
                        className="linkbtn danger"
                        onClick={() => ubahSoal(i, (x) => ({ ...x, gambarId: undefined, gambarBaru: undefined }))}
                      >
                        Hapus gambar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="row-btns">
                    {foto.length > 0 && (
                      <button type="button" className="linkbtn" onClick={() => ubahSoal(i, (x) => ({ ...x, potongTerbuka: true }))}>
                        {q.kotakUsulan ? "Lihat usulan gambar" : "Potong dari foto yang sudah ada"}
                      </button>
                    )}
                    {unggahFotoBaru(i, foto.length > 0 ? "+ Upload foto baru" : "+ Tambah gambar dari foto")}
                  </div>
                )}
                {q.optionsAdded && <span className="pv-note">Sebagian pilihan jawaban ditambahkan AI.</span>}
                {acakPilihan && merujukPilihanLain(q.options) && (
                  <span className="pv-note">Urutan pilihan soal ini tidak diacak karena ada pilihan yang merujuk pilihan lain.</span>
                )}
                {q.options.map((o, k) => (
                  <button
                    key={k}
                    type="button"
                    className={k === q.answer ? "pv-opt key" : "pv-opt"}
                    aria-pressed={k === q.answer}
                    onClick={() => pilihKunci(i, k)}
                  >
                    <span className="k">{HURUF[k]}.</span>
                    <span>
                      <TeksCampur teks={o} />
                    </span>
                  </button>
                ))}
                {q.esai && <EditorEsai nomor={i + 1} esai={q.esai} onUbah={(e) => ubahEsai(i, e)} />}
                {q.jodoh && <EditorJodoh nomor={i + 1} jodoh={q.jodoh} onUbah={(j) => ubahJodoh(i, j)} />}
                {q.explain && (
                  <p className="pv-note">
                    Penjelasan: <TeksCampur teks={q.explain} />
                  </p>
                )}
                <button type="button" className="linkbtn danger" onClick={() => hapusSoal(i)}>
                  Hapus soal ini
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {galatSimpan && (
        <p className="form-msg" role="alert" ref={pesanSimpan}>
          {galatSimpan}
        </p>
      )}
      <div className="row-btns">
        <button className="btn" type="button" onClick={simpan} disabled={menyimpan}>
          {menyimpan ? "Menyimpan…" : "Simpan soal pilihan"}
        </button>
        <button className="btn ghost" type="button" onClick={onBatal}>
          Batal
        </button>
      </div>
    </>
  );
}

/** Soal menjodohkan di kartu "Cek dulu": item kiri, pilihan kanan, dan pasangan yang benar. */
function EditorJodoh({ nomor, jodoh, onUbah }: { nomor: number; jodoh: KunciJodoh; onUbah: (j: KunciJodoh) => void }) {
  const { kiri, kanan, kunci } = jodoh;
  const ubahKiri = (k: number, v: string) => onUbah({ ...jodoh, kiri: kiri.map((x, j) => (j === k ? v : x)) });
  const ubahKanan = (k: number, v: string) => onUbah({ ...jodoh, kanan: kanan.map((x, j) => (j === k ? v : x)) });
  const hapusKiri = (k: number) => onUbah({ ...jodoh, kiri: kiri.filter((_, j) => j !== k), kunci: kunci.filter((_, j) => j !== k) });
  // Pilihan kanan dihapus: kunci yang menunjuk ke situ dikosongkan (-1), yang sesudahnya bergeser.
  const hapusKanan = (k: number) =>
    onUbah({ ...jodoh, kanan: kanan.filter((_, j) => j !== k), kunci: kunci.map((x) => (x === k ? -1 : x > k ? x - 1 : x)) });
  return (
    <div className="esai-kunci jodoh-kunci">
      <fieldset className="esai-poin">
        <legend>Item kiri dan pasangan yang benar</legend>
        {kiri.map((x, k) => (
          <div key={k} className="esai-baris jodoh-baris">
            <span className="k">{hurufKiri(k)}.</span>
            <input
              className="input"
              type="text"
              dir="auto"
              maxLength={300}
              aria-label={`Soal ${nomor}, item kiri ${hurufKiri(k)}`}
              value={x}
              onChange={(e) => ubahKiri(k, e.target.value)}
            />
            <select
              aria-label={`Soal ${nomor}, pasangan yang benar untuk ${hurufKiri(k)}`}
              value={kunci[k] ?? -1}
              onChange={(e) => onUbah({ ...jodoh, kunci: kiri.map((_, j) => (j === k ? Number(e.target.value) : (kunci[j] ?? -1))) })}
            >
              <option value={-1}>Pilih…</option>
              {kanan.map((y, j) => (
                <option key={j} value={j}>
                  {j + 1}) {y || "(kosong)"}
                </option>
              ))}
            </select>
            {kiri.length > 2 && (
              <button type="button" className="linkbtn danger" onClick={() => hapusKiri(k)} aria-label={`Hapus item kiri ${hurufKiri(k)} soal ${nomor}`}>
                Hapus
              </button>
            )}
          </div>
        ))}
        {kiri.length < JODOH_MAKS && (
          <button type="button" className="linkbtn" onClick={() => onUbah({ ...jodoh, kiri: [...kiri, ""], kunci: [...kunci, -1] })}>
            + Tambah item kiri
          </button>
        )}
      </fieldset>
      <fieldset className="esai-poin">
        <legend>Pilihan kanan (boleh lebih banyak, sebagai pengecoh)</legend>
        {kanan.map((y, j) => (
          <div key={j} className="esai-baris">
            <span className="k">{j + 1})</span>
            <input
              className="input"
              type="text"
              dir="auto"
              maxLength={300}
              aria-label={`Soal ${nomor}, pilihan kanan ${j + 1}`}
              value={y}
              onChange={(e) => ubahKanan(j, e.target.value)}
            />
            {kanan.length > 2 && (
              <button type="button" className="linkbtn danger" onClick={() => hapusKanan(j)} aria-label={`Hapus pilihan kanan ${j + 1} soal ${nomor}`}>
                Hapus
              </button>
            )}
          </div>
        ))}
        {kanan.length < JODOH_MAKS + 5 && (
          <button type="button" className="linkbtn" onClick={() => onUbah({ ...jodoh, kanan: [...kanan, ""] })}>
            + Tambah pilihan kanan
          </button>
        )}
      </fieldset>
    </div>
  );
}

/** Kunci soal esai di kartu "Cek dulu": contoh jawaban, poin wajib (1–2), poin pelengkap (0–3). */
function EditorEsai({ nomor, esai, onUbah }: { nomor: number; esai: KunciEsai; onUbah: (e: KunciEsai) => void }) {
  const id = useId();
  const ubahPoin = (jenis: "wajib" | "pelengkap", k: number, v: string) => onUbah({ ...esai, [jenis]: esai[jenis].map((x, j) => (j === k ? v : x)) });
  const hapusPoin = (jenis: "wajib" | "pelengkap", k: number) => onUbah({ ...esai, [jenis]: esai[jenis].filter((_, j) => j !== k) });
  const tambahPoin = (jenis: "wajib" | "pelengkap") => onUbah({ ...esai, [jenis]: [...esai[jenis], ""] });

  const daftar = (jenis: "wajib" | "pelengkap", judul: string, maks: number, min: number) => (
    <fieldset className="esai-poin">
      <legend>{judul}</legend>
      {esai[jenis].map((x, k) => (
        <div key={k} className="esai-baris">
          <input
            className="input"
            type="text"
            maxLength={POIN_HURUF_MAKS}
            aria-label={`Soal ${nomor}, ${jenis === "wajib" ? "poin wajib" : "poin pelengkap"} ${k + 1}`}
            value={x}
            onChange={(e) => ubahPoin(jenis, k, e.target.value)}
          />
          {esai[jenis].length > min && (
            <button type="button" className="linkbtn danger" onClick={() => hapusPoin(jenis, k)} aria-label={`Hapus ${jenis === "wajib" ? "poin wajib" : "poin pelengkap"} ${k + 1} soal ${nomor}`}>
              Hapus
            </button>
          )}
        </div>
      ))}
      {esai[jenis].length < maks && (
        <button type="button" className="linkbtn" onClick={() => tambahPoin(jenis)}>
          + Tambah {jenis === "wajib" ? "poin wajib" : "poin pelengkap"}
        </button>
      )}
    </fieldset>
  );

  return (
    <div className="esai-kunci">
      <div className="field">
        <label htmlFor={`${id}-contoh`}>Contoh jawaban</label>
        <textarea
          id={`${id}-contoh`}
          className="esai-contoh"
          maxLength={2000}
          value={esai.contoh}
          onChange={(e) => onUbah({ ...esai, contoh: e.target.value })}
        />
      </div>
      {daftar("wajib", "Poin wajib (harus ada supaya benar)", POIN_WAJIB_MAKS, 1)}
      {daftar("pelengkap", "Poin pelengkap (tidak wajib)", POIN_PELENGKAP_MAKS, 0)}
    </div>
  );
}
