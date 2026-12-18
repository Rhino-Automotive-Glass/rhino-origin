import { sheetSummarySections } from "@/lib/originSheet/summary";
import type { OriginSheet } from "@/types/originSheet";

interface SheetSummaryProps {
  originSheet: OriginSheet;
}

export function SheetSummary({ originSheet }: SheetSummaryProps) {
  return (
    <div className="space-y-3">
      {sheetSummarySections(originSheet).map(({ title, lines }) => (
        <div
          key={title ?? "metadata"}
          className="text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-700 rounded-lg px-4 py-3"
        >
          {title && <div className="font-medium text-gray-700 dark:text-gray-300">{title}</div>}
          <div className={title ? "mt-2 space-y-1" : "space-y-1"}>
            {lines.map((line, index) => (
              <div key={index} className="whitespace-pre-wrap">{line}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
