// Uji murni: daftar "yang wajib ditanyakan" dibaca dari teks dan dibagi ke bagian-bagian soal dari bacaan.
import { bacaWajib, bagiSoalBacaan, bagiWajib } from "../../lib/soalPilihan";

let fail = 0;
const ok = (c: boolean, n: string, x: unknown = "") => {
  console.log(`${c ? "LULUS" : "GAGAL"}  ${n}${x !== "" ? "  " + JSON.stringify(x) : ""}`);
  if (!c) fail++;
};

ok(JSON.stringify(bacaWajib("1. Kegunaan simpul\n\n- Apa itu ikatan?\n• Simpul mati\n  3) Tali  \n")) === JSON.stringify(["Kegunaan simpul", "Apa itu ikatan?", "Simpul mati", "Tali"]), "nomor/tanda baris dibuang, baris kosong dilewati");
ok(bacaWajib("   \n\n").length === 0, "teks kosong → tidak ada hal wajib");
ok(bacaWajib("2024 adalah tahun apa?")[0] === "2024 adalah tahun apa?", "angka tanpa titik/kurung tidak dibuang");

const bagian = bagiSoalBacaan(25, 10); // 4 bagian
const w = Array.from({ length: 12 }, (_, i) => `hal ${i + 1}`);
const hasil = bagiWajib(w, bagian);
ok(hasil.flat().length === 12 && new Set(hasil.flat()).size === 12, "tiap hal wajib masuk tepat sekali");
ok(hasil.every((h, k) => h.length <= bagian[k].pg + bagian[k].esai), "tidak ada bagian kelebihan");
const sisa = hasil.map((h, k) => bagian[k].pg + bagian[k].esai - h.length);
ok(Math.max(...sisa) - Math.min(...sisa) <= 1, "tersebar: sisa soal bebas tiap bagian hampir sama", sisa);
const penuh = bagiWajib(Array.from({ length: 35 }, (_, i) => `h${i}`), bagian);
ok(penuh.every((h, k) => h.length === bagian[k].pg + bagian[k].esai), "hal wajib = jumlah soal → semua soal untuk hal wajib");
ok(bagiWajib(["a", "b", "c"], [{ pg: 1, esai: 0 }]).flat().length === 1, "lebih dari tempat → sisanya tidak dipaksakan");
ok(bagiWajib([], bagian).every((h) => h.length === 0), "tanpa hal wajib");

console.log(fail ? `\n${fail} GAGAL` : "\nSemua lulus");
process.exit(fail ? 1 : 0);
