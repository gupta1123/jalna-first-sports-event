const ROOT = "/api/carnival/v1";
const statuses = {
  free: "Free", not_required: "Free", paid: "Paid", pending: "Pending", processing: "Processing",
  failed: "Failed", refunded: "Refunded", demo_unverified: "Unverified",
};

export class DashboardError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Do not turn a missing number into a plausible zero, especially for money.
function count(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("Invalid KPI");
  return n;
}

function summary({ registrations }, { payment }) {
  return {
    All: count(registrations.total),
    active: count(registrations.active),
    Total: count(payment.byStatus.paid) + count(payment.free),
    Failed: count(payment.byStatus.failed),
    Processing: count(payment.byStatus.processing),
    Refunded: count(payment.byStatus.refunded),
    Paid: count(payment.byStatus.paid),
    Pending: count(payment.byStatus.pending),
    Free: count(payment.free),
    due: count(payment.due),
    duePaise: count(payment.duePaise),
    capturedLivePaise: count(payment.capturedLivePaise),
    capturedTestPaise: count(payment.capturedTestPaise),
    refundRecordedPaise: count(payment.refundRecordedPaise),
    refundNeeded: count(payment.refundNeeded),
  };
}

// Responses may have different ordering. Join on sport and full event key,
// never on a category label shared by multiple sports.
export function paymentReport(registrationKpi, paymentKpi) {
  const asOf = Math.min(Date.parse(registrationKpi.asOf), Date.parse(paymentKpi.asOf));
  const bySport = registrationKpi.bySport.map(sport => {
    const paidSport = paymentKpi.bySport.find(s => s.name === sport.name);
    const byCategory = [];
    for (const category of sport.byCategory) {
      const payment = paidSport.byCategory.find(c => c.event === category.event);
      // The picker excludes archived events. Keep the backend's sport and overall totals intact.
      if (category.archived === true || payment?.archived === true) continue;
      byCategory.push({
        event: category.event,
        name: category.name,
        ...summary(category, payment),
      });
    }
    return { name: sport.name, ...summary(sport, paidSport), byCategory };
  });
  return {
    asOf: new Date(asOf).toISOString(),
    overall: summary(registrationKpi.overall, paymentKpi.overall),
    bySport,
  };
}

const text = (...values) => values.find(v => typeof v === "string" && v.trim())?.trim() || "";

// Staff need the cause, without customer instructions or raw gateway messages.
function failureReason(attempt) {
  const code = text(attempt?.errorReason).toLowerCase().replace(/[_-]+/g, " ");
  const description = text(attempt?.errorDescription).toLowerCase();
  for (const reason of [code, description]) {
    if (/timed? out|timeout|took too long/.test(reason)) {
      if (/upi app (?:took too long|timed out|did not respond)/.test(description)) {
        return "The UPI app did not respond in time.";
      }
      return text(attempt?.method).toLowerCase() === "upi" ? "The UPI payment timed out." : "The payment timed out.";
    }
    if (/insufficient (?:funds|balance)|not enough (?:funds|balance)/.test(reason)) return "The account had insufficient funds.";
    if (/incorrect upi pin|invalid upi pin|wrong upi pin/.test(reason)) return "The UPI PIN was incorrect.";
    if (/invalid (?:upi id|vpa)/.test(reason)) return "The UPI ID was invalid.";
    if (/bank (?:was |is |server )?(?:unavailable|down|offline)/.test(reason)) return "The bank was unavailable.";
    if (/declined by (?:the |your |issuing )?bank|bank (?:declined|rejected)/.test(reason)) return "The bank declined the payment.";
    if (/cancelled|canceled/.test(reason)) return "The payment was cancelled.";
    if (/limit (?:was )?exceeded|exceeded (?:the )?(?:payment|transaction) limit/.test(reason)) return "The payment exceeded the allowed limit.";
    if (/card expired|expired card|card has expired/.test(reason)) return "The card had expired.";
    if (/network error|network failure/.test(reason)) return "A network error interrupted the payment.";
  }
  return "No specific reason was provided.";
}

// Only project display fields. Never forward contact data, payment IDs or raw attempts.
export function registrationRows(workspace) {
  return workspace.registrations.map(entry => {
    const id = text(entry.id, entry.registrationId, entry._id);
    const [sport, category] = text(entry.event).split("|");
    if (!id || !sport || !category) throw new Error("Missing registration key");
    const players = entry.players ?? entry.athletes;
    const first = Array.isArray(players) ? players[0] : null;
    const player = [text(first?.first, first?.firstName), text(first?.last, first?.lastName)].filter(Boolean).join(" ");
    const name = text(entry.name, entry.teamName, player) || "Unnamed entry";
    const team = text(entry.teamName, first?.clubTeam, first?.team);
    const state = text(entry.registrationStatus, entry.status);
    const closed = entry.reviewStatus === "rejected" ? "rejected" :
      ["withdrawn", "cancelled", "rejected", "expired"].includes(state) ? state : "";
    const status = Object.hasOwn(statuses, entry.paymentStatus) ? statuses[entry.paymentStatus] : "Unknown";
    return {
      ...(status === "Failed" ? { failureReason: failureReason(entry.lastAttempt) } : {}),
      id, name, team: team === name ? "" : team, sport, category, status,
      // Entry fees are in rupees. Only KPI amount fields are in paise.
      fee: Number.isFinite(entry.fee) && entry.fee >= 0 ? entry.fee : null,
      closed,
      test: entry.paymentInfo?.test === true,
      refundNeeded: entry.paymentInfo?.refundNeeded === true,
    };
  });
}

export function createReportReader({ origin = "https://jalnafirst-d1c348495722.herokuapp.com", email, password }) {
  let token;
  let signingIn;
  const loading = new Map();

  async function login() {
    if (!email || !password) throw new DashboardError(503, "Configure the dashboard account on the server.");
    const response = await fetch(new URL("/api/auth/login", origin), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }), redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 401 || response.status === 403) {
      throw new DashboardError(401, "My Jalna declined the dashboard sign-in.");
    }
    if (!response.ok) throw new Error("Login unavailable");
    const data = await response.json();
    if (typeof data.token !== "string" || !data.token) throw new DashboardError(401, "Sign-in failed.");
    if (data.user?.role && !["admin", "superadmin", "owner"].includes(data.user.role)) {
      throw new DashboardError(403, "The dashboard account needs organizer access.");
    }
    return data.token;
  }

  async function read(path, retry = true) {
    if (!token) {
      signingIn ??= login().finally(() => { signingIn = undefined; });
      token = await signingIn;
    }
    const used = token;
    const response = await fetch(new URL(ROOT + path, origin), {
      headers: { Authorization: "Bearer " + used },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401) {
      if (used === token) token = undefined;
      if (retry) return read(path, false);
      throw new DashboardError(401, "My Jalna could not renew the dashboard session.");
    }
    if (response.status === 403) throw new DashboardError(403, "The dashboard account needs organizer access.");
    if (!response.ok) throw new Error("Carnival service unavailable");
    return response.json();
  }

  // Category search and global sorting require the full sport/status selection.
  // Fetch remaining pages in small batches and discard contact data immediately.
  async function entries(params) {
    async function fetchPage(page) {
      const query = new URLSearchParams(params);
      query.set("page", page);
      query.set("limit", 50);
      const data = await read("/kpi/payments/entries?" + query);
      if (data.page !== page || !Array.isArray(data.entries)) throw new Error("Invalid payment page");
      return {
        total: count(data.total), pages: count(data.pages),
        rows: registrationRows({ registrations: data.entries }),
      };
    }
    const { total, pages, rows } = await fetchPage(1);
    if (pages > Math.max(1, total)) throw new Error("Invalid page count");
    for (let page = 2; page <= pages; page += 4) {
      const batch = await Promise.all(Array.from({ length: Math.min(4, pages - page + 1) },
        (_, index) => fetchPage(page + index)));
      for (const part of batch) {
        if (part.total !== total || part.pages !== pages) throw new Error("Payment pages changed");
        rows.push(...part.rows);
      }
    }
    if (rows.length !== total || new Set(rows.map(row => row.id)).size !== total) {
      throw new Error("Incomplete payment pages");
    }
    return { rows, total };
  }

  // Registrant pages count accounts. Each account may own several entries.
  async function registrants(sport) {
    const contacts = new Map();
    const person = p => ({ name: text(p.name), mobile: text(p.mobile) });
    let total;
    let seen = 0;
    for (let page = 1; ; page++) {
      const params = new URLSearchParams({ page, limit: 200 });
      if (sport) params.set("sport", sport);
      const data = await read("/registrants?" + params);
      total ??= count(data.totalAccounts);
      if (data.page !== page || data.totalAccounts !== total || !Array.isArray(data.accounts)) {
        throw new Error("Invalid registrants page");
      }
      for (const account of data.accounts) {
        const creator = person(account);
        for (const registration of account.registrations) {
          const id = text(registration.id);
          if (!id || contacts.has(id)) throw new Error("Ambiguous registration");
          contacts.set(id, { creator, athletes: (registration.athletes ?? []).map(person) });
        }
      }
      seen += data.accounts.length;
      if (seen === total) return contacts;
      if (!data.accounts.length || seen > total || page >= data.pages) throw new Error("Incomplete registrants");
    }
  }

  async function load({ status, sport, includeContacts }) {
    const params = new URLSearchParams();
    if (status !== "All") params.set("paymentStatus", status.toLowerCase());
    if (sport) params.set("sport", sport);
    // The unfiltered breakdown keeps the other cards and sport options available.
    const payments = read("/kpi/payments");
    const [registrations, breakdown, filtered, list, contacts] = await Promise.all([
      read("/kpi/registrations?days=1"), payments,
      params.size ? read("/kpi/payments?" + params) : payments,
      entries(params).catch(error => {
        if (error instanceof DashboardError) throw error;
        return null;
      }),
      includeContacts ? registrants(sport).catch(() => null) : null,
    ]);
    const report = paymentReport(registrations, breakdown);
    report.asOf = new Date(Math.min(Date.parse(report.asOf), Date.parse(filtered.asOf))).toISOString();
    // Use the selected KPI buckets. The entries API also supplies an exact total
    // for the selected sport/status, but has no per-category total field.
    for (const group of filtered.bySport) {
      const target = report.bySport.find(item => item.name === group.name);
      if (!target) continue;
      target[status] = selectedCount(group, status, target);
      for (const item of group.byCategory) {
        const choice = target.byCategory.find(c => c.event === item.event);
        if (choice) choice[status] = selectedCount(item, status, choice);
      }
    }
    const scope = sport ? report.bySport.find(item => item.name === sport) : report.overall;
    if (!scope) throw new DashboardError(400, "Unknown sport.");
    scope[status] = selectedCount(filtered.overall, status, scope);
    if (list && (status === "Total" || status === "All")) scope[status] = list.total;
    if (includeContacts) {
      report.includeContacts = true;
      report.contactsUnavailable = !contacts;
      for (const row of list?.rows ?? []) {
        const details = contacts?.get(row.id);
        if (details) Object.assign(row, details);
        else report.contactsUnavailable = true;
      }
    }
    return { ...report, registrations: list?.rows ?? null };
  }

  // Share only concurrent reads for the same upstream filters.
  return async (body = "", { includeContacts = false } = {}) => {
    const params = new URLSearchParams(body);
    const status = params.get("paymentStatus") ?? "total";
    const sport = params.get("sport") ?? "";
    const category = params.get("category") ?? "";
    const query = params.get("query") ?? "";
    if (!["total", "paid", "free", "pending", "processing", "failed", "refunded", "all"].includes(status) ||
        sport.length > 180 || category.length > 400 || query.length > 300) {
      throw new DashboardError(400, "Invalid payment filters.");
    }
    const key = JSON.stringify([status, sport, includeContacts]);
    const filters = { status: status[0].toUpperCase() + status.slice(1), sport, category, query, includeContacts };
    if (!loading.has(key)) loading.set(key, load(filters).finally(() => loading.delete(key)));
    const report = await loading.get(key);
    const { visible, summary, categories, mismatch } = filterRows(report, filters);
    return { ...report, summary, categories, mismatch, registrations: report.registrations ? visible : null };
  };
}

function selectedCount({ payment }, status, fallback) {
  if (status === "All") return fallback.All;
  if (status === "Total") return count(payment.byStatus.paid) + count(payment.free);
  if (status === "Free") return count(payment.free);
  return count(payment.byStatus[status.toLowerCase()]);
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
  const matching = scope.filter(row =>
    status === "All" || (status === "Total" ? ["Paid", "Free"].includes(row.status) : row.status === status)
  );
  const visible = matching.filter(row => {
    if (!term || [row.id, row.name, row.team].some(value => value.toLowerCase().includes(term))) return true;
    return row.creator && [row.creator, ...row.athletes].some(person =>
      person.name.toLowerCase().includes(term) || person.mobile.includes(term));
  });
  return {
    visible, summary, categories,
    mismatch: matching.length !== summary[status],
  };
}
