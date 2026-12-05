import { MAPEL, jenjangOf } from "@/lib/kelas";
import { soalBacaanSchema } from "@/lib/soalPilihan";
import { requireAdmin } from "@/lib/server/admin";
import { EFFORT_SULIT, MODEL_SOAL, aiTersedia, mintaJson } from "@/lib/server/ai/claude";
import { SKEMA_SOAL_BACAAN, promptSoalBacaan } from "@/lib/server/ai/prompt";
import { saringRapikanDenganIndeks } from "@/lib/server/ai/validasi";
import { requireFamily } from "@/lib/server/auth";
import { ApiError, handle, json } from "@/lib/server/http";
import { ambilJatahRapikan, catatAi, kembalikanJatahRapikan } from "@/lib/server/pemakaian";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Langkah 2 "Buat soal dari bacaan": AI membuat soal (pilihan ganda + esai opsional) yang jawabannya
 * didukung isi bacaan. Hasilnya masuk kartu "Cek dulu" di editor, belum disimpan.
 */
export function POST(req: Request) {
  return handle(async () => {
    const { familyId } = await requireFamily(req);
    await requireAdmin(req, familyId);
    const parsed = soalBacaanSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError("tidak_valid", parsed.error.issues[0]?.message);
    const p = parsed.data;
    if (!MAPEL[jenjangOf(p.kelas)].includes(p.mapel)) throw new ApiError("tidak_valid", "Mata pelajaran tidak tersedia untuk kelas ini.");
    if (!aiTersedia()) throw new ApiError("ai_belum_siap");

    const { tanggal } = await ambilJatahRapikan(familyId);
    try {
      const hasil = await mintaJson({
        model: MODEL_SOAL(),
        effort: p.level === "sulit" || p.level === "campuran" ? EFFORT_SULIT() : undefined,
        prompt: promptSoalBacaan({ ...p, untuk: "orang tua" }),
        skema: SKEMA_SOAL_BACAAN,
        waktuMaks: 110_000,
      });
      // Semua soal dibuat AI: editor sudah memberi catatan umum, jadi tanda per soal dimatikan.
      // Soal bergambar: "gambarRef" (1..) menunjuk gambar materi; dicocokkan lewat urutan item AI yang lolos saringan.
      const mentah = (hasil.data as { soal?: unknown } | null)?.soal;
      const daftar = Array.isArray(mentah) ? mentah : [];
      const lolos = saringRapikanDenganIndeks(daftar);
      const jumlahGambar = p.gambar?.length ?? 0;
      const hasilSoal = lolos.slice(0, p.n).map(({ soal: q, indeks }) => {
        const ref = (daftar[indeks] as { gambarRef?: unknown })?.gambarRef;
        const gambarRef = Number.isInteger(ref) && (ref as number) >= 1 && (ref as number) <= jumlahGambar ? (ref as number) : 0;
        // Soal untuk hal wajib dari orang tua: "wajibRef" (1..) menunjuk daftar `wajib` bagian ini.
        const wr = (daftar[indeks] as { wajibRef?: unknown })?.wajibRef;
        const wajibRef = Number.isInteger(wr) && (wr as number) >= 1 && (wr as number) <= (p.wajib?.length ?? 0) ? (wr as number) : 0;
        return { q: { ...q, keyGuessed: false, optionsAdded: false, perluGambar: gambarRef ? true : undefined }, gambarRef, wajibRef };
      });
      const soal = hasilSoal.map((x) => x.q);
      const gambarRef = hasilSoal.map((x) => x.gambarRef);
      const wajibRef = hasilSoal.map((x) => x.wajibRef);
      await catatAi(familyId, { jenis: "soal_bacaan", model: hasil.model, hasil: soal.length ? "ok" : "kurang_lengkap", pemakaian: hasil.pemakaian });
      if (soal.length < Math.min(3, p.n)) throw new ApiError("kurang_lengkap");
      return json({ soal, gambarRef, wajibRef });
    } catch (e) {
      await kembalikanJatahRapikan(familyId, tanggal);
      if (e instanceof ApiError && e.ai) {
        await catatAi(familyId, { jenis: "soal_bacaan", model: e.ai.model, hasil: e.code, pemakaian: e.ai.pemakaian });
      }
      throw e;
    }
  });
}
