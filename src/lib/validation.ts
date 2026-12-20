import { cleanName } from "./bulkImport";
import { z } from "zod";
import type { Category } from "./categories";

export const calendarDate = z.iso.date({
  error: "Geçerli bir takvim tarihi girin.",
});
export const newWeekSchema = z.object({ date: calendarDate.optional() });
export const weekUpdateSchema = z.object({
  weekKey: z.string().regex(/^\d{4}-W\d{2}$/),
  closed: z.boolean(),
});

export function categoryChecks(categories: Category[]) {
  const errors: string[] = [],
    warnings: string[] = [];
  const keys = new Set<string>();
  const sorted = [...categories].sort(
    (a, b) => (a.minBirthYear ?? -Infinity) - (b.minBirthYear ?? -Infinity),
  );
  let last: number | undefined;
  for (const c of sorted) {
    const min = c.minBirthYear ?? -Infinity,
      max = c.maxBirthYear ?? Infinity;
    if (keys.has(c.key))
      errors.push(`Kategori anahtarı tekrarlanıyor: ${c.key}.`);
    keys.add(c.key);
    if (min > max)
      errors.push(`${c.label} için ilk yıl son yıldan büyük olamaz.`);
    if (last !== undefined) {
      if (min <= last)
        errors.push(`${c.label} başka bir kategoriyle çakışıyor.`);
      else if (min > last + 1)
        warnings.push(
          `${min === last + 2 ? last + 1 + " yılı" : last + 1 + "–" + (min - 1) + " yılları"} hiçbir kategoriye düşmüyor.`,
        );
    }
    last = Math.max(last ?? -Infinity, max);
  }
  return { errors, warnings };
}

export const studentSchema = z.object({
  fullName: z.string().transform(cleanName).pipe(z.string().min(2).max(120)),
  birthYear: z.number().int().min(1900).max(2100),
  gender: z.enum(["M", "F"]),
  bowType: z.enum(["recurve", "compound"]),
  manualCategoryKey: z.string().nullable().default(null),
  active: z.boolean().default(true),
});
export const categorySchema = z.object({
  key: z.string().trim().min(1),
  label: z.string().min(1),
  minBirthYear: z.number().int().nullable(),
  maxBirthYear: z.number().int().nullable(),
  defaultTarget: z.enum(["10_ring", "3_spot"]),
  order: z.number().int(),
});
export const settingsSchema = z.object({
  clubName: z.string().trim().min(1).max(100),
  defaultEnvironment: z.enum(["indoor", "outdoor"]),
  maxScore: z.number().int().min(1).max(10000),
  duplicateScorePolicy: z.enum(["overwrite", "keep_highest"]),
  categories: z
    .array(categorySchema)
    .min(1)
    .superRefine((rows, ctx) => {
      for (const message of categoryChecks(rows).errors)
        ctx.addIssue({ code: "custom", message });
    }),
});
export const scoreSchema = z.object({
  weekKey: z.string().regex(/^\d{4}-W\d{2}$/),
  studentId: z.string(),
  score: z.number().int().nullable(),
  status: z.enum(["present", "absent"]),
  targetType: z.enum(["10_ring", "3_spot"]),
  shotDate: calendarDate.nullable(),
  confirmed: z.boolean().optional(),
});
export function dateInWeek(
  date: string | null,
  week: { startDate: string; endDate: string },
) {
  return (
    date === null ||
    (calendarDate.safeParse(date).success &&
      date >= week.startDate &&
      date <= week.endDate)
  );
}
