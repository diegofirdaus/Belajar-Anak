// Soal menjodohkan (kiri–kanan) dan soal isi gambar (kotak bernomor → nama). Logika murni, dipakai server dan browser.
// Anak memilih pasangan dari daftar; penilaian dihitung kode (tanpa AI).

/** Kunci soal jodoh: item kiri, pilihan kanan (boleh lebih banyak dari kiri), indeks kanan yang tepat per item kiri. */
export type KunciJodoh = { kiri: string[]; kanan: string[]; kunci: number[] };
/** Hasil satu soal jodoh: pilihan anak per item kiri (-1 = kosong), kunci, benar per item. */
export type HasilJodoh = { pilihan: number[]; kunci: number[]; benarPer: boolean[]; catatan?: boolean };

export const JODOH_MAKS = 15;

/**
 * Semua pasangan tepat → benar; sebagian → benar dengan catatan (dihitung benar, sama seperti esai);
 * tidak ada → belum tepat.
 */
export function nilaiJodoh(k: KunciJodoh, pilihan: number[]): { benar: boolean; hasil: HasilJodoh } {
  const benarPer = k.kunci.map((kunci, i) => pilihan[i] === kunci);
  const jumlah = benarPer.filter(Boolean).length;
  const semua = jumlah === k.kunci.length;
  const benar = jumlah > 0;
  return { benar, hasil: { pilihan: k.kunci.map((_, i) => pilihan[i] ?? -1), kunci: k.kunci, benarPer, ...(benar && !semua ? { catatan: true } : {}) } };
}

/** Acak urutan pilihan kanan (soal pilihan orang tua dengan "Acak urutan pilihan"), kunci ikut disesuaikan. */
export function acakJodoh(k: KunciJodoh, acak: (n: number) => number): KunciJodoh {
  const urut = k.kanan.map((teks, i) => ({ teks, i }));
  for (let i = urut.length - 1; i > 0; i--) {
    const j = acak(i + 1);
    [urut[i], urut[j]] = [urut[j], urut[i]];
  }
  const baru = new Map(urut.map((x, posisi) => [x.i, posisi]));
  return { kiri: k.kiri, kanan: urut.map((x) => x.teks), kunci: k.kunci.map((x) => baru.get(x)!) };
}

/** Huruf untuk item kiri (a, b, c, …). */
export const hurufKiri = (i: number) => String.fromCharCode(97 + i);
