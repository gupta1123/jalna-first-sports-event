import { awardNote, money, prizeRows } from "@/lib/carnival/model";
import type { CategoryRule } from "@/lib/carnival/types";

/** Cash awards for the chosen category. Shows nothing when the organizer has not listed or shown any. */
export function PrizeSummary({ category }: { category: CategoryRule }) {
  const rows = prizeRows(category);
  if (!rows.length) return null;
  return (
    <div className="space-y-1 text-sm">
      <p>
        <span className="text-muted-foreground">Prizes: </span>
        {rows.map((row, index) => (
          <span key={row.place}>
            {index > 0 ? " · " : ""}
            {row.place} <span className="font-semibold">{money(row.amount)}</span>
          </span>
        ))}
      </p>
      <p className="text-muted-foreground">{awardNote(category.entryType)}</p>
    </div>
  );
}
