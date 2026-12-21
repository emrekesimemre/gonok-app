import { Workbook } from "exceljs";
import { reportGroups, type Data } from "./report";

export async function resultsWorkbook(data: Data) {
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Sonuçlar", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const headers = [
    "Kategori",
    "Cinsiyet",
    "Yay Tipi",
    "S.NO",
    "Ad Soyad",
    "Doğum Yılı",
    "Hedef",
    "Puan",
    "Önceki Fark",
    "Kişisel Rekor",
    "Atış Tarihi",
  ];
  const widths = [26, 14, 18, 9, 34, 15, 16, 10, 16, 19, 17];
  sheet.columns = headers.map((header, i) => ({ header, width: widths[i] }));
  sheet.autoFilter = "A1:K1";
  const header = sheet.getRow(1);
  header.height = 26;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0E1D73" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });
  for (const { cat, label, ranks } of reportGroups(data)) {
    for (const r of [...ranks.recurve, ...ranks.compound]) {
      // ExcelJS stores primitive strings as text, including names starting with =, +, - or @.
      const row = sheet.addRow([
        String(cat.label),
        label,
        r.bowType === "compound" ? "Makaralı yay" : "Klasik yay",
        r.rank,
        String(r.fullName),
        r.birthYear,
        r.targetType === "10_ring" ? "10 Halkalı" : "3'lü",
        r.score,
        r.comparison.difference,
        r.comparison.pb ? "Evet" : "",
        r.shotDate,
      ]);
      row.height = 21;
      row.getCell(8).font = { bold: true };
      row.getCell(9).numFmt = '"+ "0;"-"0;0';
    }
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export async function standingsWorkbook(
  report: import("./standings").Standings,
) {
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet(report.label, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = report.headers.map((header, i) => ({
    header,
    width: [10, 58, 14, 14, 14][i],
  }));
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0E1D73" },
    };
  });
  for (const g of report.groups) {
    const title = sheet.addRow([
      [g.category, g.heading, g.bow, g.target, g.environment].join(" · "),
    ]);
    sheet.mergeCells(title.number, 1, title.number, report.headers.length);
    title.font = { bold: true, color: { argb: "FF0E1D73" } };
    title.height = 24;
    for (const r of g.rows) {
      // Always pass a primitive string to ExcelJS, even for formula-like names.
      const name = [String(r.fullName), r.solo && "(Tek sporcu)", r.badge]
        .filter(Boolean)
        .join("  ");
      const row = sheet.addRow([
        r.rank,
        name,
        r.attempts,
        ...(report.all ? [r.average, r.best] : [r.total]),
      ]);
      if (report.all) row.getCell(4).numFmt = "0.0";
      if (r.badge === "AYIN 1.Sİ")
        row.getCell(2).font = { bold: true, color: { argb: "FF946800" } };
    }
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
