// Uji soal menjodohkan / isi gambar bernomor: penilaian tiga tingkat, acak pilihan kanan, skema, titik AI.
// Jalankan: npx tsx scripts/uji/jodoh-test.ts
import { rekapHasil } from "../../lib/esai";
import { titikDariAi } from "../../lib/gambarSoal";
import { acakJodoh, nilaiJodoh } from "../../lib/jodoh";
import { jawabSchema } from "../../lib/soal";
import { soalPilihanSchema, tulisTeksSoal } from "../../lib/soalPilihan";

let gagal = 0;
const ok = (c: boolean, n: string, x: unknown = "") => { console.log(`${c ? "LULUS" : "GAGAL"}  ${n}${x !== "" ? "  " + JSON.stringify(x) : ""}`); if (!c) gagal++; };

const k = { kiri: ["Sapi", "Kucing", "Kelinci"], kanan: ["Ikan", "Rumput", "Wortel", "Batu"], kunci: [1, 0, 2] };

/* ---------- Penilaian ---------- */
let r = nilaiJodoh(k, [1, 0, 2]);
ok(r.benar && !r.hasil.catatan && r.hasil.benarPer.every(Boolean), "semua tepat → benar tanpa catatan", r);
r = nilaiJodoh(k, [1, 3, 0]);
ok(r.benar && r.hasil.catatan === true && r.hasil.benarPer.join() === "true,false,false", "sebagian → benar dengan catatan", r);
r = nilaiJodoh(k, [0, 1, 3]);
ok(!r.benar && !r.hasil.catatan, "tidak ada yang tepat → salah", r);
r = nilaiJodoh(k, []);
ok(!r.benar && r.hasil.pilihan.join() === "-1,-1,-1", "kosong → salah, pilihan -1");
ok(rekapHasil([{ benar: true, jodoh: nilaiJodoh(k, [1, 3, 0]).hasil }, { benar: true }, { benar: false }]).catatan === 1, "rekap menghitung catatan jodoh");

/* ---------- Acak pilihan kanan ---------- */
let seed = 7;
const acak = (n: number) => (seed = (seed * 31 + 11) % 997) % n;
for (let t = 0; t < 20; t++) {
  const a = acakJodoh(k, acak);
  const sama = a.kiri.every((x, i) => a.kanan[a.kunci[i]] === k.kanan[k.kunci[i]]);
  if (!sama || a.kanan.slice().sort().join() !== k.kanan.slice().sort().join()) { ok(false, "acak menjaga pasangan", a); break; }
  if (t === 19) ok(true, "acak menjaga pasangan yang benar (20×)");
}

/* ---------- Skema soal pilihan ---------- */
const dasar = { q: "Jodohkan hewan dengan makanannya!", options: [], answer: 0, explain: "", keyGuessed: false, optionsAdded: false, jenis: "jodoh" as const };
ok(soalPilihanSchema.safeParse({ ...dasar, jodoh: k }).success, "soal jodoh valid");
ok(!soalPilihanSchema.safeParse({ ...dasar, jodoh: { ...k, kunci: [1, 0] } }).success, "kunci kurang → ditolak");
ok(!soalPilihanSchema.safeParse({ ...dasar, jodoh: { ...k, kunci: [1, 0, 9] } }).success, "kunci di luar daftar kanan → ditolak");
ok(!soalPilihanSchema.safeParse({ ...dasar, jodoh: { kiri: ["A"], kanan: ["x", "y"], kunci: [0] } }).success, "kiri < 2 → ditolak");
ok(!soalPilihanSchema.safeParse({ ...dasar }).success, "jodoh tanpa daftar → ditolak");
ok(!soalPilihanSchema.safeParse({ ...dasar, options: ["a", "b"] }).success, "jodoh dengan pilihan A–E → ditolak");
ok(!soalPilihanSchema.safeParse({ ...dasar, jenis: undefined, options: ["a", "b", "c", "d"], jodoh: k }).success, "daftar jodoh di soal pilihan ganda → ditolak");

/* ---------- Teks soal untuk orang tua ---------- */
const t = tulisTeksSoal([{ ...dasar, jodoh: k }]);
ok(t.includes("a. Sapi") && t.includes("2) Rumput") && t.includes("Kunci: a-2, b-1, c-3"), "teks menulis kiri, kanan, kunci", t);
ok(!tulisTeksSoal([{ ...dasar, jodoh: k, keyGuessed: true }]).includes("Kunci:"), "kunci tebakan AI tidak ditulis");

/* ---------- Jawaban dari anak ---------- */
ok(jawabSchema.safeParse({ pemainId: "p1", nomor: 0, pasangan: [1, 0, 2] }).success, "jawaban pasangan valid");
ok(!jawabSchema.safeParse({ pemainId: "p1", nomor: 0, pasangan: [1], pilihan: 0 }).success, "pasangan + pilihan sekaligus → ditolak");

/* ---------- Titik nomor dari AI ---------- */
const ti = titikDariAi([{ x: 500, y: 250 }, { x: 1200, y: 10 }, { x: 100, y: 900 }, "x"], 5);
ok(ti.length === 2 && ti[0].x === 0.5 && ti[0].y === 0.25 && ti[1].y === 0.9, "titik AI → pecahan, yang tidak valid dibuang", ti);
ok(titikDariAi([{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }], 2).length === 2, "titik dibatasi jumlah item kiri");
ok(titikDariAi(null, 3).length === 0, "bukan array → kosong");

console.log(gagal ? `\n${gagal} GAGAL` : "\nSemua lulus");
process.exit(gagal ? 1 : 0);
