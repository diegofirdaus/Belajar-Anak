// Uji pengurai tabel "| sel | sel |" di teks soal/bacaan. Jalankan: npx tsx scripts/uji/tabel-test.ts
import { adaTabel, pecahTabel } from "../../lib/tabel";

let gagal = 0;
const ok = (c: boolean, n: string, x: unknown = "") => { console.log(`${c ? "LULUS" : "GAGAL"}  ${n}${x !== "" ? "  " + JSON.stringify(x) : ""}`); if (!c) gagal++; };

const soal = `Perhatikan tabel berikut :
| No | Besaran | Satuan | Alat Ukur |
|---|---|---|---|
| 1 | Panjang | Centimeter | Mistar |
| 2 | Suhu | Kelvin | Thermometer |
Besaran pokok yang benar ditunjukkan nomor ....`;
let b = pecahTabel(soal);
ok(b.length === 3 && b[0].jenis === "teks" && b[1].jenis === "tabel" && b[2].jenis === "teks", "teks – tabel – teks", b.map((x) => x.jenis));
const t = b[1].jenis === "tabel" ? b[1] : null;
ok(t?.kepala === true && t.baris.length === 3 && t.baris[0].join() === "No,Besaran,Satuan,Alat Ukur" && t.baris[2][3] === "Thermometer", "judul kolom + baris pemisah markdown dilewati", t?.baris);

b = pecahTabel("Asam | Basa\nlakmus merah | lakmus biru");
ok(b.length === 1 && b[0].jenis === "tabel" && b[0].kepala === false && b[0].baris[1].join() === "lakmus merah,lakmus biru", "tanpa pipa di tepi: 2 baris = tabel tanpa judul", b);
ok(!adaTabel("Hasil dari 3 | 4 adalah ...") && !adaTabel("Biasa saja tanpa tabel."), "satu baris berpipa / teks biasa: bukan tabel");
b = pecahTabel("| a | b | c |\n| 1 | 2 |\n| x | y | z |");
ok(b[0].jenis === "tabel" && b[0].baris.every((r) => r.length === 3) && b[0].baris[1][2] === "", "baris pendek dilengkapi sel kosong");
ok(pecahTabel("baris satu\nbaris dua").length === 1, "teks multi-baris tetap satu blok teks");

console.log(gagal ? `\n${gagal} GAGAL` : "\nSemua lulus");
process.exit(gagal ? 1 : 0);
