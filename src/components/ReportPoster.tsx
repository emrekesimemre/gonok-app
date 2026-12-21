import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Medal } from "lucide-react";
import type { Standings } from "@/lib/standings";
import { toCanvas } from "html-to-image";
import { categoryYears, type Data, reportGroups } from "@/lib/report";
import { ScoreDifference } from "./ScoreDifference";
import { TargetMark } from "./Brand";

const titles = { M: "ERKEKLER", F: "KIZLAR / KADINLAR" };
const width = 1080;

async function prepareLogo(img: HTMLImageElement) {
  const response = await fetch(img.src);
  if (!response.ok) throw new Error();
  const url = URL.createObjectURL(await response.blob());
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 288;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    const w = source.naturalWidth,
      h = source.naturalHeight;
    const size = Math.min(w, h);
    ctx.drawImage(
      source,
      (w - size) / 2,
      (h - size) / 2,
      size,
      size,
      0,
      0,
      288,
      288,
    );
    img.src = canvas.toDataURL("image/png");
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function posterPng(poster: HTMLElement) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;top:0;right:100%;pointer-events:none";
  host.setAttribute("aria-hidden", "true");
  const copy = poster.cloneNode(true) as HTMLElement;
  host.append(copy);
  document.body.append(host);
  try {
    const img = copy.querySelector("img");
    if (img) await prepareLogo(img);
    await document.fonts.ready;
    const bounds = copy.getBoundingClientRect();
    const canvas = await toCanvas(copy, {
      cacheBust: false,
      pixelRatio: 1,
      width,
      height: Math.ceil(bounds.height),
    });
    // Safari can omit embedded images when rasterizing an SVG foreignObject.
    if (img) {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error();
      const rect = img.getBoundingClientRect();
      const x = rect.left - bounds.left,
        y = rect.top - bounds.top;
      ctx.save();
      ctx.scale(
        canvas.width / bounds.width,
        canvas.height / Math.ceil(bounds.height),
      );
      ctx.beginPath();
      ctx.arc(
        x + rect.width / 2,
        y + rect.height / 2,
        rect.width / 2,
        0,
        2 * Math.PI,
      );
      ctx.clip();
      ctx.drawImage(img, x, y, rect.width, rect.height);
      ctx.restore();
    }
    return canvas.toDataURL("image/png");
  } finally {
    host.remove();
  }
}

export function ReportPoster({
  data,
  poster,
  logo,
  fit,
  ranking,
}: {
  ranking: Standings | null;
  data: Data;
  poster: RefObject<HTMLDivElement | null>;
  logo: string | null;
  fit: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, height: 0 });
  useLayoutEffect(() => {
    const outer = container.current!,
      inner = poster.current!;
    function measure() {
      const scale = fit ? Math.min(1, outer.clientWidth / width) : 1;
      setSize({ scale, height: Math.ceil(inner.offsetHeight * scale) });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [fit, poster]);

  const groups = ranking ? [] : reportGroups(data);
  const entries = groups.flatMap(({ ranks }) => [
    ...ranks.recurve,
    ...ranks.compound,
  ]);
  const pbCount = entries.filter((r) => r.comparison.pb).length;
  return (
    <div className="poster-container" ref={container}>
      <div
        className="poster-frame"
        style={{ width: width * size.scale, height: size.height }}
      >
        <div
          style={{
            transform: `scale(${size.scale})`,
            transformOrigin: "top left",
          }}
        >
          <div className="poster" ref={poster} style={{ width }}>
            <div className="posterhead">
              <div className="poster-brand">
                <span className="brandmark">
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logo}
                      alt="Gönok logosu"
                      width={72}
                      height={72}
                      loading="eager"
                      decoding="sync"
                    />
                  ) : (
                    <TargetMark />
                  )}
                </span>
                <div>
                  <h1>{data.settings.clubName.toLocaleUpperCase("tr-TR")}</h1>
                  <h2>{ranking?.title ?? "HAFTALIK ATIŞ SONUÇLARI"}</h2>
                </div>
              </div>
              <div className="whitespace-nowrap">
                {ranking ? (
                  ranking.label
                ) : (
                  <>
                    {data.week.title}
                    <br />
                    {data.week.environment === "indoor"
                      ? "SALON"
                      : "AÇIK HAVA"}{" "}
                    · {data.week.maxScore} TAVAN
                  </>
                )}
              </div>
            </div>
            <div className="posterbody">
              {(["M", "F"] as const).map((gender) => (
                <div key={gender}>
                  <h2>{titles[gender]}</h2>
                  {ranking && (
                    <RankingColumn report={ranking} gender={gender} />
                  )}
                  {groups
                    .filter((group) => group.gender === gender)
                    .map(({ cat, ranks }) => (
                      <section key={cat.key}>
                        <h3>
                          {cat.label.toLocaleUpperCase("tr-TR")}
                          <span>
                            {categoryYears(cat)} ·{" "}
                            {cat.defaultTarget === "10_ring"
                              ? "10 HALKALI"
                              : "3'LÜ"}
                          </span>
                        </h3>
                        {(["recurve", "compound"] as const).map((bow) =>
                          !ranks[bow].length ? null : (
                            <div key={bow}>
                              {bow === "compound" && <h4>MAKARALI YAY</h4>}
                              <div className="posterrow poster-labels">
                                <span>S.NO</span>
                                <span>AD SOYAD</span>
                                <span>PUAN</span>
                              </div>
                              {ranks[bow].map((r) => (
                                <div className="posterrow" key={r._id}>
                                  <b>{r.rank}</b>
                                  <strong className="min-w-0 flex-1">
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
                          ),
                        )}
                      </section>
                    ))}
                </div>
              ))}
            </div>
            <footer>
              {ranking ? (
                `${ranking.count} ATIŞ`
              ) : (
                <>
                  {entries.length} KATILIM
                  {pbCount > 0 && ` · ${pbCount} YENİ REKOR`}
                </>
              )}
              <span>
                {data.settings.clubName} · {ranking?.label ?? data.week.title}
              </span>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}

function RankingColumn({
  report,
  gender,
}: {
  report: Standings;
  gender: keyof typeof titles;
}) {
  return report.groups
    .filter((g) => g.gender === gender)
    .map((g) => (
      <section key={g.key}>
        <h3>
          {g.category.toLocaleUpperCase("tr-TR")} · {g.heading}
          <span>
            {g.target} · {g.environment}
          </span>
        </h3>
        <h4>{g.bow.toLocaleUpperCase("tr-TR")}</h4>
        <div className="posterrow poster-labels ranking-row">
          {report.headers.map((header) => (
            <span key={header}>{header}</span>
          ))}
        </div>
        {g.rows.map((r) => (
          <div key={r.id} className="posterrow ranking-row">
            <b>{r.rank}.</b>
            <div>
              <strong>{r.fullName.toLocaleUpperCase("tr-TR")}</strong>
              {r.solo && <small> (Tek sporcu)</small>}
              {r.badge && (
                <span
                  className={
                    r.badge === "LİDER" ? "target-badge" : "medal-badge"
                  }
                >
                  {r.badge === "AYIN 1.Sİ" && (
                    <Medal size={13} aria-hidden="true" />
                  )}
                  {r.badge}
                </span>
              )}
            </div>
            <b>{r.attempts}</b>
            {report.all ? (
              <>
                <b>{r.average.toFixed(1)}</b>
                <b>{r.best}</b>
              </>
            ) : (
              <b>{r.total}</b>
            )}
          </div>
        ))}
      </section>
    ));
}
