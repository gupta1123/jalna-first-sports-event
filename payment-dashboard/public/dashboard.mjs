import { categoryGroups, fromPaise, number, paymentNotes, rupees } from "./payments.mjs";

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const query = $("#query");
const sport = $("#sport");
const category = $("#category");
const categoryMenu = $("#category-menu");
const categorySearch = $("#category-search");
const categoryOptions = $("#category-options");
const includeEmpty = $("#include-empty");
const toggleFilters = $("#toggle-filters");
const mobileSort = $("#mobile-sort");
const records = $(".records");
const pageSize = 20;
let report;
let categoryChoices = [];
let status = "Total";
let page = 0;
let sort = "id";
let direction = -1;

function updateFilters(categories) {
  const current = sport.value;
  const options = report.bySport.map(item => new Option(item.name + " (" + number(item[status]) + ")", item.name));
  sport.replaceChildren(new Option("All sports", ""), ...options);
  if (options.some(option => option.value === current)) sport.value = current;

  categoryChoices = categories;
  const selected = categories.find(item => item.event === category.value);
  category.value = selected?.event ?? "";
  const label = sport.value ? selected?.name : selected?.event.replace("|", " · ");
  category.title = selected ? label + " (" + number(selected[status]) + ")" : "All categories";
  category.setAttribute("aria-label", "Category, " + category.title);
  category.querySelector("span").textContent = category.title;
  if (categoryMenu.matches(":popover-open")) renderCategories();
}

function categoryOption(label, value, count) {
  const option = document.createElement("button");
  option.value = value;
  option.setAttribute("aria-pressed", String(value === category.value));
  option.textContent = label + " ";
  const total = document.createElement("span");
  total.textContent = number(count);
  option.append(total);
  return option;
}

function renderCategories() {
  const search = categorySearch.value.trim();
  const { groups, emptyCount, canToggle } = categoryGroups(categoryChoices, search, includeEmpty.checked);
  $(".category-empty").hidden = !canToggle;
  $(".category-empty span").textContent = "(" + number(emptyCount) + ")";
  const list = document.createDocumentFragment();
  if (!search) {
    const scope = report.bySport.find(item => item.name === sport.value) ?? report.overall;
    list.append(categoryOption("All categories", "", scope[status]));
  }
  for (const [name, items] of groups) {
    const group = document.createElement("div");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", name);
    const heading = document.createElement("strong");
    heading.textContent = name;
    group.append(heading);
    for (const item of items) group.append(categoryOption(item.name, item.event, item[status]));
    list.append(group);
  }
  if (!list.childElementCount) {
    const empty = document.createElement("p");
    empty.setAttribute("role", "status");
    empty.textContent = "No matching categories";
    list.append(empty);
  }
  categoryOptions.replaceChildren(list);
  categoryOptions.scrollTop = 0;
}

// Popovers escape the table's clipping even when there are no matching rows.
// On phones keep the search and options above the on-screen keyboard.
function positionCategories() {
  const rect = category.getBoundingClientRect();
  const view = window.visualViewport;
  const sheet = innerWidth <= 600 || innerHeight <= 500;
  const style = categoryMenu.style;
  categoryMenu.classList.toggle("sheet", sheet);
  if (sheet) {
    style.left = "";
    style.top = "auto";
    style.bottom = Math.max(0, innerHeight - view.height - view.offsetTop) + "px";
    style.maxHeight = Math.min(480, view.height - 16, innerHeight * .75) + "px";
    return;
  }
  if (rect.bottom <= 0 || rect.top >= innerHeight) {
    categoryMenu.hidePopover();
    return;
  }
  // Leave a 6px gap at the trigger and 12px at the viewport edge.
  const above = rect.top - 18;
  const below = innerHeight - rect.bottom - 18;
  const flip = below < 384 && above > below;
  style.left = Math.min(rect.left, innerWidth - 340 - 12) + "px";
  style.top = flip ? "auto" : rect.bottom + 6 + "px";
  style.bottom = flip ? innerHeight - rect.top + 6 + "px" : "auto";
  style.maxHeight = Math.min(384, flip ? above : below) + "px";
}

categoryMenu.onbeforetoggle = event => {
  if (event.newState === "open") {
    categorySearch.value = "";
    categoryMenu.style.height = "";
    includeEmpty.checked = categoryChoices.some(item => item.event === category.value && !item.All);
    renderCategories();
    positionCategories();
  }
};
categoryMenu.ontoggle = event => {
  const open = event.newState === "open";
  category.setAttribute("aria-expanded", String(open));
  const listen = open ? "addEventListener" : "removeEventListener";
  window[listen]("scroll", positionCategories);
  window.visualViewport[listen]("resize", positionCategories);
  window.visualViewport[listen]("scroll", positionCategories);
  if (!open) return;
  if (matchMedia("(pointer: fine)").matches) categorySearch.focus({ preventScroll: true });
  categoryOptions.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
};
categorySearch.oninput = () => {
  // Keep the search field still as results shrink in an upward-opening menu.
  categoryMenu.style.height = categorySearch.value ? categoryMenu.offsetHeight + "px" : "";
  renderCategories();
};
includeEmpty.onchange = renderCategories;
categoryMenu.onfocusout = event => {
  if (event.relatedTarget && !categoryMenu.contains(event.relatedTarget) && event.relatedTarget !== category) {
    categoryMenu.hidePopover();
  }
};
categoryOptions.onclick = event => {
  const option = event.target.closest("button");
  if (!option) return;
  category.value = option.value;
  categoryMenu.hidePopover();
  category.focus({ preventScroll: true });
  applyFilters();
};
categoryMenu.onkeydown = event => {
  if (event.isComposing) return;
  if (event.key === "Enter" && event.target === categorySearch && categorySearch.value.trim()) {
    event.preventDefault();
    categoryOptions.querySelector("button")?.click();
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const options = [categorySearch, ...categoryOptions.querySelectorAll("button")];
  const index = Math.max(0, options.indexOf(event.target));
  const step = event.key === "ArrowDown" ? 1 : -1;
  options[(index + step + options.length) % options.length].focus();
};

function contactCell(tr, label, people) {
  const cell = tr.insertCell();
  cell.className = "contacts";
  const heading = document.createElement("b");
  heading.textContent = label;
  cell.append(heading);
  const list = document.createElement("div");
  cell.append(list);
  if (!people?.length) list.textContent = "Unavailable";
  for (const person of people ?? []) {
    const item = document.createElement("div");
    item.textContent = person.name || "Name not provided";
    const phone = person.mobile.replace(/[\s().-]/g, "");
    const callable = /^\+?\d{6,15}$/.test(phone);
    const number = document.createElement(callable ? "a" : "small");
    if (callable) number.href = "tel:" + phone;
    number.textContent = person.mobile || "Not provided";
    item.append(number);
    list.append(item);
  }
}

function renderEntry(row) {
  const tr = document.createElement("tr");
  for (const key of ["name", "id", "sport", "category", "fee", "status"]) {
    if (report.includeContacts && key === "fee") {
      contactCell(tr, "Athletes", row.athletes);
      contactCell(tr, "Registered by", row.creator ? [row.creator] : []);
    }
    const cell = tr.insertCell();
    cell.className = key;
    const text = document.createElement("span");
    text.textContent = key === "fee" ? rupees(row.fee) : row[key];
    if (key === "status") text.dataset.filter = row.status;
    if (key === "status" && row.status === "Failed") {
      const dropdown = document.createElement("details");
      const label = document.createElement("summary");
      label.setAttribute("aria-label", "Failed — show failure reason");
      label.append(text);
      const reason = document.createElement("p");
      reason.textContent = row.failureReason;
      dropdown.append(label, reason);
      cell.append(dropdown);
    } else {
      cell.append(text);
    }
    if (key === "status") {
      const details = [row.test && "Test", row.refundNeeded && "Refund needed", row.closed].filter(Boolean);
      if (details.length) {
        const note = document.createElement("small");
        note.textContent = details.join(" · ");
        cell.append(note);
      }
    }
    if (key === "name" && row.team) {
      const team = document.createElement("small");
      team.textContent = row.team;
      cell.append(team);
    }
  }
  return tr;
}

function render() {
  const { registrations, categories, summary, mismatch } = report;
  const visible = registrations ?? [];
  records.classList.toggle("staff", Boolean(report.includeContacts));
  for (const heading of $$(".staff-column")) heading.hidden = !report.includeContacts;
  query.placeholder = report.includeContacts ? "Name, phone, team or ID" : "Name, team or ID";
  query.setAttribute("aria-label", "Search " + query.placeholder);
  updateFilters(categories);
  const captions = {
    Total: "Paid + free",
    Paid: fromPaise(summary.capturedLivePaise) + " captured",
    Pending: "No failed attempt",
    Free: "No fee required",
  };
  const notes = [
    summary.due && fromPaise(summary.duePaise) + " due across pending and failed payments",
    paymentNotes(summary),
  ].filter(Boolean).join(" · ");
  $("#payment-notes").textContent = notes;
  $("#payment-notes").hidden = !notes;
  const warning = report.registrations === null
    ? "Registration names are unavailable. Refresh to retry."
    : mismatch ? "The registration list differs from the latest totals. Refresh to check again."
    : report.contactsUnavailable ? "Some contact details are unavailable. Refresh to retry." : "";
  $("#warning").textContent = warning;
  $("#warning").hidden = !warning;
  query.disabled = report.registrations === null;
  for (const button of $$(".totals button")) {
    const key = button.dataset.filter;
    button.setAttribute("aria-pressed", String(status === key));
    button.querySelector("strong").textContent = number(summary[key]);
    if (captions[key]) button.querySelector("small").textContent = captions[key];
  }
  $("#reset").hidden = !query.value && !sport.value && !category.value && status === "Total";
  const selection = category.value.replace("|", " · ") || sport.value;
  $("#selection").textContent = selection;
  $("#selection").hidden = !selection;
  mobileSort.value = sort + ":" + direction;
  visible.sort((a, b) => direction * (sort === "fee" ? a.fee - b.fee : a[sort].localeCompare(b[sort])));
  for (const button of $$("[data-sort]")) {
    const order = button.dataset.sort !== sort ? "none" : direction === 1 ? "ascending" : "descending";
    button.parentElement.setAttribute("aria-sort", order);
  }
  page = Math.min(page, Math.max(0, Math.ceil(visible.length / pageSize) - 1));
  const start = page * pageSize;
  const slice = visible.slice(start, start + pageSize);
  $("tbody").replaceChildren(...slice.map(renderEntry));
  $("#empty").hidden = visible.length !== 0 || Boolean(warning);
  $("table").hidden = !visible.length;
  $(".pagination").hidden = report.registrations === null;
  const range = visible.length ? number(start + 1) + "–" + number(start + slice.length) + " of " : "";
  $("#range").textContent = range + number(visible.length);
  $("#previous").disabled = page === 0;
  $("#next").disabled = start + pageSize >= visible.length;
}

function applyFilters() {
  page = 0;
  load();
}

for (const button of $$(".totals button")) {
  button.onclick = () => {
    if (status === button.dataset.filter) return;
    status = button.dataset.filter;
    applyFilters();
  };
}
for (const button of $$("[data-sort]")) {
  const key = button.dataset.sort;
  const labels = key === "fee" || key === "id" ? ["Low to high", "High to low"] : ["A–Z", "Z–A"];
  const title = key === "id" ? "ID" : button.textContent;
  for (const [index, order] of [1, -1].entries()) {
    mobileSort.add(new Option(title + " · " + labels[index], key + ":" + order));
  }
  button.onclick = () => {
    direction = sort === key ? -direction : 1;
    sort = key;
    page = 0;
    render();
  };
}
toggleFilters.onclick = () => {
  const expanded = toggleFilters.getAttribute("aria-expanded") === "true";
  toggleFilters.setAttribute("aria-expanded", String(!expanded));
};
mobileSort.onchange = () => {
  const [key, order] = mobileSort.value.split(":");
  sort = key;
  direction = Number(order);
  page = 0;
  render();
};
query.onkeydown = event => {
  if (event.key === "Enter") query.blur();
};
let searchTimer;
query.oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(applyFilters, 350);
};
sport.onchange = () => { category.value = ""; applyFilters(); };
$("#reset").onclick = () => {
  query.value = sport.value = category.value = "";
  status = "Total";
  toggleFilters.setAttribute("aria-expanded", "false");
  applyFilters();
  window.scrollTo(0, 0);
};

function changePage(delta) {
  page += delta;
  render();
  // The phone pager stays at the bottom of the screen even at the end of a list.
  if (records.getBoundingClientRect().top < 0) records.scrollIntoView({ block: "start" });
}
$("#previous").onclick = () => changePage(-1);
$("#next").onclick = () => changePage(1);

let waitingForAccess = false;
let currentRequest;
async function load() {
  clearTimeout(searchTimer);
  currentRequest?.abort();
  const controller = new AbortController();
  currentRequest = controller;
  const body = new URLSearchParams({
    paymentStatus: status.toLowerCase(), sport: sport.value, category: category.value, query: query.value,
  });
  for (const button of $$(".totals button")) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === status));
  }
  records.setAttribute("aria-busy", "true");
  const message = $("#message");
  const refresh = $("#refresh");
  const headers = { "X-Dashboard": "payments" };
  // Keep the fragment when copying or forwarding. It stays out of HTTP request URLs.
  const link = new URLSearchParams(location.hash.slice(1));
  const key = link.get("staff") ?? link.get("access");
  if (key && /^[\w-]{43}$/.test(key)) headers.Authorization = "Bearer " + key;

  refresh.disabled = true;
  waitingForAccess = false;
  message.hidden = Boolean(report);
  message.textContent = "Loading registrations…";
  try {
    const response = await fetch("/api/registrations", {
      method: "POST", headers, body, signal: controller.signal, credentials: "same-origin", redirect: "error",
    });
    const result = await response.json();
    if (controller.signal.aborted) return;
    waitingForAccess = response.status === 401;
    if (!response.ok) throw new Error(result.error);
    report = result;
    $("#share").hidden = link.has("staff") || !headers.Authorization || location.protocol !== "https:";
    render();
    $("#report").hidden = false;
    message.hidden = true;
  } catch (error) {
    if (controller.signal.aborted) return;
    $("#share").hidden = true;
    message.hidden = false;
    $("#report").hidden = true;
    $("tbody").replaceChildren();
    report = undefined;
    message.textContent = error.message;
  } finally {
    if (controller === currentRequest) {
      records.removeAttribute("aria-busy");
      refresh.disabled = false;
    }
  }
}

$("#share").onclick = async () => {
  const url = location.href;
  if (navigator.share) {
    try {
      await navigator.share({ url, title: document.title });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    const message = $("#message");
    message.textContent = "Dashboard link copied";
    message.hidden = false;
    setTimeout(() => {
      if (message.textContent === "Dashboard link copied") message.hidden = true;
    }, 2000);
  } catch {
    window.prompt("Copy dashboard link", url);
  }
};

$("#refresh").onclick = load;
window.addEventListener("hashchange", () => {
  $("#share").hidden = true;
  $("#report").hidden = true;
  $("tbody").replaceChildren();
  report = undefined;
  query.value = "";
  load();
});
// A payment link opened in another tab can authorize this one too.
document.addEventListener("visibilitychange", () => {
  if (waitingForAccess && !document.hidden && !$("#refresh").disabled) load();
});
load();
