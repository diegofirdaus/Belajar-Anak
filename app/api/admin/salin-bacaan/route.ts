import { MAPEL, jenjangOf } from "@/lib/kelas";
import { kotakDariAi, putarDariAi } from "@/lib/gambarSoal";
import { GAMBAR_BACAAN_MAKS, GAMBAR_LABEL_MAKS, TEKS_ADMIN_MAKS, bacaFotoSchema } from "@/lib/soalPilihan";

/** Nomor halaman PDF terbesar yang diterima untuk letak gambar. */
const HALAMAN_PDF_MAKS = 500;
import { requireAdmin } from "@/lib/server/admin";
import { MODEL_BACA_FOTO, aiTersedia, mintaJson } from "@/lib/server/ai/claude";
import { SKEMA_SALIN_BACAAN, promptSalinBacaan } from "@/lib/server/ai/prompt";
import { requireFamily } from "@/lib/server/auth";
import { ApiError, handle, json } from "@/lib/server/http";
import { ambilJatahRapikan, catatAi, kembalikanJatahRapikan } from "@/lib/server/pemakaian";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Langkah 1 "Buat soal dari bacaan": menyalin bacaan/materi dari foto (maks 5) atau satu PDF menjadi teks.
 * Foto/PDF hanya diteruskan ke Claude lalu dibuang: tidak disimpan dan tidak dicatat.
 */
export function POST(req: Request) {
  return handle(async () => {
    const { familyId } = await requireFamily(req);
    await requireAdmin(req, familyId);
    const parsed = bacaFotoSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError("tidak_valid", parsed.error.issues[0]?.message ?? "Foto tidak bisa dibaca.");
    const p = parsed.data;
    if (!MAPEL[jenjangOf(p.kelas)].includes(p.mapel)) throw new ApiError("tidak_valid", "Mata pelajaran tidak tersedia untuk kelas ini.");
    if (!aiTersedia()) throw new ApiError("ai_belum_siap");

    const { tanggal } = await ambilJatahRapikan(familyId);
    try {
      const hasil = await mintaJson({
        model: MODEL_BACA_FOTO(),
        prompt: promptSalinBacaan({ kelas: p.kelas, mapel: p.mapel, jumlah: p.gambar?.length ?? 1, pdf: Boolean(p.pdf) }),
        skema: SKEMA_SALIN_BACAAN,
        gambar: p.gambar,
        pdf: p.pdf?.data,
        effort: "low",
        maksToken: 32_000,
        waktuMaks: 240_000,
      });
      const data = (hasil.data ?? {}) as { teks?: unknown; gambar?: unknown };
      const teks = typeof data.teks === "string" ? data.teks.trim().slice(0, TEKS_ADMIN_MAKS) : "";
      // Gambar materi (letak di foto/halaman PDF) untuk soal bergambar; dipotong di HP, foto tidak disimpan.
      const gambar = (Array.isArray(data.gambar) ? data.gambar : [])
        .flatMap((g) => {
          const label = g && typeof g === "object" && typeof (g as { label?: unknown }).label === "string" ? (g as { label: string }).label.trim().slice(0, GAMBAR_LABEL_MAKS) : "";
          const kotak = kotakDariAi(g, p.pdf ? HALAMAN_PDF_MAKS : (p.gambar?.length ?? 0));
          // Halaman difoto terbalik/miring: AI menyebut putaran supaya potongan gambar tegak.
          const putar = putarDariAi((g as { putar?: unknown }).putar);
          return label && kotak ? [{ label, kotak, ...(putar ? { putar } : {}) }] : [];
        })
        .slice(0, GAMBAR_BACAAN_MAKS);
      await catatAi(familyId, { jenis: "salin_bacaan", model: hasil.model, hasil: teks ? "ok" : "kurang_lengkap", pemakaian: hasil.pemakaian });
      if (!teks) throw new ApiError("kurang_lengkap", `Tidak ada bacaan yang terbaca dari ${p.pdf ? "PDF" : "foto"}.`);
      return json({ teks, gambar });
    } catch (e) {
      await kembalikanJatahRapikan(familyId, tanggal);
      if (e instanceof ApiError && e.ai) {
        await catatAi(familyId, { jenis: "salin_bacaan", model: e.ai.model, hasil: e.code, pemakaian: e.ai.pemakaian });
      }
      throw e;
    }
  });
}
