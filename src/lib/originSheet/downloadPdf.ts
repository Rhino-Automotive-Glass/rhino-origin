import { jsPDF } from "jspdf";
import type { OriginSheet } from "@/types/originSheet";
import { sheetSummarySections } from "./summary";

export function downloadSheetPdf(sheet: OriginSheet) {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  doc.setProperties({ title: "Hoja de Origen", creator: "Rhino Origin" });

  const margin = 17;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const bottom = doc.internal.pageSize.getHeight() - 19;
  const lineHeight = 5;
  let y = 0;

  function header() {
    doc.setTextColor("#334155");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("RHINO ORIGIN", margin, 17);
    doc.setFontSize(20);
    doc.text("Hoja de Origen", margin, 28);
    doc.setDrawColor("#cbd5e1");
    doc.line(margin, 33, margin + width, 33);
    y = 42;
  }

  function reserve(height: number) {
    if (y + height <= bottom) return;
    doc.addPage();
    header();
  }

  header();
  for (const { title, lines } of sheetSummarySections(sheet)) {
    if (title) {
      reserve(lineHeight * 2);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor("#0f172a");
      doc.text(title, margin, y);
      y += lineHeight;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor("#334155");
    for (const text of lines) {
      for (const line of doc.splitTextToSize(text, width) as string[]) {
        reserve(lineHeight);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.text(line, margin, y);
        y += lineHeight;
      }
    }
    y += 3;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(9);
    doc.setTextColor("#475569");
    doc.text(`Página ${page} de ${pages}`, margin + width, bottom + 9, { align: "right" });
  }

  const name = (sheet.InformacionOrigen.rhinoCode || sheet.id)
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .slice(0, 80);
  doc.save(`hoja-de-origen-${name || "rhino"}.pdf`);
}
