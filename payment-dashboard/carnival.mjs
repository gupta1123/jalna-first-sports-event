const ROOT = "/api/carnival/v1";
const statuses = {
  not_required: "Free", paid: "Paid", pending: "Pending", processing: "Processing",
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

// Project the organizer read to display fields only. The KPI calls contain no names.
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
  let loading;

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

  async function read(path, action, retry = true) {
    if (!token) {
      signingIn ??= login().finally(() => { signingIn = undefined; });
      token = await signingIn;
    }
    const used = token;
    const response = await fetch(new URL(ROOT + path, origin), {
      method: action ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + used,
        ...(action && { "Content-Type": "application/json" }),
      },
      body: action ? JSON.stringify({ action }) : undefined,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 401) {
      if (used === token) token = undefined;
      if (retry) return read(path, action, false);
      throw new DashboardError(401, "My Jalna could not renew the dashboard session.");
    }
    if (response.status === 403) throw new DashboardError(403, "The dashboard account needs organizer access.");
    if (!response.ok) throw new Error("Carnival service unavailable");
    return response.json();
  }

  async function load() {
    const [registrations, payments] = await Promise.all([
      read("/kpi/registrations?days=1"),
      read("/kpi/payments"),
    ]);
    const report = paymentReport(registrations, payments);
    try {
      report.registrations = registrationRows(await read("", "adminData"));
    } catch (error) {
      if (error instanceof DashboardError) throw error;
      // The totals are still authoritative when the separate list fails.
      report.registrations = null;
    }
    return report;
  }

  // Coalesce concurrent refreshes without retaining a cache of participant records.
  return () => loading ??= load().finally(() => { loading = undefined; });
}
