export function cleanBowName(name: string) {
  const compound = /MAKARALI/.test(name.toLocaleUpperCase("tr-TR"));
  return {
    name: name.replace(/\(?\s*makaral[ıiIİ](?:\s+yay)?\s*\)?/gi, "").trim(),
    compound,
  };
}

export const cleanName = (name: string) =>
  name.normalize("NFC").trim().replace(/\s+/g, " ");

export const normalizeName = (name: string) =>
  cleanName(name).toLocaleLowerCase("tr-TR");

type Identity = { fullName: string; birthYear: number | string };
export function exactKey(row: Identity) {
  return JSON.stringify([normalizeName(row.fullName), Number(row.birthYear)]);
}

export function similarityKey(row: Identity) {
  return exactKey(row)
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function duplicateFlags(existing: Identity[], incoming: Identity[]) {
  const seen = new Set(existing.map(exactKey));
  return incoming.map((row) => {
    const id = exactKey(row);
    if (seen.has(id)) return true;
    seen.add(id);
    return false;
  });
}

export function similarNames(existing: Identity[], incoming: Identity[]) {
  const index = new Map<string, Map<string, string>>();
  for (const row of [...existing, ...incoming]) {
    const key = similarityKey(row);
    const group = index.get(key) ?? new Map<string, string>();
    group.set(exactKey(row), cleanName(row.fullName));
    index.set(key, group);
  }
  return incoming.map((row) => {
    const group = index.get(similarityKey(row));
    if (!group || group.size < 2) return undefined;
    const exact = exactKey(row);
    for (const [key, name] of group) if (key !== exact) return name;
  });
}
