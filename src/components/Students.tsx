"use client";
import { useEntryToast } from "./EntryToast";
import Link from "next/link";
import { Skeleton } from "./Loading";
import { useEffect, useState, useRef } from "react";
import {
  cleanBowName,
  duplicateFlags,
  similarNames,
  cleanName,
  normalizeName as normalize,
} from "@/lib/bulkImport";
import { resolveCategory } from "@/lib/categories";
import type { Student, Settings } from "@/lib/types";

type Preview = {
  id: string;
  excluded?: boolean;
  fullName: string;
  birthYear: string;
  gender: string;
  bowType: string;
};
async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const result = await r.json();
  if (!r.ok) throw new Error(result.error || "İşlem başarısız.");
  return result;
}
function parseGender(s: string) {
  const v = s.trim().toLocaleUpperCase("tr-TR");
  return ["E", "ERKEK", "M"].includes(v)
    ? "M"
    : ["K", "KIZ", "KADIN", "F"].includes(v)
      ? "F"
      : "";
}
function parseBow(s: string, compound: boolean) {
  const v = s.trim().toLocaleUpperCase("tr-TR");
  return compound || v.includes("MAKARALI") || v === "COMPOUND"
    ? "compound"
    : !v || ["KLASİK", "KLASIK", "RECURVE"].includes(v)
      ? "recurve"
      : "";
}
function valid(p: Preview) {
  const year = Number(p.birthYear);
  return (
    p.fullName.trim().length >= 2 &&
    /^\d{4}$/.test(p.birthYear) &&
    year >= 1900 &&
    year <= 2100 &&
    ["M", "F"].includes(p.gender) &&
    ["recurve", "compound"].includes(p.bowType)
  );
}
function SimilarWarning({ name }: { name?: string }) {
  return name ? (
    <span role="status" className="name-warning">
      Aynı doğum yılında benzer isim: {name.toLocaleUpperCase("tr-TR")}
    </span>
  ) : null;
}
function pageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "...")[] = [1];
  if (current > 3) pages.push("...");
  for (
    let p = Math.max(2, current - 1);
    p <= Math.min(total - 1, current + 1);
    p++
  ) {
    pages.push(p);
  }
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}
export function Students() {
  const { ask, notify, toast } = useEntryToast();
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState({ fullName: "", birthYear: "" });
  const [importError, setImportError] = useState("");
  const [rows, setRows] = useState<Student[]>([]),
    [settings, setSettings] = useState<Settings | null>(null),
    [inactive, setInactive] = useState(false),
    [search, setSearch] = useState(""),
    [paste, setPaste] = useState(""),
    [preview, setPreview] = useState<Preview[]>([]),
    [editing, setEditing] = useState<Student | null>(null),
    [error, setError] = useState("");
  const [importInfo, setImportInfo] = useState("");
  const [importing, setImporting] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  useEffect(() => {
    const panel = dialog.current;
    if (!importOpen || !panel) return;
    panel.showModal();
    return () => panel.close();
  }, [importOpen]);

  async function removeStudent(student: Student) {
    const confirmed = await ask({
      title: student.fullName + " silinsin mi?",
      detail: "Bu öğrenci ve tüm geçmiş puan kayıtları kalıcı olarak silinecek.",
      action: "Kalıcı Sil",
      danger: true,
    });
    if (!confirmed) return;
    setDeleting(true);
    try {
      await api(`/api/students/${student._id}`, "DELETE");
      setRows((current) => current.filter((row) => row._id !== student._id));
      notify("Öğrenci ve puan kayıtları silindi.");
    } catch (error) {
      notify((error as Error).message, true);
    } finally {
      setDeleting(false);
    }
  }

  async function refresh() {
    try {
      const [students, config] = await Promise.all([
        api<Student[]>("/api/students"),
        api<Settings>("/api/settings"),
      ]);
      setRows(students);
      setSettings(config);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<Student[]>("/api/students"),
      api<Settings>("/api/settings"),
    ])
      .then(([students, config]) => {
        if (!cancelled) {
          setRows(students);
          setSettings(config);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  function parse() {
    const lines = paste.split(/\r?\n/).filter((line) => line.trim());
    const parsed = lines.map((line, i) => {
      const delimiter = line.includes("\t")
        ? "\t"
        : line.includes(";")
          ? ";"
          : ",";
      const [raw = "", year = "", gender = "", bow = ""] = line
        .split(delimiter)
        .map((v) => v.trim());
      const cleaned = cleanBowName(raw);
      return {
        id: `${i}`,
        fullName: cleaned.name,
        birthYear: year,
        gender: parseGender(gender),
        bowType: parseBow(bow, cleaned.compound),
      };
    });
    if (
      parsed[0] &&
      /^(ad|ad soyad|isim|öğrenci|öğrenci adı)$/i.test(parsed[0].fullName)
    )
      parsed.shift();
    setImportError("");
    setImportInfo("");
    setPreview(parsed);
  }
  function patch(id: string, data: Partial<Preview>) {
    setPreview((p) => p.map((x) => (x.id === id ? { ...x, ...data } : x)));
  }
  if (!settings) return error ? <p role="alert" className="error">{error}</p> : <Skeleton page="students" />;
  const duplicates = duplicateFlags(rows, preview);
  const similar = similarNames(rows, preview);
  const fresh = preview.filter((row, i) => !duplicates[i] && !row.excluded);
  const addWarning = similarNames(rows, [draft])[0];
  const editWarning = editing
    ? similarNames(
        rows.filter((row) => row._id !== editing._id),
        [editing],
      )[0]
    : undefined;
  const filtered = rows
    .filter(
      (s) =>
        (inactive || s.active) &&
        normalize(s.fullName).includes(normalize(search)),
    )
    .sort((a, b) => new Intl.Collator("tr").compare(a.fullName, b.fullName));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const paged = filtered.slice(startIndex, startIndex + pageSize);
  async function saveImport() {
    setImporting(true);
    try {
      if (fresh.some((p) => !valid(p)))
        throw new Error("Hatalı satırları düzeltin.");
      const result = await api<{ insertedCount: number; skippedCount: number }>(
        "/api/students/import",
        "POST",
        fresh.map((p) => ({
          fullName: p.fullName.trim(),
          birthYear: Number(p.birthYear),
          gender: p.gender,
          bowType: p.bowType,
          manualCategoryKey: null,
          active: true,
        })),
      );
      setImportInfo(
        `${result.insertedCount} öğrenci eklendi, ${duplicates.filter(Boolean).length + result.skippedCount} mükerrer kayıt atlandı.`,
      );
      dialog.current?.close();
      setImportError("");
      setPreview([]);
      setPaste("");
      setError("");
      await refresh();
    } catch (e) {
      setImportError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }
  return (
    <>
      {toast}
      {importInfo && <p role="status">{importInfo}</p>}
      <div className="pagehead">
        <div>
          <p className="eyebrow">SPORCU ARŞİVİ</p>
          <h1>Öğrenciler</h1>
        </div>
        <button onClick={() => setImportOpen(true)}>
          Toplu içe aktar
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <form
        className="panel padded toolbar add-student"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          try {
            await api("/api/students", "POST", {
              fullName: f.get("fullName"),
              birthYear: Number(f.get("birthYear")),
              gender: f.get("gender"),
              bowType: f.get("bowType"),
              manualCategoryKey: null,
              active: true,
            });
            form.reset();
            setDraft({ fullName: "", birthYear: "" });
            setError("");
            await refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <input
          name="fullName"
          aria-label="Ad Soyad"
          value={draft.fullName}
          onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
          placeholder="Ad Soyad"
          required
        />
        <input
          name="birthYear"
          type="text"
          aria-label="Doğum yılı"
          inputMode="numeric"
          maxLength={4}
          pattern="19[0-9]{2}|20[0-9]{2}|2100"
          title="1900 ile 2100 arasında bir doğum yılı girin."
          value={draft.birthYear}
          onChange={(e) => setDraft({ ...draft, birthYear: e.target.value })}
          placeholder="Doğum yılı"
          required
        />
        <select name="gender" aria-label="Cinsiyet">
          <option value="M">Erkek</option>
          <option value="F">Kız</option>
        </select>
        <select name="bowType" aria-label="Yay tipi">
          <option value="recurve">Klasik yay</option>
          <option value="compound">Makaralı yay</option>
        </select>
        <button className="primary">Öğrenci Ekle</button>
        <SimilarWarning name={addWarning} />
      </form>
      {importOpen && <dialog
        onClose={(event) => {
          if (!event.currentTarget.open) setImportOpen(false);
        }}
        ref={dialog}
        className="panel import-dialog"
        aria-labelledby="import-title"
      >
        <div className="pagehead">
          <h2 id="import-title">Toplu Yapıştırma</h2>
          <button onClick={() => dialog.current?.close()}>Kapat</button>
        </div>
        {importError && (
          <p role="alert" className="error">
            {importError}
          </p>
        )}
        <p>
          Ad Soyad, Doğum Yılı, Cinsiyet, Yay Tipi (sekme, noktalı virgül veya
          virgül ile ayırın)
        </p>
        <textarea
          aria-label="Öğrenci listesi"
          rows={6}
          value={paste}
          onChange={(e) => {
            setPaste(e.target.value);
            setPreview([]);
            setImportError("");
          }}
        />
        <div>
          <button onClick={parse}>Önizle</button>
        </div>
        {preview.length > 0 && (
          <>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>EKLE</th>
                    <th>AD SOYAD</th>
                    <th>DOĞUM YILI</th>
                    <th>CİNSİYET</th>
                    <th>YAY TİPİ</th>
                    <th>KONTROL</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((p, i) => (
                    <tr key={p.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`${p.fullName} kaydını ekle`}
                          disabled={duplicates[i] || importing}
                          checked={!duplicates[i] && !p.excluded}
                          onChange={(e) =>
                            patch(p.id, { excluded: !e.target.checked })
                          }
                        />
                      </td>
                      <td>
                        <input
                          aria-label="Ad Soyad"
                          value={p.fullName}
                          onChange={(e) =>
                            patch(p.id, { fullName: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          aria-label="Doğum yılı"
                          type="number"
                          value={p.birthYear}
                          onChange={(e) =>
                            patch(p.id, { birthYear: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <select
                          aria-label="Cinsiyet"
                          value={p.gender}
                          onChange={(e) =>
                            patch(p.id, { gender: e.target.value })
                          }
                        >
                          <option value="">Seçin</option>
                          <option value="M">Erkek</option>
                          <option value="F">Kız</option>
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label="Yay tipi"
                          value={p.bowType}
                          onChange={(e) =>
                            patch(p.id, { bowType: e.target.value })
                          }
                        >
                          <option value="">Seçin</option>
                          <option value="recurve">Klasik</option>
                          <option value="compound">Makaralı</option>
                        </select>
                      </td>
                      <td>
                        {!valid(p) && (
                          <span className="error">Hatalı satır </span>
                        )}
                        {!duplicates[i] && <SimilarWarning name={similar[i]} />}
                        {duplicates[i] && (
                          <span className="error">Mükerrer · atlanacak</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="primary"
              disabled={
                importing || !fresh.length || fresh.some((p) => !valid(p))
              }
              onClick={saveImport}
            >
              Öğrencileri Kaydet
            </button>
          </>
        )}
      </dialog>}
      <div className="toolbar">
        <input
          placeholder="Öğrenci ara"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={inactive}
            onChange={(e) => {
              setInactive(e.target.checked);
              setPage(1);
            }}
          />{" "}
          Pasifleri göster
        </label>
        <span className="student-count">
          Toplam <strong>{rows.length}</strong> öğrenci
          {filtered.length !== rows.length &&
            ` · ${filtered.length} gösteriliyor`}
        </span>
      </div>
      <div className="panel tablewrap student-list">
        <table>
          <thead>
            <tr>
              <th>AD SOYAD</th>
              <th>DOĞUM</th>
              <th>KATEGORİ</th>
              <th>CİNSİYET</th>
              <th>YAY</th>
              <th>DURUM</th>
              <th>İŞLEMLER</th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-table">
                  Eşleşen öğrenci bulunamadı.
                </td>
              </tr>
            ) : (
              paged.map((s) => (
                <tr key={s._id}>
                  <td>
                    <Link href={`/ogrenciler/${s._id}`}>
                      {cleanName(s.fullName).toLocaleUpperCase("tr-TR")}
                    </Link>
                  </td>
                  <td>{s.birthYear}</td>
                  <td>
                    {resolveCategory(s, settings?.categories ?? [])?.label ??
                      "—"}{" "}
                    {s.manualCategoryKey && (
                      <span className="student-tag manual">Manuel</span>
                    )}
                  </td>
                  <td>{s.gender === "M" ? "Erkek" : "Kız"}</td>
                  <td>{s.bowType === "compound" ? "Makaralı" : "Klasik"}</td>
                  <td>
                    <span
                      className={
                        s.active ? "student-tag active" : "student-tag"
                      }
                    >
                      {s.active ? "Aktif" : "Pasif"}
                    </span>
                  </td>
                  <td>
                    <button
                      onClick={() => {
                        setError("");
                        setEditing({ ...s });
                      }}
                    >
                      Düzenle
                    </button>{" "}
                    <button
                      onClick={async () => {
                        try {
                          await api(`/api/students/${s._id}`, "PATCH", {
                            active: !s.active,
                          });
                          await refresh();
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      {s.active ? "Pasife al" : "Aktifleştir"}
                    </button>{" "}
                    <button
                      className="btn-danger"
                      disabled={deleting}
                      onClick={() => removeStudent(s)}
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {filtered.length > 0 && (
        <div className="pagination">
          <span className="pagination-info">
            {startIndex + 1}–{Math.min(startIndex + pageSize, filtered.length)}{" "}
            / {filtered.length} öğrenci
          </span>
          <div className="pagination-actions">
            <label className="pagination-size">
              Sayfa başına
              <select
                aria-label="Sayfa başına öğrenci sayısı"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
            {totalPages > 1 && (
              <div className="pagination-controls">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Önceki
                </button>
                {pageNumbers(currentPage, totalPages).map((item, idx) =>
                  item === "..." ? (
                    <span key={`ellipsis-${idx}`} className="pagination-ellipsis">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      className={item === currentPage ? "active" : undefined}
                      aria-current={item === currentPage ? "page" : undefined}
                      onClick={() => setPage(item)}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Sonraki
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {editing && (
        <div className="modal-backdrop">
          <form
            className="panel padded formgrid edit-modal"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api(`/api/students/${editing._id}`, "PATCH", editing);
                setEditing(null);
                setError("");
                await refresh();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <h2>Öğrenciyi Düzenle</h2>
            <SimilarWarning name={editWarning} />
            <label>
              Ad Soyad
              <input
                required
                minLength={2}
                value={editing.fullName}
                onChange={(e) =>
                  setEditing({ ...editing, fullName: e.target.value })
                }
              />
            </label>
            <label>
              Doğum yılı
              <input
                required
                type="number"
                min="1900"
                max="2100"
                value={editing.birthYear}
                onChange={(e) =>
                  setEditing({ ...editing, birthYear: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Cinsiyet
              <select
                value={editing.gender}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    gender: e.target.value as Student["gender"],
                  })
                }
              >
                <option value="M">Erkek</option>
                <option value="F">Kız</option>
              </select>
            </label>
            <label>
              Yay tipi
              <select
                value={editing.bowType}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    bowType: e.target.value as Student["bowType"],
                  })
                }
              >
                <option value="recurve">Klasik</option>
                <option value="compound">Makaralı</option>
              </select>
            </label>
            <label>
              Kategori
              <select
                value={editing.manualCategoryKey || ""}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    manualCategoryKey: e.target.value || null,
                  })
                }
              >
                <option value="">Doğum yılına göre otomatik</option>
                {settings?.categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) =>
                  setEditing({ ...editing, active: e.target.checked })
                }
              />{" "}
              Aktif öğrenci
            </label>
            {error && <p className="error">{error}</p>}
            <div className="actions">
              <button className="primary">Kaydet</button>
              <button type="button" onClick={() => setEditing(null)}>
                İptal
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
