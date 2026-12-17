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

export function paymentNotes(summary) {
  const notes = [];
  if (summary.capturedTestPaise) notes.push(fromPaise(summary.capturedTestPaise) + " captured in test mode");
  if (summary.refundNeeded) notes.push(number(summary.refundNeeded) + " awaiting refund");
  if (summary.refundRecordedPaise) notes.push(fromPaise(summary.refundRecordedPaise) + " refunded");
  return notes.join(" · ");
}
