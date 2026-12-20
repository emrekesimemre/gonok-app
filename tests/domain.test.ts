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
