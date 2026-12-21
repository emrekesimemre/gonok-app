import assert from "node:assert/strict";
import { defaultCategories, resolveCategory } from "../src/lib/categories";
import {
  rankByBow,
  compareHistory,
  shouldReplaceScore,
} from "../src/lib/ranking";
import { csvCell } from "../src/lib/csv";
import { cleanBowName } from "../src/lib/bulkImport";
assert.equal(
  resolveCategory(
    { birthYear: 2019, manualCategoryKey: null },
    defaultCategories,
  )?.key,
  "minik",
);
assert.equal(
  resolveCategory(
    { birthYear: 2019, manualCategoryKey: "genc" },
    defaultCategories,
  )?.key,
  "genc",
);
const rows = ["Ümit", "Şule", "Ömer", "İpek", "Çetin"].map((fullName) => ({
  fullName,
  score: 100,
  bowType: "recurve" as const,
}));
const ranks = rankByBow([
  ...rows,
  { fullName: "Ali", score: 90, bowType: "compound" },
]);
assert.deepEqual(
  ranks.recurve.map((x) => x.fullName),
  ["Çetin", "İpek", "Ömer", "Şule", "Ümit"],
);
assert.equal(ranks.compound[0].rank, 1);
assert.deepEqual(
  rankByBow([
    { fullName: "A", score: 10, bowType: "recurve" },
    { fullName: "B", score: 10, bowType: "recurve" },
    { fullName: "C", score: 9, bowType: "recurve" },
  ]).recurve.map((x) => x.rank),
  [1, 1, 3],
);
assert.deepEqual(
  compareHistory({ score: 10, targetType: "a", environment: "i" }, []),
  { difference: null, pb: false },
);
assert.equal(
  compareHistory({ score: 10, targetType: "a", environment: "i" }, [
    { score: 9, targetType: "a", environment: "i" },
    { score: 100, targetType: "b", environment: "i" },
  ]).pb,
  true,
);
assert.equal(shouldReplaceScore(10, 9, "keep_highest"), false);
assert.equal(csvCell("=1"), '"\'=1"');
assert.deepEqual(cleanBowName("Ali (MAKARALI YAY)"), {
  name: "Ali",
  compound: true,
});
console.log("Alan kuralları testleri başarılı.");

import {
  dateInWeek,
  scoreSchema,
  settingsSchema,
  categoryChecks,
} from "../src/lib/validation";
import {
  duplicateFlags,
  normalizeName,
  exactKey,
  similarityKey,
  similarNames,
} from "../src/lib/bulkImport";
import { saveScore } from "../src/lib/scoreWrite";
import { ObjectId, type Collection, type Document } from "mongodb";
import { aggregate } from "mingo";
import test from "node:test";

test("Takvim ve hafta sınırları", () => {
  const week = { startDate: "2026-12-14", endDate: "2026-12-20" };
  const score = {
    weekKey: "2026-W51",
    studentId: "1",
    status: "present",
    score: 0,
    targetType: "10_ring",
  };
  assert.equal(
    scoreSchema.safeParse({ ...score, shotDate: "2026-02-31" }).success,
    false,
  );
  assert.ok(
    scoreSchema.safeParse({ ...score, shotDate: "2026-12-14" }).success,
  );
  for (const date of ["2026-12-13", "2026-12-21"])
    assert.equal(dateInWeek(date, week), false);
  for (const date of [null, week.startDate, week.endDate])
    assert.ok(dateInWeek(date, week));
});
test("Kategori çakışması, tekrarlı anahtar, ters aralık ve boş yıl", () => {
  const settings = {
    clubName: "Gönok",
    defaultEnvironment: "indoor",
    maxScore: 300,
    duplicateScorePolicy: "overwrite",
    categories: defaultCategories,
  };
  assert.ok(settingsSchema.safeParse(settings).success);
  for (const patch of [
    { minBirthYear: 2017 },
    { maxBirthYear: 2017 },
    { minBirthYear: null },
    { maxBirthYear: null },
    { key: "minik" },
  ]) {
    const categories = defaultCategories.map((c) =>
      c.key === "kucuk" ? { ...c, ...patch } : c,
    );
    assert.equal(
      settingsSchema.safeParse({ ...settings, categories }).success,
      false,
    );
  }
  assert.deepEqual(
    categoryChecks(
      defaultCategories.map((c) =>
        c.key === "kucuk" ? { ...c, minBirthYear: 2016 } : c,
      ),
    ).warnings,
    ["2015 yılı hiçbir kategoriye düşmüyor."],
  );
});
test("İçe aktarmada mevcut ve dosya içi tekrarlar", () => {
  const row = { fullName: "İpek Şen", birthYear: 2015 };
  const other = { ...row, birthYear: 2016 };
  assert.deepEqual(
    duplicateFlags([row], [{ ...row, fullName: " ipek   şen " }, other, other]),
    [true, false, true],
  );
});
test("Atomik puan işlemi, sıfır puan ve onay", async () => {
  const filter = { studentId: new ObjectId(), weekId: new ObjectId() };
  let stored: Document = { ...filter };
  const scores = {
    findOneAndUpdate: async (_: unknown, pipeline: Document[]) => {
      [stored] = aggregate([stored], pipeline);
      return stored;
    },
  } as unknown as Collection;
  const write = (
    score: number | null,
    policy: "keep_highest" | "overwrite" = "keep_highest",
    confirmed = false,
  ) =>
    saveScore(
      scores,
      filter,
      {
        score,
        status: score === null ? "absent" : "present",
        shotDate: null,
        targetType: "10_ring",
        categorySnapshot: "minik",
        bowTypeSnapshot: "recurve",
      },
      policy,
      confirmed,
    );
  for (const [next, expected, kept] of [
    [null, null, false],
    [0, 0, false],
    [0, 0, true],
    [10, 10, false],
    [280, 280, false],
    [250, 280, true],
    [280, 280, true],
    [null, 280, true],
  ] as const) {
    const result = await write(next);
    assert.equal(result.score.score, expected);
    assert.equal(result.keptExisting, kept);
  }
  assert.equal((await write(5, "overwrite")).keptExisting, true);
  assert.equal((await write(null, "overwrite", true)).score.status, "absent");
});

import { studentSchema } from "../src/lib/validation";
test("Ad soyad yazımını korur, boşlukları temizler ve Türkçe eşleştirir", () => {
  const row = studentSchema.parse({
    fullName: "  İpek   IŞIK  ",
    birthYear: 2015,
    gender: "F",
    bowType: "recurve",
  });
  assert.equal(row.fullName, "İpek IŞIK");
  assert.equal(normalizeName(row.fullName), "ipek ışık");
  const other = { fullName: " ipek  ışık ", birthYear: "2015" };
  assert.equal(exactKey(row), exactKey(other));
  assert.deepEqual(
    duplicateFlags([row], [other, { ...other, birthYear: 2016 }]),
    [true, false],
  );
  assert.deepEqual(similarNames([row], [other]), [undefined]);
});
test("Türkçe ve ASCII yazım farkı aynı yılda uyarır, kaydı engellemez", () => {
  const row = { fullName: "Gülsüm Çığ Öztürk Yılmaz", birthYear: 2016 };
  const other = { fullName: "gulsum cig ozturk yilmaz", birthYear: 2016 };
  assert.notEqual(exactKey(row), exactKey(other));
  assert.equal(similarityKey(row), similarityKey(other));
  assert.deepEqual(duplicateFlags([row], [other]), [false]);
  assert.deepEqual(
    similarNames([row], [other, { ...other, birthYear: 2017 }]),
    [row.fullName, undefined],
  );
  assert.deepEqual(similarNames([], [row, other]), [
    other.fullName,
    row.fullName,
  ]);
});

import { weeklyComparison, type Week, type Score } from "../src/lib/report";

test("Haftalık fark son eşleşen atışı, rekor tüm eşleşen geçmişi kullanır", () => {
  const week: Week = {
    _id: "51",
    weekKey: "2026-W51",
    startDate: "2026-12-14",
    endDate: "2026-12-20",
    environment: "indoor",
    closed: false,
    title: "Aralık",
    maxScore: 300,
  };
  const weeks = [
    week,
    ...[
      "2026-12-07",
      "2026-11-30",
      "2026-11-23",
      "2026-11-16",
      "2026-11-09",
    ].map((startDate, i) => ({
      ...week,
      startDate,
      _id: String(50 - i),
      weekKey: "2026-W" + (50 - i),
      environment: i === 1 ? "outdoor" : "indoor",
    })),
  ];
  const row: Score = {
    studentId: "a",
    weekId: "51",
    status: "present",
    score: 290,
    targetType: "10_ring",
    shotDate: null,
    categorySnapshot: "minik",
    bowTypeSnapshot: "recurve",
  };
  const compare = weeklyComparison({
    week,
    weeks,
    scores: [
      row,
      { ...row, weekId: "46", score: 260 },
      { ...row, weekId: "47", score: 240 },
      { ...row, weekId: "48", score: 0, targetType: "3_spot" },
      { ...row, weekId: "49", score: 300 },
      { ...row, weekId: "50", status: "absent", score: null },
    ],
  });
  const result = compare("a", "10_ring", 250);
  assert.equal(result.previous?.weekKey, "2026-W47");
  assert.equal(result.difference, 10);
  assert.equal(result.pb, false);
  assert.equal(compare("a", "10_ring", 235).difference, -5);
  assert.equal(compare("a", "10_ring", 261).pb, true);
  assert.equal(compare("a", "3_spot", 0).difference, 0);
  assert.equal(compare("b", "10_ring", 200).difference, null);
});
import { reportGender } from "../src/lib/report";

test("Poster ve Excel cinsiyet etiketleri kategoriye göre eşleşir", () => {
  for (const { key } of defaultCategories) {
    assert.deepEqual(reportGender("M", key), {
      label: "Erkek",
      heading: "ERKEKLER",
    });
    assert.deepEqual(
      reportGender("F", key),
      key === "genc"
        ? { label: "Kadın", heading: "KADINLAR" }
        : { label: "Kız", heading: "KIZLAR" },
    );
  }
});

import { monthlyWins, standings, standingsIndex } from "../src/lib/standings";
import { weekFor } from "../src/lib/dates";
import { standingsWorkbook } from "../src/lib/excel";
import { Workbook } from "exceljs";

function shot(
  studentId: string,
  weekId: string,
  score: number | null,
  overrides: Partial<Score> = {},
): Score {
  return {
    studentId,
    weekId,
    score,
    status: "present",
    shotDate: null,
    targetType: "10_ring",
    categorySnapshot: "minik",
    bowTypeSnapshot: "recurve",
    ...overrides,
  };
}
function sample(scores: Score[]): Parameters<typeof standingsIndex>[0] {
  return {
    settings: {
      clubName: "Gönok",
      categories: defaultCategories,
      defaultEnvironment: "indoor",
      maxScore: 300,
      duplicateScorePolicy: "overwrite",
    },
    students: ["a", "b", "c"].map((_id) => ({
      _id,
      fullName: _id,
      gender: "F",
      birthYear: 2017,
      active: true,
      manualCategoryKey: null,
      bowType: "recurve",
    })),
    weeks: [
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
      "2027-01-04",
    ].map((date, i) => ({
      ...weekFor(date),
      _id: String(i),
      closed: false,
      maxScore: 300,
      environment: i === 5 ? "outdoor" : "indoor",
    })),
    scores,
  };
}

test("Aylık toplam önceliklidir, sıfır sayılır, devamsızlık ve boş puan sayılmaz", () => {
  const index = standingsIndex(
    sample([
      shot("a", "1", 150),
      shot("a", "2", 150),
      shot("a", "3", 0),
      shot("a", "4", null, { status: "absent" }),
      shot("b", "1", 290),
      shot("b", "2", null),
    ]),
  );
  const report = standings(index, "2026-12");
  assert.deepEqual(report.headers, ["S.NO", "AD SOYAD", "ATIŞ", "TOPLAM"]);
  assert.deepEqual(
    report.groups[0].rows.map((r) => [r.id, r.total, r.count, r.average]),
    [
      ["a", 300, 3, 100],
      ["b", 290, 1, 290],
    ],
  );
  assert.equal(standings(index, "all").groups[0].rows[0].id, "b");
});

test("ATIŞ paydası yalnız puan girilmiş farklı haftaları sayar", () => {
  const scores = [
    shot("a", "1", 100),
    shot("a", "2", 100),
    shot("a", "3", 100),
    shot("b", "3", 0),
    shot("b", "4", 0),
  ];
  const attempts = () =>
    standings(standingsIndex(sample(scores)), "2026-12").groups[0].rows[0]
      .attempts;
  assert.equal(attempts(), "3/4");
  scores.push(shot("a", "0", 100, { shotDate: "2026-12-01" }));
  assert.equal(attempts(), "4/5");
});

test("Ay sınırında atış tarihi öncelikli, tarihsiz kayıt hafta başlangıcına aittir", () => {
  const index = standingsIndex(
    sample([
      shot("a", "0", 99, { shotDate: "2026-12-02" }),
      shot("b", "0", 90),
    ]),
  );
  assert.equal(standings(index, "2026-11").groups[0].rows[0].id, "b");
  assert.equal(standings(index, "2026-12").groups[0].rows[0].id, "a");
  assert.equal(standings(index, "all").count, 2);
  assert.equal(standings(index, "2026-11").count, 1);
  assert.equal(standings(index, "2026-12").count, 1);
});

test("Yaylar ayrı sıralanır, tek sporcu her alt grupta birincidir", () => {
  const index = standingsIndex(
    sample([
      shot("a", "1", 100),
      shot("b", "1", 200, { bowTypeSnapshot: "compound" }),
    ]),
  );
  const { groups } = standings(index, "2026-12");
  assert.deepEqual(groups.map((g) => g.bow).sort(), [
    "Klasik Yay",
    "Makaralı Yay",
  ]);
  assert.ok(
    groups.every(
      (g) => g.rows.length === 1 && g.rows[0].solo && g.rows[0].rank === 1,
    ),
  );
});

test("Tüm zamanlar hedef ve ortamı ayırır, atış ortalamasını ve en iyiyi gösterir", () => {
  const index = standingsIndex(
    sample([
      shot("a", "1", 100),
      shot("a", "2", 0),
      shot("a", "3", null, { status: "absent" }),
      shot("a", "4", 200, { targetType: "3_spot" }),
      shot("a", "5", 250),
    ]),
  );
  const report = standings(index, "all");
  assert.deepEqual(report.headers, [
    "S.NO",
    "AD SOYAD",
    "ATIŞ",
    "ORT.",
    "EN İYİ",
  ]);
  assert.deepEqual(
    Object.fromEntries(
      report.groups.map((g) => [g.target + g.environment, g.rows[0].average]),
    ),
    { "10HSalon": 50, "3'lüSalon": 200, "10HAçık Hava": 250 },
  );
  assert.ok(report.groups.every((g) => !g.rows[0].badge));
});

test("Yalnız tamamlanmış ay birinciliği madalya ve profil sayacına girer", () => {
  const source = sample([shot("a", "0", 150), shot("a", "1", 100)]);
  const index = standingsIndex(source);
  const badge = (month: string) =>
    standings(index, month, "2026-12").groups[0].rows[0].badge;
  assert.equal(badge("2026-11"), "AYIN 1.Sİ");
  assert.equal(badge("2026-12"), "LİDER");
  assert.equal(monthlyWins(source, "a", "2026-12"), 1);
});

test("Eşit toplamda ortalama, eşit ortalamada katılım ve en iyi puan sıralamayı belirler", () => {
  const index = standingsIndex(
    sample([
      shot("a", "1", 100),
      shot("a", "2", 100),
      shot("b", "1", 200),
      shot("c", "1", 110),
      shot("c", "2", 90),
    ]),
  );
  assert.deepEqual(
    standings(index, "2026-12").groups[0].rows.map((r) => r.id),
    ["b", "c", "a"],
  );
  const tied = standingsIndex(
    sample([shot("a", "1", 100), shot("b", "1", 90), shot("b", "2", 110)]),
  );
  assert.equal(standings(tied, "all").groups[0].rows[0].id, "b");
});

test("Excel formül benzeri adı metin, ortalamayı sayı olarak saklar", async () => {
  const data = sample([shot("a", "1", 100), shot("a", "2", 101)]);
  data.students[0].fullName = "=1+2";
  for (const period of ["2026-12", "all"]) {
    const workbook = new Workbook();
    const bytes = await standingsWorkbook(
      standings(standingsIndex(data), period),
    );
    await workbook.xlsx.load(bytes.buffer);
    const sheet = workbook.worksheets[0];
    assert.equal(sheet.getCell("B3").formula, undefined);
    assert.match(sheet.getCell("B3").text, /^=1\+2/);
    assert.equal(sheet.getCell("D3").value, period === "all" ? 100.5 : 201);
  }
});
