// Tabel di teks soal/bacaan: baris berformat "| sel | sel |" (dari AI atau diketik orang tua) ditampilkan
// sebagai tabel sungguhan. Logika murni, dipakai server dan browser.

export type BlokTeks = { jenis: "teks"; teks: string } | { jenis: "tabel"; baris: string[][]; kepala: boolean };

/** Calon baris tabel: diawali "|", memuat ≥ 2 tanda "|", atau memuat " | " (kolom dipisah spasi-pipa-spasi). */
const barisTabel = (s: string) => {
  const t = s.trim();
  return t.startsWith("|") || (t.match(/\|/g)?.length ?? 0) >= 2 || t.includes(" | ");
};
/** Baris pemisah gaya markdown: |---|:---:| */
const pemisah = (s: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(s.trim());

const sel = (s: string) => {
  let t = s.trim();
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|")) t = t.slice(0, -1);
  return t.split("|").map((x) => x.trim());
};

/**
 * Pecah teks menjadi blok teks dan tabel. Minimal 2 baris tabel berurutan baru dianggap tabel.
 * Baris pertama dianggap judul kolom kalau diikuti baris pemisah, atau kalau tabel punya ≥ 3 baris.
 */
export function pecahTabel(teks: string): BlokTeks[] {
  const baris = teks.split(/\r?\n/);
  const hasil: BlokTeks[] = [];
  let teksKini: string[] = [];
  const tutupTeks = () => {
    if (teksKini.length) hasil.push({ jenis: "teks", teks: teksKini.join("\n") });
    teksKini = [];
  };
  for (let i = 0; i < baris.length; ) {
    if (barisTabel(baris[i])) {
      let j = i;
      while (j < baris.length && barisTabel(baris[j])) j++;
      const kelompok = baris.slice(i, j);
      const isi = kelompok.filter((b) => !pemisah(b));
      // Tanpa pipa di tepi, semua baris harus berjumlah kolom sama (menghindari salah tangkap "3 | 4").
      const bertepi = isi.some((b) => b.trim().startsWith("|"));
      const kolomSama = new Set(isi.map((b) => sel(b).length)).size === 1;
      if (isi.length >= 2 && (bertepi || kolomSama)) {
        tutupTeks();
        const adaPemisah = kelompok.length > 1 && pemisah(kelompok[1]);
        const sel2 = isi.map(sel);
        const lebar = Math.max(...sel2.map((r) => r.length));
        hasil.push({ jenis: "tabel", baris: sel2.map((r) => [...r, ...Array(lebar - r.length).fill("")]), kepala: adaPemisah || isi.length >= 3 });
        i = j;
        continue;
      }
    }
    teksKini.push(baris[i]);
    i++;
  }
  tutupTeks();
  return hasil;
}

export const adaTabel = (teks: string) => pecahTabel(teks).some((b) => b.jenis === "tabel");
