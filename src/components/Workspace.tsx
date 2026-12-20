"use client";
import { Skeleton } from "./Loading";
import { useEffect, useState, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { categoryChecks } from "@/lib/validation";
import { useEntryToast, type EntryActions } from "./EntryToast";
import { Brand } from "./Brand";
import { toPng } from "html-to-image";
import { resolveCategory, type Category } from "@/lib/categories";
import { ScoreDifference } from "./ScoreDifference";

import Link from "next/link";
import { CalendarDays, Plus, FileImage } from "lucide-react";
import { weekFor, todayIstanbul } from "@/lib/dates";
import type { Student, Settings } from "@/lib/types";
import {
  reportGroups,
  weeklyComparison,
  categoryYears,
  type Week,
  type Score,
  type Data,
} from "@/lib/report";
async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const r = await fetch(url, options);
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "İşlem başarısız.");
  return data;
}
const send = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});
function download(content: string | Blob, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
function weekLabel(start: string, end: string) {
  const format = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return format
    .formatRange(new Date(start), new Date(end))
    .replace(/\s*–\s*/g, " – ");
}

export function Entry() {
  const { ask, notify, toast } = useEntryToast();
  const [currentWeekLabel, setCurrentWeekLabel] = useState("");
  const [defaultShotDate, setDefaultShotDate] = useState("");
  const [defaults, setDefaults] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [key, setKey] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [missing, setMissing] = useState(false);
  const [gender, setGender] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const editing =
        el?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName);
      if (
        (e.key === "/" && !editing) ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    api<Week[]>("/api/weeks")
      .then(async (w) => {
        setWeeks(w);
        if (w[0]) setKey(w[0].weekKey);
        else {
          const settings = await api<Settings>("/api/settings");
          const { startDate, endDate } = weekFor();
          setCurrentWeekLabel(weekLabel(startDate, endDate));
          setDefaults(settings);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    let current = true;
    if (key)
      api<Data>(`/api/weeks/${key}/report`)
        .then((d) => {
          if (current) {
            const today = todayIstanbul();
            setDefaultShotDate(
              today >= d.week.startDate && today <= d.week.endDate
                ? today
                : d.week.startDate,
            );
            setWeeks((prev) =>
              prev.map((w) => (w._id === d.week._id ? d.week : w)),
            );
            setData(d);
          }
        })
        .catch((e) => {
          if (current) setError(e.message);
        });
    return () => {
      current = false;
    };
  }, [key]);
  function canLeave() {
    return (
      !document.querySelector("tr[data-dirty=true]") ||
      ask({
        title: "Kaydedilmemiş değişiklikler var",
        detail:
          "Devam ederseniz bu haftadaki kaydedilmemiş değişiklikler silinecek.",
        action: "Değişiklikleri sil",
      })
    );
  }
  async function toggleClosed(w: Week) {
    if (!(await canLeave())) return;
    setStarting(true);
    setError("");
    try {
      const updated = await api<Week>(
        "/api/weeks",
        send("PUT", { weekKey: w.weekKey, closed: !w.closed }),
      );
      setWeeks((prev) =>
        prev.map((row) => (row._id === updated._id ? updated : row)),
      );
      setData((prev) =>
        prev?.week._id === updated._id ? { ...prev, week: updated } : prev,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }
  async function start(date?: string) {
    if (!(await canLeave())) return;
    setStarting(true);
    setError("");
    try {
      const w = await api<Week>("/api/weeks", send("POST", { date }));
      setCustomDate(null);
      setWeeks((prev) =>
        [w, ...prev.filter((item) => item._id !== w._id)].sort((a, b) =>
          b.weekKey.localeCompare(a.weekKey),
        ),
      );
      setKey(w.weekKey);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }
  const selected = weeks.find((w) => w.weekKey === key);
  const current = data?.scores.filter((s) => s.weekId === data.week._id) || [];
  const active = data?.students.filter((s) => s.active) || [];
  const present = current.filter(
    (s) =>
      s.status === "present" &&
      s.score !== null &&
      active.some((a) => a._id === s.studentId),
  );
  const compare = useMemo(() => (data ? weeklyComparison(data) : null), [data]);
  const pbs = present.filter(
    (s) => s.score !== null && compare?.(s.studentId, s.targetType, s.score).pb,
  ).length;
  const sorted = [...active].sort((a, b) => {
    const ca = resolveCategory(a, data!.settings.categories)?.order || 99,
      cb = resolveCategory(b, data!.settings.categories)?.order || 99;
    return (
      ca - cb ||
      a.gender.localeCompare(b.gender) ||
      a.bowType.localeCompare(b.bowType) ||
      new Intl.Collator("tr").compare(a.fullName, b.fullName)
    );
  });
  if (loading) return <Skeleton page="entry" />;
  const visible = new Set(
    sorted
      .filter(
        (s) =>
          (!category ||
            resolveCategory(s, data!.settings.categories)?.key === category) &&
          (!gender || s.gender === gender) &&
          s.fullName
            .toLocaleLowerCase("tr-TR")
            .includes(search.toLocaleLowerCase("tr-TR")) &&
          (!missing || !current.some((x) => x.studentId === s._id)),
      )
      .map((s) => s._id),
  );
  return (
    <>
      {toast}
      <div className="pagehead">
        <div>
          <p className="eyebrow">HAFTALIK TAKİP</p>
          <h1>Aktif Hafta</h1>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!weeks.length && defaults && (
        <section className="panel empty-week">
          <span className="calendar">
            <CalendarDays size={24} />
          </span>
          <h2>Henüz açık hafta yok</h2>
          <p>
            Bu hafta ({currentWeekLabel}) için{" "}
            {defaults.defaultEnvironment === "indoor" ? "Salon" : "Açık Hava"} ·{" "}
            {defaults.maxScore} tavan puanıyla oturum açarak puan girişine
            başlayabilirsiniz.
          </p>
          <div className="actions">
            <button
              className="btn-primary"
              disabled={starting}
              onClick={() => start()}
            >
              Bu Haftayı Başlat
            </button>
            <button onClick={() => setCustomDate(todayIstanbul())}>
              Tarih seç
            </button>
            <Link className="btn-secondary" href="/ogrenciler">
              Öğrencileri Yönet
            </Link>
          </div>
        </section>
      )}
      {selected && (
        <section className="week-controls panel">
          <select
            disabled={starting}
            aria-label="Hafta"
            value={key}
            onChange={async (e) => {
              const nextKey = e.target.value;
              if (!(await canLeave())) return;
              setError("");
              setKey(nextKey);
            }}
          >
            {weeks.map((w) => (
              <option key={w.weekKey} value={w.weekKey}>
                {w.weekKey} · {weekLabel(w.startDate, w.endDate)}
              </option>
            ))}
          </select>
          <span className="badge">
            {selected.environment === "indoor" ? "Salon" : "Açık Hava"} ·{" "}
            {selected.maxScore}
          </span>
          {selected.closed && <span className="badge">Kapalı</span>}
          <button disabled={starting} onClick={() => toggleClosed(selected)}>
            {selected.closed ? "Yeniden Aç" : "Haftayı Kapat"}
          </button>
          <button
            disabled={starting}
            onClick={() => setCustomDate(todayIstanbul())}
          >
            <Plus size={16} />
            Yeni Hafta
          </button>
          <Link className="btn-primary" href={`/hafta/${key}/rapor`}>
            <FileImage size={16} />
            Rapor / PNG
          </Link>
        </section>
      )}
      {customDate !== null && (
        <form
          className="panel padded toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            void start(customDate);
          }}
        >
          <label>
            Haftadan bir gün seçin
            <input
              type="date"
              required
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
            />
          </label>
          <button className="primary" disabled={starting}>
            Haftayı Başlat
          </button>
          <button type="button" onClick={() => setCustomDate(null)}>
            İptal
          </button>
        </form>
      )}
      {key && !error && data?.week.weekKey !== key && <Skeleton page="scores" />}
      {data && compare && data.week.weekKey === key && (
        <>
          <div className="stats">
            <div>
              Atış Yapan
              <strong>
                {present.length} / {active.length}
              </strong>
            </div>
            <div>
              Ortalama
              <strong>
                {present.length
                  ? (
                      present.reduce((n, s) => n + s.score!, 0) / present.length
                    ).toFixed(1)
                  : "—"}
              </strong>
            </div>
            <div>
              Yeni Rekor<strong>{pbs}</strong>
            </div>
            <div>
              Gelmedi<strong>{active.length - present.length}</strong>
            </div>
          </div>
          <div className="category-tabs" role="group" aria-label="Kategori">
            <button aria-pressed={!category} onClick={() => setCategory("")}>
              Tümü
            </button>
            {data.settings.categories.map((c) => (
              <button
                key={c.key}
                aria-pressed={category === c.key}
                onClick={() => setCategory(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="toolbar filters">
            <input
              ref={searchRef}
              placeholder="Öğrenci ara (/ veya ⌘K)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label>
              Cinsiyet{" "}
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="">Tümü</option>
                <option value="M">Erkek</option>
                <option value="F">Kız</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={missing}
                onChange={(e) => setMissing(e.target.checked)}
              />{" "}
              Sadece Eksikler
            </label>
          </div>
          <div className="panel tablewrap">
            <table>
              <thead>
                <tr>
                  <th>AD SOYAD</th>
                  <th>DOĞUM / KATEGORİ</th>
                  <th>HEDEF</th>
                  <th>ATIŞ TARİHİ</th>
                  <th>PUAN</th>
                  <th>DURUM</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((s) => (
                  <ScoreRow
                    compare={compare}
                    ask={ask}
                    notify={notify}
                    key={`${key}-${s._id}-${data.week.closed}`}
                    hidden={!visible.has(s._id)}
                    student={s}
                    defaultShotDate={defaultShotDate}
                    data={data}
                    existing={current.find((x) => x.studentId === s._id)}
                    onSaved={(saved) =>
                      setData((prev) => {
                        if (!prev || prev.week._id !== saved.weekId)
                          return prev;
                        return {
                          ...prev,
                          scores: [
                            ...prev.scores.filter(
                              (row) =>
                                row.weekId !== saved.weekId ||
                                row.studentId !== saved.studentId,
                            ),
                            saved,
                          ],
                        };
                      })
                    }
                  />
                ))}
              </tbody>
            </table>
            {!visible.size && (
              <p className="empty">Gösterilecek öğrenci yok.</p>
            )}
          </div>
        </>
      )}
    </>
  );
}
function ScoreRow({
  compare,
  ask,
  notify,
  hidden,
  student: s,
  defaultShotDate,
  data,
  existing,
  onSaved,
}: {
  compare: ReturnType<typeof weeklyComparison>;
  hidden: boolean;
  student: Student;
  defaultShotDate: string;
  data: Data;
  existing?: Score;
  onSaved: (saved: Score) => void;
} & EntryActions) {
  const c = resolveCategory(s, data.settings.categories);
  const [score, setScore] = useState(existing?.score?.toString() || "");
  const [target, setTarget] = useState<"10_ring" | "3_spot">(
    existing?.targetType || c?.defaultTarget || "10_ring",
  );
  const [date, setDate] = useState(existing?.shotDate || defaultShotDate);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const points = Number(score);
  const validScore =
    score.trim() !== "" &&
    Number.isInteger(points) &&
    points >= 0 &&
    points <= data.week.maxScore;
  const comparison = validScore ? compare(s._id, target, points) : null;
  const locked = saving || data.week.closed;
  const dirty =
    score !== (existing?.score?.toString() ?? "") ||
    date !== (existing?.shotDate ?? defaultShotDate) ||
    target !== (existing?.targetType ?? c?.defaultTarget ?? "10_ring");
  useEffect(() => {
    if (!dirty && !saving) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);
  async function save(absent = false, next?: HTMLInputElement) {
    if (locked) return;
    try {
      if (!absent && !validScore) throw new Error("Geçersiz puan");
      const confirmed =
        !!existing && data.settings.duplicateScorePolicy === "overwrite";
      if (
        confirmed &&
        !(await ask({
          title: "Mevcut kayıt değiştirilsin mi?",
          detail: `${s.fullName} · ${existing.score ?? "Gelmedi"} → ${absent ? "Gelmedi" : Number(score)}`,
          action: absent ? "Gelmedi işaretle" : "Değiştir",
        }))
      )
        return;
      next?.focus();
      setSaving(true);
      const response = await fetch(
        "/api/scores",
        send("POST", {
          weekKey: data.week.weekKey,
          studentId: s._id,
          score: absent ? null : Number(score),
          status: absent ? "absent" : "present",
          targetType: target,
          shotDate: absent ? null : date || null,
          confirmed,
        }),
      );
      const result: { score: Score; keptExisting: boolean; error?: string } =
        await response.json();
      if (!response.ok) {
        if (response.status === 409 && result.score) {
          onSaved(result.score);
          setStatus(
            `Başka bir kayıt var (${result.score.score ?? "Gelmedi"}). Değiştirmek için tekrar kaydedin.`,
          );
          return;
        }
        throw new Error(result.error || "Puan kaydedilemedi.");
      }
      const saved = result.score;
      setScore(saved.status === "absent" ? "" : String(saved.score ?? ""));
      setTarget(saved.targetType);
      setDate(saved.shotDate ?? defaultShotDate);
      const message = result.keptExisting
        ? "Mevcut puan korundu"
        : saved.status === "absent"
          ? "Gelmedi"
          : "Kaydedildi";
      setStatus(message);
      notify(`${s.fullName} · ${message}`);
      onSaved(saved);
    } catch (e) {
      setStatus((e as Error).message);
      notify(`${s.fullName} · ${(e as Error).message}`, true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <tr
      onChange={() => setStatus("")}
      hidden={hidden}
      data-dirty={dirty || saving}
    >
      <td>
        <strong>{s.fullName}</strong>
        {s.bowType === "compound" && <small> Makaralı</small>}
      </td>
      <td>
        {s.birthYear} · {c?.label}
      </td>
      <td>
        <select
          disabled={locked}
          value={target}
          onChange={(e) => setTarget(e.target.value as typeof target)}
        >
          <option value="10_ring">10H</option>
          <option value="3_spot">3’lü</option>
        </select>
      </td>
      <td>
        <input
          disabled={locked}
          type="date"
          min={data.week.startDate}
          max={data.week.endDate}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </td>
      <td>
        <div className="score-entry">
          <input
            disabled={locked}
            className="score"
            inputMode="numeric"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const fields = Array.from(
                  document.querySelectorAll<HTMLInputElement>(
                    "tr:not([hidden]) input.score",
                  ),
                );
                void save(false, fields[fields.indexOf(e.currentTarget) + 1]);
              }
            }}
          />
          <ScoreDifference comparison={comparison} />
        </div>
      </td>
      <td>
        <button
          disabled={locked}
          className="btn-primary"
          onClick={() => save()}
        >
          Kaydet
        </button>{" "}
        <button disabled={locked} onClick={() => save(true)}>
          Gelmedi
        </button>{" "}
        <small role="status">
          {saving
            ? "Kaydediliyor…"
            : status ||
              (dirty ? "Kaydedilmedi" : "") ||
              (existing?.status === "absent" ? "Gelmedi" : "")}
        </small>
      </td>
    </tr>
  );
}
export { Students } from "./Students";
export function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    api<Settings>("/api/settings")
      .then(setSettings)
      .catch((e) => setMessage(e.message));
  }, []);
  if (!settings) return message ? <p role="alert" className="error">{message}</p> : <Skeleton page="settings" />;
  const checks = categoryChecks(settings.categories);
  function cat(i: number, patch: Partial<Category>) {
    setMessage("");
    setSettings({
      ...settings!,
      categories: settings!.categories.map((c, j) =>
        i === j ? { ...c, ...patch } : c,
      ),
    });
  }
  return (
    <div className="settings-page">
      <div className="pagehead">
        <div>
          <p className="eyebrow">KULÜP YÖNETİMİ</p>
          <h1>Ayarlar</h1>
        </div>
      </div>
      <form
        className="panel settings-card"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (checks.errors.length) return;
            await api("/api/settings", send("PUT", settings));
            setMessage("Ayarlar kaydedildi.");
          } catch (e) {
            setMessage((e as Error).message);
          }
        }}
      >
        <div className="settings-general">
          <label>
            Kulüp adı
            <input
              value={settings.clubName}
              onChange={(e) =>
                setSettings({ ...settings, clubName: e.target.value })
              }
            />
          </label>
          <label>
            Varsayılan ortam
            <select
              value={settings.defaultEnvironment}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  defaultEnvironment: e.target
                    .value as Settings["defaultEnvironment"],
                })
              }
            >
              <option value="indoor">Salon</option>
              <option value="outdoor">Açık Hava</option>
            </select>
          </label>
          <label>
            Tavan puan
            <input
              type="number"
              value={settings.maxScore}
              onChange={(e) =>
                setSettings({ ...settings, maxScore: Number(e.target.value) })
              }
            />
          </label>
          <label>
            Mükerrer puan
            <select
              value={settings.duplicateScorePolicy}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  duplicateScorePolicy: e.target
                    .value as Settings["duplicateScorePolicy"],
                })
              }
            >
              <option value="overwrite">Üzerine yaz</option>
              <option value="keep_highest">En yüksek puanı koru</option>
            </select>
          </label>
        </div>
        <h2>Kategoriler</h2>
        <div className="category-grid category-head" aria-hidden="true">
          <span>Kategori</span>
          <span>İlk Yıl</span>
          <span>Son Yıl</span>
          <span>Varsayılan Hedef</span>
          <span>Aralık Önizleme</span>
        </div>
        {settings.categories.map((c, i) => (
          <div key={c.key} className="category-grid category-row">
            <strong>{c.label}</strong>
            <label>
              <span>İlk yıl</span>
              <input
                type="number"
                value={c.minBirthYear ?? ""}
                onChange={(e) =>
                  cat(i, {
                    minBirthYear: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
              />
            </label>
            <label>
              <span>Son yıl</span>
              <input
                type="number"
                value={c.maxBirthYear ?? ""}
                onChange={(e) =>
                  cat(i, {
                    maxBirthYear: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
              />
            </label>

            <label className="category-target">
              <span>Varsayılan hedef</span>
              <select
                value={c.defaultTarget}
                onChange={(e) =>
                  cat(i, {
                    defaultTarget: e.target.value as Category["defaultTarget"],
                  })
                }
              >
                <option value="10_ring">10H</option>
                <option value="3_spot">3’lü</option>
              </select>
            </label>
            <small className="category-preview">
              {c.minBirthYear !== null && c.maxBirthYear === null
                ? `${c.minBirthYear} ve sonrası`
                : categoryYears(c)}
            </small>
          </div>
        ))}
        {checks.errors.map((text, i) => (
          <p role="alert" className="error" key={i}>
            {text}
          </p>
        ))}
        {checks.warnings.map((text) => (
          <p role="status" key={text}>
            {text}
          </p>
        ))}
        <div className="settings-save">
          {message && <p role="status">{message}</p>}
          <button disabled={checks.errors.length > 0} className="primary">
            Ayarları Kaydet
          </button>
        </div>
      </form>
      <section className="panel settings-backup">
        <h2>Veri yedeği</h2>
        <button
          onClick={async () => {
            try {
              setMessage("");
              const d = await api<unknown>("/api/backup");
              download(
                JSON.stringify(d, null, 2),
                `gonok-yedek-${todayIstanbul()}.json`,
                "application/json",
              );
            } catch {
              setMessage("JSON yedeği indirilemedi. Lütfen tekrar deneyin.");
            }
          }}
        >
          JSON Yedek İndir
        </button>
      </section>
    </div>
  );
}
async function posterPng(poster: HTMLElement) {
  // Measure at the poster's natural width, independent of the preview zoom.
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;top:0;right:100%;pointer-events:none";
  host.setAttribute("aria-hidden", "true");
  const copy = poster.cloneNode(true) as HTMLElement;
  host.append(copy);
  document.body.append(host);
  try {
    await document.fonts.ready;
    await Promise.all(
      Array.from(copy.querySelectorAll("img"), (img) => {
        img.loading = "eager";
        return img.decode();
      }),
    );
    return await toPng(copy, { pixelRatio: 2, cacheBust: true });
  } finally {
    host.remove();
  }
}

export function Report({
  weekKey,
  logo,
}: {
  weekKey: string;
  logo: string | null;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();
  const [fit, setFit] = useState(true);
  const poster = useRef<HTMLDivElement>(null);
  useEffect(() => {
    async function load() {
      try {
        let key = weekKey;
        if (key === "guncel") {
          const w = await api<Week[]>("/api/weeks");
          if (!w[0]) throw new Error("Henüz hafta oluşturulmadı.");
          key = w[0].weekKey;
        }
        setData(await api(`/api/weeks/${key}/report`));
      } catch (e) {
        setError((e as Error).message);
      }
    }
    void load();
  }, [weekKey]);
  if (!data) return error ? <p role="alert">{error}</p> : <Skeleton page="report" />;
  const groups = reportGroups(data);
  const entries = groups.flatMap(({ ranks }) => [
    ...ranks.recurve,
    ...ranks.compound,
  ]);
  const pbCount = entries.filter((r) => r.comparison.pb).length;
  return (
    <>
      <div className="pagehead">
        <div>
          <p className="eyebrow">HAFTALIK SONUÇLAR</p>
          <h1>Rapor</h1>
          <select
            aria-label="Rapor haftası"
            value={data.week.weekKey}
            onChange={(e) => router.push(`/hafta/${e.target.value}/rapor`)}
          >
            {[...data.weeks]
              .sort((a, b) => b.weekKey.localeCompare(a.weekKey))
              .map((w) => (
                <option key={w._id} value={w.weekKey}>
                  {w.weekKey} · {weekLabel(w.startDate, w.endDate)}
                </option>
              ))}
          </select>
        </div>
        <div className="actions">
          <button
            className="btn-primary"
            onClick={async () => {
              if (!poster.current) return;
              try {
                setError("");
                const url = await posterPng(poster.current);
                const a = document.createElement("a");
                a.download = `gonok-${data.week.weekKey}.png`;
                a.href = url;
                a.click();
              } catch {
                setError(
                  "PNG indirilemedi. Görsel ve yazı tiplerinin yüklendiğini kontrol edip tekrar deneyin.",
                );
              }
            }}
          >
            PNG İndir
          </button>
          <button
            onClick={async () => {
              try {
                setError("");
                const response = await fetch(
                  `/api/weeks/${data.week.weekKey}/excel`,
                );
                if (!response.ok) throw new Error();
                const file = await response.blob();
                download(
                  file,
                  `gonok-${data.week.weekKey}-sonuclar.xlsx`,
                  file.type,
                );
              } catch {
                setError("Excel dosyası indirilemedi. Lütfen tekrar deneyin.");
              }
            }}
          >
            Excel İndir
          </button>
          <button onClick={() => setFit(!fit)}>
            {fit ? "%100" : "Sığdır"}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className={fit ? "poster-container fit" : "poster-container"}>
        <div className="poster" ref={poster}>
          <div className="posterhead">
            <div className="poster-brand">
              <Brand logo={logo} />
              <div>
                <h1>{data.settings.clubName.toLocaleUpperCase("tr-TR")}</h1>
                <h2>HAFTALIK ATIŞ SONUÇLARI</h2>
              </div>
            </div>
            <div>
              {data.week.title}
              <br />
              {data.week.environment === "indoor"
                ? "SALON"
                : "AÇIK HAVA"} · {data.week.maxScore} TAVAN
            </div>
          </div>
          <div className="posterbody">
            {(["M", "F"] as const).map((gender) => (
              <div key={gender}>
                {groups
                  .filter((group) => group.gender === gender)
                  .map(({ cat, ranks, heading }, index, column) => {
                    return (
                      <section key={cat.key}>
                        {column[index - 1]?.heading !== heading && <h2>{heading}</h2>}
                        <h3>
                          {cat.label.toLocaleUpperCase("tr-TR")}
                          <span>
                            {categoryYears(cat)} ·{" "}
                            {cat.defaultTarget === "10_ring"
                              ? "10 HALKALI"
                              : "3'LÜ"}
                          </span>
                        </h3>
                        <div className="posterrow poster-labels">
                          <span>S.NO</span>
                          <span>AD SOYAD</span>
                          <span>PUAN</span>
                        </div>
                        {(["recurve", "compound"] as const).map((bow) => (
                          <div key={bow}>
                            {bow === "compound" && ranks[bow].length > 0 && (
                              <h4>MAKARALI YAY</h4>
                            )}
                            {ranks[bow].map((r) => (
                              <div className="posterrow" key={r._id}>
                                <b>{r.rank}</b>
                                <strong>
                                  {r.fullName.toLocaleUpperCase("tr-TR")}
                                  {r.targetType !== cat.defaultTarget && (
                                    <small className="target-badge">
                                      {r.targetType === "3_spot"
                                        ? "3'lü"
                                        : "10H"}
                                    </small>
                                  )}
                                </strong>
                                <b>{r.score}</b>
                                <ScoreDifference comparison={r.comparison} />
                                {r.comparison.pb && <em>REKOR</em>}
                              </div>
                            ))}
                          </div>
                        ))}
                      </section>
                    );
                  })}
              </div>
            ))}
          </div>
          <footer>
            {entries.length} KATILIM
            {pbCount > 0 && ` · ${pbCount} YENİ REKOR`}
            <span>
              {data.settings.clubName} · {data.week.title}
            </span>
          </footer>
        </div>
      </div>
    </>
  );
}
export { StudentDetail } from "./StudentDetail";
