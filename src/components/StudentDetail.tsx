"use client";
import { Skeleton } from "./Loading";
import { useEffect, useState } from "react";
import { cleanName } from "@/lib/bulkImport";
import type { Student } from "@/lib/types";
import type { Score } from "@/lib/report";
import { presentShots, summarize } from "@/lib/standings";
type Week = {
  _id: string;
  title: string;
  startDate: string;
  endDate: string;
  environment: "indoor" | "outdoor";
};
const dates = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function shortWeek(week?: Week) {
  return week
    ? dates
        .formatRange(new Date(week.startDate), new Date(week.endDate))
        .replace(/\s*–\s*/g, "–")
    : "Bilinmeyen hafta";
}
type Detail = {
  monthlyWins: number;
  student: Student & { createdAt?: string };
  history: Score[];
  weeks: Week[];
};
export function StudentDetail({ id }: { id: string }) {
  const [data, setData] = useState<Detail | null>(null),
    [error, setError] = useState(""),
    [target, setTarget] = useState("10_ring"),
    [env, setEnv] = useState("indoor"),
    [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    fetch(`/api/students/${id}`)
      .then(async (r) => {
        const result = await r.json();
        if (!r.ok) throw new Error(result.error || "Öğrenci bulunamadı.");
        setData(result);
      })
      .catch((e) => setError(e.message));
  }, [id]);
  if (!data)
    return error ? (
      <p role="alert" className="error">
        {error}
      </p>
    ) : (
      <Skeleton page="detail" />
    );
  const weekById = new Map(data.weeks.map((w) => [w._id, w]));
  const history = [...data.history].sort((a, b) =>
    (weekById.get(b.weekId)?.startDate || "").localeCompare(
      weekById.get(a.weekId)?.startDate || "",
    ),
  );
  const shots = presentShots(history, data.weeks);
  const filtered = (t: string, e: string) =>
    shots.filter((s) => s.targetType === t && s.environment === e);
  const points = filtered(target, env).reverse();
  const { best, average } = summarize(points);
  const max = Math.max(1, best);
  const created = data.student.createdAt?.slice(0, 10);
  const eligible = data.weeks.filter((w) => !created || w.endDate >= created);
  const attended = eligible.filter((w) =>
    history.some(
      (s) => s.weekId === w._id && s.status === "present" && s.score !== null,
    ),
  ).length;
  return (
    <>
      <div className="pagehead">
        <div>
          <p className="eyebrow">SPORCU PROFİLİ</p>
          <h1>{cleanName(data.student.fullName).toLocaleUpperCase("tr-TR")}</h1>
          <p>
            {data.student.birthYear} ·{" "}
            {data.student.bowType === "compound"
              ? "Makaralı yay"
              : "Klasik yay"}
          </p>
        </div>
      </div>
      <div className="stats">
        <div>
          Katılım
          <strong>
            {attended} / {eligible.length}
          </strong>
        </div>
        <div>
          Katılım oranı
          <strong>
            {eligible.length
              ? `%${Math.round((attended / eligible.length) * 100)}`
              : "—"}
          </strong>
        </div>
      </div>
      <p>
        Katılım oranı, öğrencinin kayıt tarihinden itibaren oluşturulan haftalar
        üzerinden hesaplanır.
      </p>
      <section className="panel padded">
        <div className="toolbar">
          <h2>Kişisel Rekorlar ve Ortalamalar</h2>
          {data.monthlyWins > 0 && (
            <span className="medal-badge">Aylık 1.lik: {data.monthlyWins}</span>
          )}
        </div>
        <div className="tablewrap">
          <table className="record-table">
            <thead>
              <tr>
                <th>HEDEF</th>
                <th>SALON</th>
                <th>AÇIK HAVA</th>
              </tr>
            </thead>
            <tbody>
              {["10_ring", "3_spot"].map((t) => (
                <tr key={t}>
                  <td>{t === "10_ring" ? "10H" : "3'lü"} Rekor</td>
                  {["indoor", "outdoor"].map((e) => {
                    const stats = summarize(filtered(t, e));
                    return (
                      <td key={e}>
                        {stats.count ? (
                          <>
                            <strong>{stats.best}</strong>
                            <small>
                              Ort.: {stats.average?.toFixed(1)} ({stats.count}{" "}
                              atış)
                            </small>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel padded">
        <h2>Gelişim</h2>
        <div className="toolbar">
          <label>
            Hedef
            <select
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                setSelected(null);
              }}
            >
              <option value="10_ring">10 Halkalı</option>
              <option value="3_spot">3’lü</option>
            </select>
          </label>
          <label>
            Ortam
            <select
              value={env}
              onChange={(e) => {
                setEnv(e.target.value);
                setSelected(null);
              }}
            >
              <option value="indoor">Salon</option>
              <option value="outdoor">Açık hava</option>
            </select>
          </label>
        </div>
        {points.length ? (
          <>
            <p>
              Ortalama: <strong>{average?.toFixed(1)}</strong>
            </p>
            <svg
              viewBox="0 0 600 220"
              className="chart"
              role="img"
              aria-label="Haftalık puan grafiği"
            >
              <polyline
                fill="none"
                stroke="#2140BA"
                strokeWidth="3"
                points={points
                  .map(
                    (p, i) =>
                      `${30 + (i * 540) / Math.max(1, points.length - 1)},${190 - ((p.score || 0) / max) * 160}`,
                  )
                  .join(" ")}
              />
              {points.map((p, i) => (
                <circle
                  key={p.weekId}
                  cx={30 + (i * 540) / Math.max(1, points.length - 1)}
                  cy={190 - ((p.score || 0) / max) * 160}
                  r="9"
                  fill={p.score === best ? "#EAB81E" : "#2140BA"}
                  tabIndex={0}
                  role="button"
                  aria-label={`${weekById.get(p.weekId)?.title}: ${p.score} puan`}
                  onMouseEnter={() => setSelected(i)}
                  onFocus={() => setSelected(i)}
                  onClick={() => setSelected(i)}
                >
                  <title>
                    {weekById.get(p.weekId)?.title}: {p.score} puan
                  </title>
                </circle>
              ))}
            </svg>
            <p aria-live="polite">
              {selected === null
                ? "Ayrıntıyı görmek için bir noktaya dokunun veya üzerine gelin."
                : `${weekById.get(points[selected].weekId)?.title}: ${points[selected].score} puan`}
            </p>
          </>
        ) : (
          <p>Bu seçim için henüz puan yok.</p>
        )}
      </section>
      <section className="panel padded">
        <h2>Haftalık geçmiş</h2>
        <div className="tablewrap">
          <table className="history-table">
            <thead>
              <tr>
                <th>HAFTA</th>
                <th>ORTAM</th>
                <th>HEDEF</th>
                <th>ATIŞ TARİHİ</th>
                <th>SONUÇ</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.weekId}>
                  <td>{shortWeek(weekById.get(s.weekId))}</td>
                  <td>
                    {weekById.get(s.weekId)?.environment === "indoor"
                      ? "Salon"
                      : "Açık hava"}
                  </td>
                  <td>{s.targetType === "10_ring" ? "10 Halkalı" : "3’lü"}</td>
                  <td>
                    {s.shotDate ? dates.format(new Date(s.shotDate)) : "—"}
                  </td>
                  <td>{s.status === "absent" ? "Gelmedi" : s.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!history.length && <p>Henüz kayıt yok.</p>}
      </section>
    </>
  );
}
