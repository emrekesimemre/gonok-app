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
  for (const { cat, gender, ranks } of reportGroups(data)) {
    for (const r of [...ranks.recurve, ...ranks.compound]) {
      // ExcelJS stores primitive strings as text, including names starting with =, +, - or @.
      const row = sheet.addRow([
        String(cat.label),
        gender === "M" ? "Erkek" : "Kız",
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
