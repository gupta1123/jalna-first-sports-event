const currency = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export const rupees = amount => Number.isFinite(amount) ? currency.format(amount) : "—";
export const fromPaise = paise => rupees(paise / 100);
export const number = value => value.toLocaleString("en-IN");

// Empty means no registrations at all. A category with zero paid entries
// should still be easy to find when checking payments.
export function categoryGroups(categories, search, includeEmpty) {
  const terms = search.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const emptyCount = categories.filter(item => item.All === 0).length;
  const canToggle = !terms.length && emptyCount > 0 && emptyCount < categories.length;
  const groups = new Map();
  for (const item of categories) {
    if (canToggle && !includeEmpty && !item.All) continue;
    const label = item.event.toLowerCase();
    if (!terms.every(term => label.includes(term))) continue;
    const sport = item.event.split("|")[0];
    if (!groups.has(sport)) groups.set(sport, []);
    groups.get(sport).push(item);
  }
  return { groups, emptyCount, canToggle };
}

// KPI totals belong to the chosen sport or event. A name search or a status
// button filters only the list. Fees on individual entries are not receipts.
export function filterRows(report, { query = "", sport = "", category = "", status = "All" }) {
  const selected = report.bySport.find(item => item.name === sport);
  const categories = (selected ? [selected] : report.bySport).flatMap(s => s.byCategory);
  const event = categories.find(item => item.event === category);
  const summary = event ?? selected ?? report.overall;
  const term = query.trim().toLowerCase();
  const scope = (report.registrations ?? []).filter(row =>
    (!selected || selected.name === row.sport) &&
    (!event || event.event === row.sport + "|" + row.category)
  );
  const matching = scope.filter(row => status === "All" || row.status === status);
  const visible = matching.filter(row => !term ||
    [row.id, row.name, row.team].some(value => value.toLowerCase().includes(term)));
  return {
    visible, summary, categories,
    mismatch: scope.length !== summary.All || matching.length !== summary[status],
  };
}

export function paymentNotes(summary) {
  const notes = [];
  if (summary.capturedTestPaise) notes.push(fromPaise(summary.capturedTestPaise) + " captured in test mode");
  if (summary.refundNeeded) notes.push(number(summary.refundNeeded) + " awaiting refund");
  if (summary.refundRecordedPaise) notes.push(fromPaise(summary.refundRecordedPaise) + " refunded");
  return notes.join(" · ");
}
