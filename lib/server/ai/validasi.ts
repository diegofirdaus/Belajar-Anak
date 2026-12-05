import "server-only";

import { randomInt } from "node:crypto";
import { z } from "zod";
import type { Soal } from "@/lib/soal";
import { kotakDariAi, titikDariAi, type Kotak } from "@/lib/gambarSoal";
import { JODOH_MAKS } from "@/lib/jodoh";
import {
  POIN_HURUF_MAKS,
  POIN_PELENGKAP_MAKS,
  POIN_WAJIB_MAKS,
  SOAL_PER_PAKET_MAKS,
  STIMULUS_MAKS,
  soalPilihanSchema,
  type SoalPilihan,
} from "@/lib/soalPilihan";

const teks = z.string().transform((s) => s.trim()).pipe(z.string().min(1));

const soalAi = z
  .object({
    q: teks,
    options: z.array(teks).length(4),
    answer: z.number().int().min(0).max(3),
    explain: z.string().transform((s) => s.trim()),
  })
  .refine((s) => new Set(s.options.map((o) => o.toLowerCase())).size === 4, "pilihan kembar");

/** Acak urutan pilihan supaya posisi kunci benar-benar tersebar (brief 10.4). */
export function acakPilihan(s: Soal): Soal {
  const urut = s.options.map((o, i) => ({ o, benar: i === s.answer }));
  for (let i = urut.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [urut[i], urut[j]] = [urut[j], urut[i]];
  }
  return { ...s, options: urut.map((x) => x.o), answer: urut.findIndex((x) => x.benar) };
}

/**
 * Brief 10.4: harus array; buang item yang tidak valid; ambil maksimal n;
 * kalau soal valid kurang dari min(3, n), anggap gagal (null).
 */
export function saringSoal(mentah: unknown, n: number): Soal[] | null {
  const daftar = Array.isArray(mentah) ? mentah : null;
  if (!daftar) return null;
  const valid: Soal[] = [];
  for (const item of daftar) {
    const h = soalAi.safeParse(item);
    if (h.success) valid.push(acakPilihan(h.data));
    if (valid.length === n) break;
  }
  return valid.length >= Math.min(3, n) ? valid : null;
}

/**
 * Satu soal dari AI (rapikan/baca foto) → bentuk `SoalPilihan`.
 * Soal esai: kunci dikumpulkan di `esai`; poin wajib maks 2, pelengkap maks 3.
 */
function dariAi(item: unknown): unknown {
  if (!item || typeof item !== "object") return item;
  const { jenis, contohJawaban, poinWajib, poinPelengkap, teksBersama, kiri, kanan, kunciJodoh, titik: _t, ...dasar } = item as Record<string, unknown>;
  // Teks bersama dari AI ("" kalau tidak ada) disimpan sebagai `stimulus`.
  const x = typeof teksBersama === "string" && teksBersama.trim() ? { ...dasar, stimulus: teksBersama.trim().slice(0, STIMULUS_MAKS) } : dasar;
  const daftar = (v: unknown, n: number) =>
    (Array.isArray(v) ? v : []).filter((t): t is string => typeof t === "string" && t.trim() !== "").slice(0, n);
  if (jenis === "jodoh") {
    const k = Array.isArray(kunciJodoh) ? kunciJodoh : [];
    return {
      ...x,
      options: [],
      answer: 0,
      optionsAdded: false,
      jenis: "jodoh",
      jodoh: { kiri: daftar(kiri, JODOH_MAKS), kanan: daftar(kanan, JODOH_MAKS + 5), kunci: k },
    };
  }
  if (jenis !== "esai") return x;
  const contoh = typeof contohJawaban === "string" ? contohJawaban.trim() : "";
  let wajib = daftar(poinWajib, POIN_WAJIB_MAKS);
  if (!wajib.length && contoh) wajib = [contoh.slice(0, POIN_HURUF_MAKS)];
  return {
    ...x,
    options: [],
    answer: 0,
    optionsAdded: false,
    jenis: "esai",
    esai: { contoh, wajib, pelengkap: daftar(poinPelengkap, POIN_PELENGKAP_MAKS) },
  };
}

/** Hasil merapikan teks admin: buang item tidak valid, urutan pilihan dipertahankan (tidak diacak). */
export function saringRapikan(mentah: unknown): SoalPilihan[] {
  return saringDenganKotak(mentah, 0).map((x) => x.soal);
}

/** Seperti `saringRapikan`, ditambah indeks item AI asal tiap soal yang lolos (untuk data tambahan per soal). */
export function saringRapikanDenganIndeks(mentah: unknown[]): { soal: SoalPilihan; indeks: number }[] {
  const hasil: { soal: SoalPilihan; indeks: number }[] = [];
  mentah.forEach((item, indeks) => {
    if (indeks >= SOAL_PER_PAKET_MAKS) return;
    const h = soalPilihanSchema.safeParse(dariAi(item));
    if (h.success) hasil.push({ soal: h.data, indeks });
  });
  return hasil;
}

/** Hasil merapikan + daftar soal yang dilewati. */
export function saringRapikanLaporan(mentah: unknown): { soal: SoalPilihan[]; dilewati: string[] } {
  const r = saringDenganLaporan(mentah, 0);
  return { soal: r.hasil.map((x) => x.soal), dilewati: r.dilewati };
}

/**
 * Seperti `saringRapikan`, ditambah usulan kotak gambar per soal dari baca foto
 * (hanya untuk soal `perluGambar`; tidak ikut disimpan di paket).
 */
export function saringDenganKotak(
  mentah: unknown,
  jumlahFoto: number,
): { soal: SoalPilihan; kotak: Kotak | null; tanda: number | null }[] {
  return saringDenganLaporan(mentah, jumlahFoto).hasil;
}

/**
 * Seperti `saringDenganKotak`, ditambah daftar soal yang dilewati (tidak lolos pemeriksaan atau melebihi
 * batas paket), supaya orang tua diberi tahu, bukan dibuang diam-diam.
 */
export function saringDenganLaporan(
  mentah: unknown,
  jumlahFoto: number,
): { hasil: { soal: SoalPilihan; kotak: Kotak | null; tanda: number | null }[]; dilewati: string[] } {
  if (!Array.isArray(mentah)) return { hasil: [], dilewati: [] };
  const hasil: { soal: SoalPilihan; kotak: Kotak | null; tanda: number | null }[] = [];
  const dilewati: string[] = [];
  const cuplik = (item: unknown) => {
    const q = item && typeof item === "object" ? (item as { q?: unknown }).q : null;
    const t = typeof q === "string" ? q.replace(/\s+/g, " ").trim() : "";
    return t ? (t.length > 60 ? `${t.slice(0, 60)}…` : t) : "(soal tanpa teks)";
  };
  mentah.forEach((item, i) => {
    if (i >= SOAL_PER_PAKET_MAKS) return dilewati.push(`${cuplik(item)} (lebih dari ${SOAL_PER_PAKET_MAKS} soal)`);
    const h = soalPilihanSchema.safeParse(dariAi(item));
    if (!h.success) return dilewati.push(cuplik(item));
    let kotak = h.data.perluGambar ? kotakDariAi((item as { gambar?: unknown }).gambar, jumlahFoto) : null;
    // Soal isi gambar: letak kotak kosong bernomor (untuk digambar di potongan).
    if (kotak && h.data.jodoh) {
      const titik = titikDariAi((item as { titik?: unknown }).titik, h.data.jodoh.kiri.length);
      if (titik.length) kotak = { ...kotak, titik };
    }
    const t = (item as { tandaFoto?: unknown }).tandaFoto;
    const tanda = h.data.jenis !== "esai" && Number.isInteger(t) && (t as number) >= 0 && (t as number) < h.data.options.length ? (t as number) : null;
    hasil.push({ soal: h.data, kotak, tanda });
  });
  return { hasil, dilewati };
}
