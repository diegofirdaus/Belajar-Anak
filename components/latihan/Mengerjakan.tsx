"use client";

import { TeksKaya } from "@/components/TeksKaya";
import { TeksCampur } from "@/components/TeksCampur";
import { useEffect, useId, useRef, useState } from "react";
import { GambarSoal } from "@/components/GambarSoal";
import { Pipo } from "@/components/Pipo";
import { ApiFailure, api, apiMessage } from "@/lib/api";
import { bisaDitambah, rekapHasil } from "@/lib/esai";
import { hurufKiri } from "@/lib/jodoh";
import { KALIMAT_BENAR, labelLevel, teksHadiahSatu } from "@/lib/latihan";
import type { Rewards } from "@/lib/rewards";
import type { HasilJawab, PaketSesi } from "@/lib/soal";
import { ESAI_JAWABAN_MAKS } from "@/lib/soalPilihan";
import type { WorldId } from "@/lib/worlds";
import { HudDunia } from "./HudDunia";

const HURUF = "ABCDE";
const kurangiGerak = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const acak = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Akhir sesi dari server + jumlah "benar dengan catatan" (soal esai) yang dihitung di HP. */
export type AkhirSesi = NonNullable<HasilJawab["akhir"]> & { catatan?: number };

/**
 * Mengerjakan soal (brief 7.6). Kunci dan penjelasan baru diterima dari server setelah anak menjawab.
 * Hadiah sudah tersimpan di server setiap jawaban benar; `onRewards` menyalin hadiah terbaru ke markas.
 */
export function Mengerjakan({
  pemainId,
  nama,
  dunia,
  paket,
  awal,
  kini,
  onRewards,
  onSelesai,
  onKeluar,
}: {
  pemainId: string;
  nama: string;
  dunia: WorldId;
  paket: PaketSesi;
  awal: Rewards;
  kini: Rewards;
  onRewards: (r: Rewards) => void;
  onSelesai: (a: AkhirSesi) => void;
  onKeluar: () => void;
}) {
  const n = paket.soal.length;
  const [i, setI] = useState(0);
  /** Kartu bacaan (paket dari bacaan) terbuka di awal; pilihan anak bertahan antarsoal. */
  const [bacaanTerbuka, setBacaanTerbuka] = useState(true);
  const [stimulusLalu, setStimulusLalu] = useState<string | undefined>(paket.soal[0]?.stimulus);
  // Masuk ke kelompok teks bersama yang baru: kartu bacaan dibuka lagi (pola "simpan nilai sebelumnya" React).
  if (!paket.bacaan && paket.soal[i]?.stimulus !== stimulusLalu) {
    setStimulusLalu(paket.soal[i]?.stimulus);
    if (paket.soal[i]?.stimulus) setBacaanTerbuka(true);
  }
  const [hasil, setHasil] = useState<(HasilJawab | null)[]>(() => Array(n).fill(null));
  const [judul, setJudul] = useState("");
  const [memeriksa, setMemeriksa] = useState<number | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [kena, setKena] = useState(0);
  const [teks, setTeks] = useState("");
  const [pasangan, setPasangan] = useState<number[]>([]);
  const idEsai = useId();
  const fb = useRef<HTMLDivElement>(null);
  const teksSoal = useRef<HTMLDivElement>(null);

  const soal = paket.soal[i];
  const h = hasil[i];
  const benar = hasil.filter((x) => x?.benar).length;
  const salah = hasil.filter((x) => x && !x.benar).length;
  const terakhir = i === n - 1;

  useEffect(() => {
    if (!h) return;
    const t = setTimeout(() => {
      fb.current?.scrollIntoView({ behavior: kurangiGerak() ? "auto" : "smooth", block: "nearest" });
      fb.current?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [h]);

  async function jawab(k: number) {
    if (h || memeriksa !== null) return;
    const esai = soal.jenis === "esai";
    const jodoh = soal.jenis === "jodoh" && soal.jodoh;
    if (esai && !teks.trim()) return setGalat("Tulis dulu jawabanmu, ya.");
    const pilihanJodoh = jodoh ? jodoh.kiri.map((_, j) => pasangan[j] ?? -1) : [];
    if (jodoh && pilihanJodoh.some((x) => x < 0)) return setGalat("Pilih pasangan untuk semua item dulu, ya.");
    setMemeriksa(k);
    setGalat(null);
    try {
      const r = await api.jawab(
        paket.sesiId,
        esai ? { pemainId, nomor: i, teks } : jodoh ? { pemainId, nomor: i, pasangan: pilihanJodoh } : { pemainId, nomor: i, pilihan: k },
      );
      const tepat = r.jodoh?.benarPer.filter(Boolean).length ?? 0;
      setJudul(
        r.benar
          ? r.jodoh?.catatan
            ? `Bagus, ${nama}! ${tepat} dari ${r.jodoh.benarPer.length} pasangan sudah tepat.`
            : r.esai?.catatan
            ? `Benar, ${nama}! Masih bisa dilengkapi sedikit.`
            : acak(KALIMAT_BENAR[dunia])
          : `Belum tepat, ${nama}. Tidak apa-apa!`,
      );
      setHasil((lama) => lama.map((x, j) => (j === i ? r : x)));
      onRewards(r.rewards);
      if (r.benar && dunia === "pahlawan") setKena((x) => x + 1);
    } catch (e) {
      const code = e instanceof ApiFailure ? e.code : "";
      if (esai && code === "ai_belum_siap") setGalat("Pipo belum bisa memeriksa jawaban esai sekarang. Coba lagi nanti, atau minta orang tua mengecek.");
      else if (esai && (code === "json_rusak" || code === "gangguan" || code === "jaringan"))
        setGalat("Pipo belum selesai memeriksa. Tekan Periksa sekali lagi.");
      else setGalat(apiMessage(e));
    } finally {
      setMemeriksa(null);
    }
  }

  function lanjut() {
    if (!terakhir) {
      setI(i + 1);
      setGalat(null);
      setTeks("");
      setPasangan([]);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => teksSoal.current?.focus({ preventScroll: true }));
      return;
    }
    const akhir = h?.akhir ?? { benar, n, bossKalah: false };
    onSelesai({ ...akhir, catatan: rekapHasil(hasil).catatan });
  }

  // Bacaan: bacaan paket (soal dari bacaan) atau teks bersama soal ini (kutipan/cerita/tabel untuk beberapa soal).
  const teksBacaan = paket.bacaan ?? soal.stimulus;
  let awalKelompok = i;
  while (!paket.bacaan && awalKelompok > 0 && paket.soal[awalKelompok - 1].stimulus === soal.stimulus) awalKelompok--;

  const tag = paket.level === "pilihan" ? `soal pilihan · ${paket.topik}` : `${labelLevel(paket.level, paket.mapel)} · ${paket.topik}`;

  return (
    <main className="wrap">
      <div className="qtop">
        <span className="tag">{tag}</span>
        <span className="muted num qcount">
          Soal {i + 1} dari {n}
        </span>
      </div>
      <div className="dots" aria-hidden="true">
        {paket.soal.map((_, k) => (
          <i key={k} className={hasil[k] ? (hasil[k]!.benar ? (hasil[k]!.esai?.catatan || hasil[k]!.jodoh?.catatan ? "catatan" : "ok") : "no") : k === i ? "now" : ""} />
        ))}
      </div>

      <HudDunia dunia={dunia} awal={awal} kini={kini} benar={benar} salah={salah} n={n} kena={kena} />

      {teksBacaan && (
        <details
          key={paket.bacaan ? "paket" : `stimulus-${awalKelompok}`}
          className="card bacaan"
          open={bacaanTerbuka}
          onToggle={(e) => setBacaanTerbuka(e.currentTarget.open)}
        >
          <summary>{bacaanTerbuka ? "Bacaan (ketuk untuk menutup)" : "Buka bacaan"}</summary>
          <div className="bacaan-teks" dir="auto" tabIndex={0} aria-label="Isi bacaan">
            <TeksKaya teks={teksBacaan} paragraf />
          </div>
        </details>
      )}

      <section className="card" aria-label={`Soal ${i + 1}`}>
        {soal.gambarId && <GambarSoal key={soal.gambarId} id={soal.gambarId} alt={`Gambar untuk soal ${i + 1}`} />}
        <div className="qtext" ref={teksSoal} tabIndex={-1} dir="auto">
          <TeksKaya teks={soal.q} />
        </div>
        {soal.jenis === "esai" ? (
          <div className="esai-jawab">
            <label htmlFor={`${idEsai}-jawab`}>Jawabanmu</label>
            <textarea
              id={`${idEsai}-jawab`}
              maxLength={ESAI_JAWABAN_MAKS}
              value={h?.esai?.teks ?? teks}
              disabled={Boolean(h) || memeriksa !== null}
              placeholder="Tulis jawabanmu dengan kalimatmu sendiri."
              aria-describedby={`${idEsai}-sisa`}
              onChange={(e) => setTeks(e.target.value)}
            />
            <span id={`${idEsai}-sisa`} className="muted small num">
              {(h?.esai?.teks ?? teks).length}/{ESAI_JAWABAN_MAKS} huruf
            </span>
            {!h && (
              <button type="button" className="btn" disabled={memeriksa !== null} onClick={() => jawab(0)}>
                {memeriksa !== null ? "Memeriksa…" : "Periksa"}
              </button>
            )}
          </div>
        ) : soal.jenis === "jodoh" && soal.jodoh ? (
          <div className="jodoh-jawab">
            {soal.jodoh.kiri.map((x, k) => {
              const dipilih = h?.jodoh ? h.jodoh.pilihan[k] : (pasangan[k] ?? -1);
              const tepat = h?.jodoh?.benarPer[k];
              return (
                <div key={`${i}-${k}`} className={h?.jodoh ? (tepat ? "jodoh-baris ok" : "jodoh-baris no") : "jodoh-baris"}>
                  <label htmlFor={`${idEsai}-jodoh-${k}`} dir="auto">
                    <span className="k">{hurufKiri(k)}</span> <TeksCampur teks={x} />
                  </label>
                  <select
                    id={`${idEsai}-jodoh-${k}`}
                    dir="auto"
                    value={dipilih}
                    disabled={Boolean(h) || memeriksa !== null}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setPasangan((lama) => soal.jodoh!.kiri.map((_, j) => (j === k ? v : (lama[j] ?? -1))));
                    }}
                  >
                    <option value={-1}>Pilih pasangannya…</option>
                    {soal.jodoh!.kanan.map((y, j) => (
                      <option key={j} value={j}>
                        {y}
                      </option>
                    ))}
                  </select>
                  {h?.jodoh && (
                    <span className="jodoh-tanda" aria-label={tepat ? "tepat" : "belum tepat"}>
                      {tepat ? "✓" : "✗"}
                    </span>
                  )}
                </div>
              );
            })}
            {!h && (
              <button type="button" className="btn" disabled={memeriksa !== null} onClick={() => jawab(0)}>
                {memeriksa !== null ? "Memeriksa…" : "Periksa"}
              </button>
            )}
          </div>
        ) : (
          <div className="opts">
            {soal.options.map((o, k) => {
              const kelas = h ? (k === h.answer ? "opt right" : k === h.pilihan ? "opt wrong" : "opt") : "opt";
              return (
                <button
                  key={`${i}-${k}`}
                  type="button"
                  className={kelas}
                  disabled={Boolean(h) || memeriksa !== null}
                  aria-busy={memeriksa === k || undefined}
                  onClick={() => jawab(k)}
                >
                  <span className="k">{HURUF[k]}</span>
                  <span dir="auto">
                    <TeksCampur teks={o} />
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {memeriksa !== null &&
          (soal.jenis === "esai" ? (
            <p className="pipo-periksa" role="status">
              <Pipo size="sm" /> Pipo sedang memeriksa jawabanmu…
            </p>
          ) : (
            <p className="muted small">Memeriksa jawaban…</p>
          ))}
        {galat && (
          <p className="form-msg" role="alert">
            {galat}
          </p>
        )}
      </section>

      {h && (
        <div ref={fb} className={h.benar ? (h.esai?.catatan || h.jodoh?.catatan ? "card fb catatan" : "card fb") : "card fb bad"} tabIndex={-1} aria-live="polite">
          <h3>{judul}</h3>
          {h.hadiah && (
            <p className="reward-pop" key={i}>
              {teksHadiahSatu(h.hadiah)}
            </p>
          )}
          {h.jodoh && soal.jodoh ? (
            h.jodoh.benarPer.every(Boolean) ? (
              <p className="key">Semua pasangan tepat.</p>
            ) : (
              <ul className="esai-hasil">
                {soal.jodoh.kiri.map((x, k) => (
                  <li key={k} className={h.jodoh!.benarPer[k] ? "ada" : "belum"}>
                    <span aria-hidden="true">{h.jodoh!.benarPer[k] ? "✓" : "✗"}</span> <TeksCampur teks={x} />
                    {h.jodoh!.benarPer[k] ? " → " : ": yang benar "}
                    <TeksCampur teks={soal.jodoh!.kanan[h.jodoh!.kunci[k]] ?? ""} />
                  </li>
                ))}
              </ul>
            )
          ) : h.esai ? (
            <>
              <ul className="esai-hasil">
                {h.esai.poin
                  .filter((p) => p.wajib)
                  .map((p, k) => (
                    <li key={k} className={p.ada ? "ada" : h.esai?.catatan ? "lengkapi" : "belum"}>
                      <span aria-hidden="true">{p.ada ? "✓" : h.esai?.catatan ? "+" : "✗"}</span>{" "}
                      {p.ada ? p.poin : h.esai?.catatan ? `Bisa dilengkapi: ${p.poin}` : `Belum ada: ${p.poin}`}
                    </li>
                  ))}
              </ul>
              {h.esai.keliru && <p>Ada yang keliru: {h.esai.keliru}</p>}
              {bisaDitambah(h.esai).length > 0 && <p className="muted">Bisa ditambah: {bisaDitambah(h.esai).join("; ")}.</p>}
              {h.esai.contoh && (
                <p className="key">
                  Contoh jawaban: <span className="esai-contoh-teks">
                    <TeksCampur teks={h.esai.contoh} />
                  </span>
                </p>
              )}
            </>
          ) : (
            <p className="key">
              Jawaban yang benar: {HURUF[h.answer]}. <TeksCampur teks={soal.options[h.answer]} />
            </p>
          )}
          {h.explain && (
            <p>
              <TeksCampur teks={h.explain} />
            </p>
          )}
          <button type="button" className="btn" onClick={lanjut}>
            {terakhir ? "Lihat hasil" : "Soal berikutnya"}
          </button>
        </div>
      )}

      <button type="button" className="linkbtn" onClick={onKeluar}>
        Berhenti dan kembali ke markas
      </button>
    </main>
  );
}
