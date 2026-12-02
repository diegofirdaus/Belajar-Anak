import { pecahTabel } from "@/lib/tabel";
import { TeksCampur } from "./TeksCampur";

/**
 * Teks soal/bacaan yang mungkin berisi tabel ("| sel | sel |") dan huruf Arab.
 * Tabel tampil sebagai tabel bergaris (bisa digeser ke samping di layar sempit); teks lain apa adanya.
 * `paragraf`: teks dipecah per baris kosong menjadi <p> (untuk bacaan panjang).
 */
export function TeksKaya({ teks, paragraf = false }: { teks: string; paragraf?: boolean }) {
  const blok = pecahTabel(teks);
  return (
    <>
      {blok.map((b, k) =>
        b.jenis === "tabel" ? (
          <div key={k} className="tabel-soal" tabIndex={0} role="region" aria-label="Tabel">
            <table>
              {b.kepala && (
                <thead>
                  <tr>
                    {b.baris[0].map((c, n) => (
                      <th key={n} scope="col" dir="auto">
                        <TeksCampur teks={c} />
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {(b.kepala ? b.baris.slice(1) : b.baris).map((r, m) => (
                  <tr key={m}>
                    {r.map((c, n) => (
                      <td key={n} dir="auto">
                        <TeksCampur teks={c} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : paragraf ? (
          b.teks
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p, n) => (
              <p key={`${k}-${n}`} dir="auto">
                <TeksCampur teks={p} />
              </p>
            ))
        ) : (
          <span key={k} className="teks-baris" dir="auto">
            <TeksCampur teks={b.teks.trim()} />
          </span>
        ),
      )}
    </>
  );
}
