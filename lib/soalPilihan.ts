// Soal pilihan dari orang tua (brief 6 `question_sets`, 7.8). Dipakai server dan browser.
import { z } from "zod";
import { gambarIdSchema } from "./gambarSoal";
import { JODOH_MAKS, hurufKiri, type KunciJodoh } from "./jodoh";
import { MAPEL, jenjangOf, kelasShort } from "./kelas";

export const JUDUL_MAKS = 60;
export const TEKS_ADMIN_MAKS = 20_000;
/** Panjang maksimal teks bersama per soal. */
export const STIMULUS_MAKS = 5_000;
export const SOAL_PER_PAKET_MAKS = 100;
/** Soal pilihan orang tua boleh punya sampai 5 pilihan (A–E), seperti banyak buku/LKS SMP-SMA. */
export const PILIHAN_MAKS = 5;
export const HURUF_PILIHAN = "ABCDE";
/** Batas paket soal pilihan per keluarga (daftar admin hanya memuat ringkasan, isi diambil saat dibuka). */
export const PAKET_MAKS = 1000;

/** Batas soal esai (STATUS "BERIKUTNYA" no. 2). */
export const ESAI_JAWABAN_MAKS = 500;
export const POIN_WAJIB_MAKS = 5;
export const POIN_PELENGKAP_MAKS = 3;
export const POIN_HURUF_MAKS = 200;

/** Kunci soal esai: contoh jawaban, poin wajib (1–2, harus ada), poin pelengkap (boleh tidak ada). */
export type KunciEsai = { contoh: string; wajib: string[]; pelengkap: string[] };

/**
 * Satu soal pilihan orang tua. Pilihan ganda: `options` 2–4 (soal yang dibaca tanpa AI boleh kurang dari 4).
 * Esai (`jenis: "esai"`): `options` kosong, `answer` 0 (tidak dipakai), kunci di `esai`.
 */
export type SoalPilihan = {
  q: string;
  options: string[];
  answer: number;
  explain: string;
  keyGuessed: boolean;
  optionsAdded: boolean;
  /** Dari foto: soal bergantung pada gambar/diagram yang tidak bisa ditampilkan. */
  perluGambar?: boolean;
  jenis?: "esai" | "jodoh";
  esai?: KunciEsai;
  /** Soal menjodohkan / isi gambar bernomor: item kiri, pilihan kanan, kunci. */
  jodoh?: KunciJodoh;
  /** Potongan gambar dari foto (`families/{uid}/gambarSoal/{id}`), tampil di atas soal. */
  gambarId?: string;
  /** Teks bersama (mis. "Perhatikan kutipan berita berikut!" + isinya) yang dipakai beberapa soal; tampil di atas soal. */
  stimulus?: string;
};

const teks = (maks: number) => z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(maks));

export const jodohSchema = z
  .object({
    kiri: z.array(teks(300)).min(2, "Soal menjodohkan butuh minimal 2 item.").max(JODOH_MAKS),
    kanan: z.array(teks(300)).min(2).max(JODOH_MAKS + 5),
    kunci: z.array(z.number().int().min(0)),
  })
  .strict()
  .refine((j) => j.kunci.length === j.kiri.length && j.kunci.every((k) => k < j.kanan.length), "Kunci menjodohkan belum lengkap.");

export const esaiSchema = z
  .object({
    contoh: z.string().max(2000).transform((s) => s.trim()),
    wajib: z.array(teks(POIN_HURUF_MAKS)).min(1, "Soal esai butuh minimal 1 poin wajib.").max(POIN_WAJIB_MAKS),
    pelengkap: z.array(teks(POIN_HURUF_MAKS)).max(POIN_PELENGKAP_MAKS),
  })
  .strict();

export type PaketPilihan = {
  id: string;
  title: string;
  kelas: number;
  subject: string;
  sourceText: string;
  questions: SoalPilihan[];
  /** Acak urutan pilihan setiap kali dikerjakan (bawaan menyala; paket lama tanpa field = menyala). */
  acakPilihan: boolean;
  /** Soal dibuat AI dari bacaan/materi di `sourceText`; bacaan ditampilkan ke anak saat mengerjakan. */
  dariBacaan: boolean;
  createdAt: string;
  updatedAt: string;
};


export const soalPilihanSchema = z
  .object({
    q: teks(2000),
    options: z.array(teks(500)).max(PILIHAN_MAKS),
    answer: z.number().int().min(0).max(PILIHAN_MAKS - 1),
    explain: z.string().max(2000).transform((s) => s.trim()),
    keyGuessed: z.boolean(),
    optionsAdded: z.boolean(),
    perluGambar: z.boolean().optional(),
    jenis: z.enum(["esai", "jodoh"]).optional(),
    esai: esaiSchema.optional(),
    jodoh: jodohSchema.optional(),
    gambarId: gambarIdSchema.optional(),
    stimulus: z
      .string()
      .max(STIMULUS_MAKS)
      .transform((s) => s.trim() || undefined)
      .optional(),
  })
  .superRefine((s, ctx) => {
    if (s.jenis === "jodoh") {
      if (s.options.length) ctx.addIssue({ code: "custom", message: "Soal menjodohkan tidak punya pilihan A–E." });
      if (!s.jodoh) ctx.addIssue({ code: "custom", message: "Soal menjodohkan butuh daftar kiri, kanan, dan kunci." });
      if (s.esai) ctx.addIssue({ code: "custom", message: "Kunci esai hanya untuk soal esai." });
      return;
    }
    if (s.jodoh) ctx.addIssue({ code: "custom", message: "Daftar menjodohkan hanya untuk soal menjodohkan." });
    if (s.jenis === "esai") {
      if (s.options.length) ctx.addIssue({ code: "custom", message: "Soal esai tidak punya pilihan jawaban." });
      if (!s.esai) ctx.addIssue({ code: "custom", message: "Soal esai butuh contoh jawaban dan poin wajib." });
      return;
    }
    if (s.esai) ctx.addIssue({ code: "custom", message: "Kunci esai hanya untuk soal esai." });
    if (s.options.length < 2) ctx.addIssue({ code: "custom", message: "Soal pilihan ganda butuh minimal 2 pilihan." });
    else if (s.answer >= s.options.length) ctx.addIssue({ code: "custom", message: "Kunci jawaban di luar pilihan." });
  });

/**
 * Teks soal untuk kolom "Soal" di editor, disusun dari soal terstruktur hasil baca foto/PDF
 * (AI tidak perlu menulis salinan kedua, jadi lebih cepat). Kunci/jawaban hanya ditulis
 * kalau berasal dari lembar soal (bukan tebakan AI), supaya "Rapikan soal" tetap menandainya.
 */
export function tulisTeksSoal(soal: SoalPilihan[]): string {
  return soal
    .map((s, i) => {
      const baris = s.stimulus && s.stimulus !== soal[i - 1]?.stimulus ? [`Teks untuk soal berikut:\n${s.stimulus}\n`, `${i + 1}. ${s.q}`] : [`${i + 1}. ${s.q}`];
      if (s.jenis === "jodoh" && s.jodoh) {
        const j = s.jodoh;
        j.kiri.forEach((x, k) => baris.push(`${hurufKiri(k)}. ${x}`));
        j.kanan.forEach((x, k) => baris.push(`${k + 1}) ${x}`));
        if (!s.keyGuessed) baris.push(`Kunci: ${j.kunci.map((x, k) => `${hurufKiri(k)}-${x + 1}`).join(", ")}`);
      } else if (s.jenis === "esai") {
        if (s.esai?.contoh && !s.keyGuessed) baris.push(`Jawaban: ${s.esai.contoh}`);
      } else {
        s.options.forEach((o, k) => baris.push(`${HURUF_PILIHAN[k]}. ${o}`));
        if (!s.keyGuessed) baris.push(`Kunci: ${HURUF_PILIHAN[s.answer]}`);
      }
      return baris.join("\n");
    })
    .join("\n\n");
}

export const adalahEsai = (q: { jenis?: string }) => q.jenis === "esai";

export const paketSchema = z
  .object({
    title: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(JUDUL_MAKS)),
    kelas: z.number().int().min(1).max(12),
    subject: z.string().min(1).max(40),
    sourceText: z.string().max(TEKS_ADMIN_MAKS),
    questions: z.array(soalPilihanSchema).min(1, "Belum ada soal yang bisa disimpan.").max(SOAL_PER_PAKET_MAKS),
    acakPilihan: z.boolean().default(true),
    dariBacaan: z.boolean().default(false),
  })
  .strict()
  .refine((p) => !p.dariBacaan || p.sourceText.trim().length > 0, "Bacaannya masih kosong.")
  .refine((p) => MAPEL[jenjangOf(p.kelas)].includes(p.subject), "Mata pelajaran tidak tersedia untuk kelas ini.");
export type PaketBaru = z.infer<typeof paketSchema>;

export const rapikanSchema = z
  .object({
    kelas: z.number().int().min(1).max(12),
    mapel: z.string().min(1).max(40),
    teks: z
      .string()
      .transform((s) => s.trim())
      .pipe(z.string().min(1, "Ketik atau tempel soalnya dulu, ya.").max(TEKS_ADMIN_MAKS, "Teks soal terlalu panjang (maksimal 20.000 karakter).")),
  })
  .strict();

/** Soal dari bacaan (fitur "Buat soal dari bacaan"): jumlah soal dan soal esai yang bisa dipilih orang tua. */
export const JUMLAH_SOAL_BACAAN = [5, 10, 15] as const;
/** Gambar materi di foto/PDF bacaan yang bisa dipakai untuk soal bergambar. */
export const GAMBAR_BACAAN_MAKS = 40;
export const GAMBAR_LABEL_MAKS = 120;

/** Soal dari bacaan dibuat bertahap: satu permintaan AI paling banyak sekian soal. */
export const BACAAN_PER_BAGIAN = 10;
export const BACAAN_MIN = 80;

/**
 * Bagi pilihan ganda & esai ke beberapa bagian (maks BACAAN_PER_BAGIAN soal per bagian).
 * Sisa pilihan ganda ke bagian awal, sisa esai ke bagian akhir, supaya tiap bagian tidak melebihi batas.
 */
export function bagiSoalBacaan(pg: number, esai: number): { pg: number; esai: number }[] {
  let m = Math.max(1, Math.ceil((pg + esai) / BACAAN_PER_BAGIAN));
  for (;;) {
    const bagi = Array.from({ length: m }, (_, k) => ({
      pg: Math.floor(pg / m) + (k < pg % m ? 1 : 0),
      esai: Math.floor(esai / m) + (k >= m - (esai % m) ? 1 : 0),
    }));
    if (bagi.every((b) => b.pg + b.esai <= BACAAN_PER_BAGIAN)) return bagi.filter((b) => b.pg + b.esai > 0);
    m++;
  }
}

/** Hal yang WAJIB ditanyakan (ditulis orang tua, satu per baris): batas jumlah dan panjang tiap baris. */
export const WAJIB_BACAAN_MAKS = SOAL_PER_PAKET_MAKS;
export const WAJIB_BARIS_MAKS = 300;
/** Soal yang sudah ada (teks soal) yang tidak boleh diulang saat melengkapi kekurangan. */
export const HINDARI_MAKS = SOAL_PER_PAKET_MAKS;
export const LEVEL_BACAAN = ["campuran", "mudah", "sedang", "sulit"] as const;
export type LevelBacaan = (typeof LEVEL_BACAAN)[number];

/** Teks "yang wajib ditanyakan" → daftar poin (nomor/tanda baris dibuang, baris kosong dilewati). */
export const bacaWajib = (teks: string): string[] =>
  teks
    .split("\n")
    .map((b) => b.replace(/^\s*(?:\d{1,3}[.)]|[-•*])\s*/, "").trim())
    .filter(Boolean);

/**
 * Bagi poin wajib ke bagian-bagian soal: tiap poin ke bagian yang sisa tempatnya paling banyak,
 * supaya tiap poin ditanyakan tepat sekali dan tidak ada bagian yang kelebihan.
 */
export function bagiWajib(wajib: string[], bagian: { pg: number; esai: number }[]): string[][] {
  const hasil = bagian.map(() => [] as string[]);
  for (const w of wajib) {
    let k = -1;
    let sisa = 0;
    bagian.forEach((b, j) => {
      const s = b.pg + b.esai - hasil[j].length;
      if (s > sisa) [k, sisa] = [j, s];
    });
    if (k < 0) break;
    hasil[k].push(w);
  }
  return hasil;
}

export const soalBacaanSchema = z
  .object({
    kelas: z.number().int().min(1).max(12),
    mapel: z.string().min(1).max(40),
    teks: z
      .string()
      .transform((s) => s.trim())
      .pipe(
        z
          .string()
          .min(BACAAN_MIN, "Bacaannya terlalu pendek untuk dibuatkan soal. Tambahkan minimal beberapa kalimat.")
          .max(TEKS_ADMIN_MAKS, "Bacaan terlalu panjang (maksimal 20.000 karakter)."),
      ),
    /** Jumlah soal satu bagian (orang tua bebas memilih total; editor membaginya per bagian). */
    n: z.number().int().min(1).max(BACAAN_PER_BAGIAN),
    level: z.enum(LEVEL_BACAAN),
    esai: z.number().int().min(0).max(BACAAN_PER_BAGIAN),
    /** Hal yang wajib ditanyakan di bagian ini (dari orang tua); maksimal sebanyak jumlah soal bagian. */
    wajib: z.array(z.string().trim().min(1).max(WAJIB_BARIS_MAKS)).max(BACAAN_PER_BAGIAN).optional(),
    /** Teks soal yang sudah dibuat (putaran melengkapi): AI tidak boleh membuat soal yang sama. */
    hindari: z.array(z.string().trim().min(1).max(WAJIB_BARIS_MAKS)).max(HINDARI_MAKS).optional(),
    /** Bagian ke berapa dari berapa (soal banyak): AI memusatkan soal pada bagian bacaan itu supaya tidak berulang. */
    bagian: z.object({ ke: z.number().int().min(1), dari: z.number().int().min(1).max(20) }).strict().refine((b) => b.ke <= b.dari).optional(),
    /** Label gambar materi dari foto/PDF bacaan (untuk soal bergambar). */
    gambar: z.array(z.string().trim().min(1).max(GAMBAR_LABEL_MAKS)).max(GAMBAR_BACAAN_MAKS).optional(),
  })
  .strict()
  .refine((p) => p.esai <= p.n, "Jumlah soal esai lebih banyak dari jumlah soal.")
  .refine((p) => (p.wajib?.length ?? 0) <= p.n, "Hal yang wajib ditanyakan lebih banyak dari jumlah soal.");

export const pinSchema = z.object({ pin: z.string().regex(/^\d{4}$/, "PIN harus 4 angka.") }).strict();

/** Judul bawaan kalau kosong: "{Mapel} Kelas {k} {Jenjang}". */
export const judulBawaan = (mapel: string, kelas: number) => `${mapel} ${kelasShort(kelas)}`;

/**
 * Cadangan tanpa AI (brief 7.8): baris `1.` / `1)` memulai soal, `A.` / `a)` pilihan (maks 5, A–E),
 * `Kunci: B` / `Jawaban: B` kunci. Baris lain menyambung ke soal atau pilihan terakhir.
 */
export function bacaManual(teksAsli: string): { soal: SoalPilihan[]; galat: string[] } {
  const soal: SoalPilihan[] = [];
  const galat: string[] = [];
  let kini: { no: string; q: string; options: string[]; kunci: string | null } | null = null;

  const simpan = () => {
    if (!kini) return;
    const jawaban = kini.kunci ? HURUF_PILIHAN.indexOf(kini.kunci) : -1;
    if (kini.options.length < 2) galat.push(`Soal nomor ${kini.no} belum punya pilihan A, B, dan seterusnya.`);
    else if (jawaban < 0 || jawaban >= kini.options.length) galat.push(`Soal nomor ${kini.no} belum punya baris "Kunci: ...".`);
    else
      soal.push({
        q: kini.q.trim(),
        options: kini.options.map((o) => o.trim()),
        answer: jawaban,
        explain: "",
        keyGuessed: false,
        optionsAdded: false,
      });
    kini = null;
  };

  for (const baris of teksAsli.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
    let m: RegExpMatchArray | null;
    if ((m = baris.match(/^(?:kunci|jawaban|jawab)\s*(?:jawaban)?\s*[:=]?\s*([A-Ea-e])\b/i))) {
      if (kini) kini.kunci = m[1].toUpperCase();
      continue;
    }
    if ((m = baris.match(/^(\d+)\s*[.)]\s*(.+)$/))) {
      simpan();
      kini = { no: m[1], q: m[2], options: [], kunci: null };
      continue;
    }
    if (kini && (m = baris.match(/^([A-Ea-e])\s*[.)]\s*(.+)$/))) {
      if (kini.options.length < PILIHAN_MAKS) kini.options.push(m[2]);
      continue;
    }
    if (kini) {
      if (kini.options.length) kini.options[kini.options.length - 1] += " " + baris;
      else kini.q += " " + baris;
    }
  }
  simpan();
  return { soal, galat };
}

/** Yang dilihat anak tentang satu paket: tanpa soal dan kunci. */
export type PaketRingkas = { id: string; title: string; subject: string; n: number };
/** Baris daftar paket di mode admin (tanpa bacaan dan soal, supaya ringan walau paketnya ratusan). */
export type PaketDaftar = { id: string; title: string; kelas: number; subject: string; n: number; updatedAt: string };

/** "Buat soal mirip" membuat min(10, max(5, jumlah soal paket)) soal (brief 9.4). */
export const jumlahSoalMirip = (n: number) => Math.min(10, Math.max(5, n));

/** Foto soal (brief roadmap 1, dimajukan): maks 5 foto, sudah diperkecil di browser. Foto tidak disimpan. */
export const FOTO_MAKS = 5;
/** Batas panjang base64 per foto dan total (batas kiriman Vercel ±4,5 MB). */
export const FOTO_BASE64_MAKS = 1_600_000;
export const FOTO_TOTAL_MAKS = 4_200_000;

/** PDF soal (dibaca langsung oleh Claude). Batas base64 mengikuti batas kiriman Vercel (±4,5 MB) → PDF ±3 MB. */
export const PDF_BASE64_MAKS = 4_200_000;

const base64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Baca foto (maks 5) ATAU satu PDF. Foto/PDF tidak disimpan. */
export const bacaFotoSchema = z
  .object({
    kelas: z.number().int().min(1).max(12),
    mapel: z.string().min(1).max(40),
    gambar: z
      .array(
        z
          .object({
            media_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
            data: z.string().min(100).max(FOTO_BASE64_MAKS).regex(base64),
          })
          .strict(),
      )
      .min(1, "Pilih foto soalnya dulu, ya.")
      .max(FOTO_MAKS, `Maksimal ${FOTO_MAKS} foto sekali unggah.`)
      .refine((g) => g.reduce((a, x) => a + x.data.length, 0) <= FOTO_TOTAL_MAKS, "Foto terlalu besar. Coba kirim lebih sedikit foto sekaligus.")
      .optional(),
    pdf: z
      .object({
        data: z
          .string()
          .min(100)
          .max(PDF_BASE64_MAKS, "PDF terlalu besar (maksimal ±3 MB).")
          .regex(base64)
          // File PDF selalu diawali "%PDF" (base64 "JVBERi").
          .refine((d) => d.startsWith("JVBERi"), "File itu bukan PDF."),
      })
      .strict()
      .optional(),
    /** PDF panjang dibaca per rentang halaman (nomor 1, 2, …) supaya tiap permintaan cepat selesai. */
    halaman: z
      .object({ dari: z.number().int().min(1).max(500), sampai: z.number().int().min(1).max(500) })
      .strict()
      .refine((h) => h.dari <= h.sampai, "Rentang halaman tidak sah.")
      .optional(),
  })
  .strict()
  .refine((b) => Boolean(b.gambar) !== Boolean(b.pdf), "Pilih foto soalnya dulu, ya.");
