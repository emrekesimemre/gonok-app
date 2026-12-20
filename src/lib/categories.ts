export type Category = { key: string; label: string; minBirthYear: number | null; maxBirthYear: number | null; defaultTarget: '10_ring' | '3_spot'; order: number };
export const defaultCategories: Category[] = [
  { key: 'minik', label: 'Minikler', minBirthYear: 2017, maxBirthYear: null, defaultTarget: '10_ring', order: 1 },
  { key: 'kucuk', label: 'Küçükler', minBirthYear: 2015, maxBirthYear: 2016, defaultTarget: '10_ring', order: 2 },
  { key: 'yildiz', label: 'Yıldızlar', minBirthYear: 2013, maxBirthYear: 2014, defaultTarget: '10_ring', order: 3 },
  { key: 'genc', label: 'Gençler / Büyükler', minBirthYear: null, maxBirthYear: 2012, defaultTarget: '3_spot', order: 4 },
];
export function resolveCategory(student: { birthYear: number; manualCategoryKey: string | null }, categories: Category[]): Category | undefined {
  return categories.find(c => c.key === student.manualCategoryKey) ?? categories.find(c => (c.minBirthYear === null || student.birthYear >= c.minBirthYear) && (c.maxBirthYear === null || student.birthYear <= c.maxBirthYear));
}
