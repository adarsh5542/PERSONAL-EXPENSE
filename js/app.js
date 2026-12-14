/* Screens and interactions */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => (n < 0 ? "−₹" : "₹") + Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const curMonth = () => today().slice(0, 7);
const monthName = (m, short) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleString("en-IN", { month: short ? "short" : "long", year: "numeric" });
const niceDate = d => new Date(d + "T00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const COLORS = ["#4f46e5", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16", "#64748b", "#f97316"];

const state = { period: "current", from: "", to: "", page: 1, f: {}, budgetMonth: curMonth(), reportMonth: curMonth() };
let charts = [];

function toast(msg, kind = "") {
  const d = document.createElement("div");
  d.className = "tst " + kind; d.textContent = msg; $("#toasts").append(d);
  setTimeout(() => d.remove(), 4500);
}
function modal(html, wide) {
  $("#modal-root").innerHTML = `<div class="modal-bg"><div class="modal-card ${wide ? "wide" : ""}" role="dialog" aria-modal="true">${html}</div></div>`;
  $(".modal-bg").addEventListener("mousedown", e => { if (e.target.classList.contains("modal-bg")) closeModal(); });
  $$("[data-close]").forEach(b => b.onclick = closeModal);
}
const closeModal = () => $("#modal-root").innerHTML = "";
document.addEventListener("keydown", e => e.key === "Escape" && closeModal());

function chart(id, config) {
  const el = document.getElementById(id);
  if (el) charts.push(new Chart(el, config));
}

/* ---------- authentication ---------- */
function authScreen(mode = "login") {
  const reg = mode === "register";
  $("#app").innerHTML = `<div class="auth">
  <section class="hero"><div class="logo"><span>₹</span><b>Expense Tracker</b></div>
    <h1>Personal Expense Tracker with Analytics</h1><p class="opacity-75">Record, manage and understand your money in one place.</p>
    <ul><li>Income and expense tracking with search and filters</li><li>Monthly and category budgets with 80% warning</li><li>Charts, savings rate and monthly reports</li></ul></section>
  <section class="auth-box"><div>
    <h2 class="fw-bold mb-1">${reg ? "Create account" : "Welcome back"}</h2>
    <p class="text-secondary">${reg ? "Register to start tracking" : "Log in to your dashboard"}</p>
    <form id="authForm" novalidate>
      ${reg ? '<label class="form-label">Name</label><input class="form-control mb-3" name="name" autocomplete="name">' : ""}
      <label class="form-label">E-mail</label><input class="form-control mb-3" name="email" type="email" autocomplete="email">
      <label class="form-label">Password</label><input class="form-control mb-3" name="password" type="password" autocomplete="${reg ? "new" : "current"}-password">
      <div class="text-danger mb-2" id="err"></div>
      <button class="btn btn-primary w-100">${reg ? "Register" : "Log in"}</button>
    </form>
    <button class="btn btn-outline-secondary w-100 mt-2" id="demoBtn">Open demo account (sample data)</button>
    <p class="text-center mt-3">${reg ? "Already registered?" : "New user?"} <a href="#" id="swap">${reg ? "Log in" : "Create an account"}</a></p>
  </div></section></div>`;
  $("#swap").onclick = e => { e.preventDefault(); authScreen(reg ? "login" : "register"); };
  const enter = async fn => {
    try { await fn(); Object.assign(state, { period: "current", page: 1, f: {}, budgetMonth: curMonth(), reportMonth: curMonth() }); location.hash = "#dashboard"; render(); }
    catch (e) { $("#err").textContent = e.message; }
  };
  $("#demoBtn").onclick = () => enter(Store.demo);
  $("#authForm").onsubmit = e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    enter(() => reg ? Store.register(d.name, d.email, d.password) : Store.login(d.email, d.password));
  };
}

/* ---------- layout and router ---------- */
const PAGES = { dashboard: "📊 Dashboard", transactions: "💳 Transactions", categories: "🏷️ Categories", budgets: "🎯 Budgets", reports: "📄 Monthly Report", profile: "👤 Profile" };
function render() {
  charts.forEach(c => c.destroy()); charts = [];
  const u = Store.user();
  if (!u) return authScreen();
  const page = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : "dashboard";
  $("#app").innerHTML = `<div class="shell"><nav class="side"><div class="logo"><span>₹</span><b>Expense Tracker</b></div>
    ${Object.entries(PAGES).map(([k, v]) => `<a href="#${k}" class="${k === page ? "on" : ""}">${v}</a>`).join("")}
    <a href="#" id="logout">🚪 Log out</a><div class="who"><b>${esc(u.name)}</b><br>${esc(u.email)}</div></nav><main id="main"></main></div>`;
  $("#logout").onclick = e => { e.preventDefault(); Store.logout(); closeModal(); location.hash = ""; render(); };
  ({ dashboard, transactions, categories, budgets, reports, profile })[page]($("#main"));
}
window.addEventListener("hashchange", () => { closeModal(); render(); });

const head = (title, extra = "") => `<div class="head"><h1>${title}</h1><div class="d-flex gap-2 flex-wrap noprint">${extra}<button class="btn btn-primary" data-add>+ Add transaction</button></div></div>`;
const bindAdd = el => $$("[data-add]", el).forEach(b => b.onclick = () => txForm());
const card = (label, value, cls = "", sub = "") => `<div class="col-6 col-xl-3"><div class="panel stat ${cls}"><div class="lbl">${label}</div><div class="val">${value}</div><div class="small text-secondary">${sub}</div></div></div>`;

/* ---------- add / edit transaction ---------- */
function txForm(tx) {
  let type = tx?.type || "expense";
  modal(`<h2 class="h5 fw-bold">${tx ? "Edit" : "Add"} transaction</h2>
  <form id="txForm" novalidate>
    <div class="btn-group w-100 mb-3">${["expense", "income"].map(t => `<input type="radio" class="btn-check" name="type" id="t_${t}" value="${t}" ${t === type ? "checked" : ""}><label class="btn btn-outline-${t === "income" ? "success" : "danger"}" for="t_${t}">${t[0].toUpperCase() + t.slice(1)}</label>`).join("")}</div>
    <label class="form-label">Amount (₹)</label><input class="form-control mb-2" name="amount" type="number" step="0.01" min="0.01" value="${tx?.amount ?? ""}">
    <label class="form-label">Date</label><input class="form-control mb-2" name="date" type="date" value="${tx?.date || today()}">
    <label class="form-label">Category</label><select class="form-select mb-2" name="categoryId"></select>
    <label class="form-label">Description (optional)</label><input class="form-control mb-2" name="description" maxlength="200" value="${esc(tx?.description)}">
    <div class="text-danger mb-2" id="err"></div>
    <div class="d-flex gap-2 justify-content-end"><button type="button" class="btn btn-light" data-close>Cancel</button><button class="btn btn-primary">Save</button></div>
  </form>`);
  const f = $("#txForm");
  const fill = () => f.categoryId.innerHTML = Store.categories(type).map(c => `<option value="${c.id}" ${c.id === tx?.categoryId ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  fill();
  $$('[name="type"]', f).forEach(r => r.onchange = () => { type = r.value; fill(); });
  f.amount.focus();
  f.onsubmit = e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    try { Store.saveTransaction(d, tx?.id); } catch (x) { $("#err").textContent = x.message; return; }
    closeModal(); render(); toast("Transaction saved");
    if (d.type === "expense") budgetAlerts(d.date.slice(0, 7), +d.categoryId);
  };
}
function budgetAlerts(month, categoryId) {
  const rows = Store.transactions().filter(t => t.date.startsWith(month) && t.type === "expense");
  [0, categoryId].forEach(cid => {
    const b = Store.budget(month, cid);
    if (!b) return;
    const spent = Core.summary(cid ? rows.filter(t => t.categoryId === cid) : rows).expense;
    const s = Core.budgetStatus(spent, b), label = cid ? Store.catName(cid) + " budget" : "monthly budget";
    if (s.level === "warning") toast(`Warning: you have used ${s.utilisation}% of your ${label}`, "warning");
    if (s.level === "exceeded") toast(`Alert: ${label} exceeded by ${money(-s.remaining)}`, "exceeded");
  });
}
function budgetBlock(label, spent, limit, month) {
  const days = month === curMonth() ? new Date(+month.slice(0, 4), +month.slice(5), 0).getDate() - +today().slice(8) + 1 : 0;
  const s = Core.budgetStatus(spent, limit, days);
  const cls = { "on track": "ok", warning: "warning", exceeded: "exceeded" }[s.level];
  return `<div class="mb-3"><div class="d-flex justify-content-between flex-wrap small mb-1"><b>${esc(label)}</b><span>${money(spent)} of ${money(limit)} · ${s.utilisation}%</span></div>
  <div class="bar ${cls}" role="progressbar" aria-valuenow="${s.utilisation}"><i style="width:${Math.min(s.utilisation, 100)}%"></i></div>
  <div class="small mt-1 ${s.level === "exceeded" ? "r-t" : s.level === "warning" ? "o-t" : "text-secondary"}">
  ${s.level === "exceeded" ? "Exceeded by " + money(-s.remaining) : (s.level === "warning" ? "Warning · " : "On track · ") + money(s.remaining) + " remaining"}${s.dailyLimit !== undefined ? ` · daily limit ${money(s.dailyLimit)}` : ""}</div></div>`;
}

/* ---------- dashboard ---------- */
function periodRange() {
  const m = curMonth();
  const map = { current: [m, m], previous: [Core.addMonths(m, -1), Core.addMonths(m, -1)], 3: [Core.addMonths(m, -2), m], 6: [Core.addMonths(m, -5), m] };
  if (state.period === "custom") return [state.from, state.to];
  const [a, b] = map[state.period];
  return [a + "-01", b + "-31"];
}
function barData(months, all) {
  const s = months.map(m => Core.summary(all.filter(t => t.date.startsWith(m))));
  return { s, labels: months.map(m => monthName(m, true)) };
}
function doughnut(id, totals, rows) {
  chart(id, {
    type: "doughnut",
    data: { labels: totals.map(c => Store.catName(c.id)), datasets: [{ data: totals.map(c => c.amount), backgroundColor: COLORS }] },
    options: {
      maintainAspectRatio: false, plugins: { legend: { position: "right" }, tooltip: { callbacks: { label: c => ` ${money(c.raw)} (${totals[c.dataIndex].share}%)` } } },
      onClick: (e, els) => els.length && drill(totals[els[0].index].id, rows)
    }
  });
}
function drill(cid, rows) {
  const list = rows.filter(t => t.categoryId === cid && t.type === "expense");
  modal(`<h2 class="h5 fw-bold">${esc(Store.catName(cid))} · ${money(Core.summary(list).expense)}</h2>${txTable(list, false)}<div class="text-end mt-3"><button class="btn btn-light" data-close>Close</button></div>`, true);
}
function txTable(list, actions, running) {
  if (!list.length) return '<div class="empty">No transactions to show.</div>';
  return `<div class="table-responsive"><table class="table"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th class="num">Amount</th>${running ? '<th class="num">Balance</th>' : ""}${actions ? "<th></th>" : ""}</tr></thead><tbody>
  ${list.map(t => `<tr><td class="text-nowrap">${niceDate(t.date)}</td><td>${esc(Store.catName(t.categoryId))}</td><td>${esc(t.description)}</td>
    <td class="num fw-semibold ${t.type === "income" ? "g-t" : "r-t"}">${t.type === "income" ? "+" : "−"}${money(t.amount)}</td>
    ${running ? `<td class="num">${money(running[t.id])}</td>` : ""}
    ${actions ? `<td class="num"><button class="btn btn-sm btn-light" data-edit="${t.id}">Edit</button> <button class="btn btn-sm btn-outline-danger" data-del="${t.id}">Delete</button></td>` : ""}</tr>`).join("")}
  </tbody></table></div>`;
}
function dashboard(el) {
  const all = Store.transactions(), [from, to] = periodRange();
  const rows = all.filter(t => (!from || t.date >= from) && (!to || t.date <= to));
  const s = Core.summary(rows), cats = Core.categoryTotals(rows), m = curMonth();
  const monthRows = all.filter(t => t.date.startsWith(m)), limit = Store.budget(m);
  const used = limit ? Core.budgetStatus(Core.summary(monthRows).expense, limit) : null;
  const sel = `<select class="form-select w-auto" id="period">${[["current", "Current month"], ["previous", "Previous month"], ["3", "Last 3 months"], ["6", "Last 6 months"], ["custom", "Custom range"]].map(([v, l]) => `<option value="${v}" ${state.period === v ? "selected" : ""}>${l}</option>`).join("")}</select>
    ${state.period === "custom" ? `<input type="date" class="form-control w-auto" id="from" value="${state.from}" aria-label="From"><input type="date" class="form-control w-auto" id="to" value="${state.to}" aria-label="To">` : ""}`;
  const last6 = [-5, -4, -3, -2, -1, 0].map(i => Core.addMonths(m, i)).filter(x => all.some(t => t.date.startsWith(x)));
  el.innerHTML = head("Dashboard", sel) + `<div class="row g-3">
    ${card("Total income", money(s.income), "g")}${card("Total expense", money(s.expense), "r")}
    ${card("Savings", money(s.savings), "", "Savings rate " + s.savingsRate + "%")}
    ${card("Budget used (" + monthName(m, true) + ")", used ? used.utilisation + "%" : "—", used && used.level !== "on track" ? "o" : "", used ? used.level : "No budget set")}
    <div class="col-lg-6"><div class="panel"><h2>Category-wise expense <small class="text-secondary fw-normal">(click a slice)</small></h2><div class="chart">${cats.length ? '<canvas id="pie"></canvas>' : '<div class="empty">No expenses in this period.</div>'}</div></div></div>
    <div class="col-lg-6"><div class="panel"><h2>Monthly income and expense</h2><div class="chart">${last6.length ? '<canvas id="bars"></canvas>' : '<div class="empty">No data yet.</div>'}</div></div></div>
    <div class="col-lg-6"><div class="panel"><h2>Savings trend</h2><div class="chart">${last6.length ? '<canvas id="line"></canvas>' : '<div class="empty">No data yet.</div>'}</div></div></div>
    <div class="col-lg-6"><div class="panel"><h2>Budget status · ${monthName(m)}</h2>${limit ? budgetBlock("Monthly budget", Core.summary(monthRows).expense, limit, m) : '<div class="empty">No budget set. <a href="#budgets">Set one</a></div>'}
      ${Store.categories("expense").filter(c => Store.budget(m, c.id)).map(c => budgetBlock(c.name, Core.summary(monthRows.filter(t => t.categoryId === c.id)).expense, Store.budget(m, c.id), m)).join("")}</div></div>
    <div class="col-12"><div class="panel"><h2>Recent transactions</h2>${txTable(all.slice(0, 6), false)}</div></div></div>`;
  bindAdd(el);
  $("#period").onchange = e => {
    state.period = e.target.value;
    if (state.period === "custom" && !state.from) { state.from = m + "-01"; state.to = today(); }
    render();
  };
  ["from", "to"].forEach(k => $("#" + k) && ($("#" + k).onchange = e => { state[k] = e.target.value; render(); }));
  if (cats.length) doughnut("pie", cats, rows);
  if (last6.length) {
    const { s: ms, labels } = barData(last6, all), opts = { maintainAspectRatio: false };
    chart("bars", { type: "bar", data: { labels, datasets: [{ label: "Income", data: ms.map(x => x.income), backgroundColor: "#16a34a" }, { label: "Expense", data: ms.map(x => x.expense), backgroundColor: "#ef4444" }] }, options: opts });
    chart("line", { type: "line", data: { labels, datasets: [{ label: "Savings", data: ms.map(x => x.savings), borderColor: "#4f46e5", backgroundColor: "rgba(79,70,229,.12)", fill: true, tension: .25 }] }, options: opts });
  }
}

/* ---------- transactions ---------- */
function filtered() {
  const f = state.f, q = (f.q || "").toLowerCase();
  return Store.transactions().filter(t => (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) && (!f.type || t.type === f.type) &&
    (!f.cat || t.categoryId === +f.cat) && (!f.min || t.amount >= +f.min) && (!f.max || t.amount <= +f.max) && (!q || t.description.toLowerCase().includes(q)));
}
function transactions(el) {
  const f = state.f;
  const input = (k, label, type) => `<div class="col-6 col-md-3 col-xl"><label class="form-label small mb-1">${label}</label><input class="form-control form-control-sm" type="${type}" data-f="${k}" value="${esc(f[k])}"></div>`;
  el.innerHTML = head("Transactions", '<button class="btn btn-outline-secondary" id="csv">Export CSV</button>') + `
  <div class="panel mb-3 h-auto noprint"><div class="row g-2 align-items-end">${input("q", "Search description", "search")}${input("from", "From", "date")}${input("to", "To", "date")}
    <div class="col-6 col-md-3 col-xl"><label class="form-label small mb-1">Type</label><select class="form-select form-select-sm" data-f="type"><option value="">All</option>${["income", "expense"].map(t => `<option ${f.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
    <div class="col-6 col-md-3 col-xl"><label class="form-label small mb-1">Category</label><select class="form-select form-select-sm" data-f="cat"><option value="">All</option>${Store.categories().map(c => `<option value="${c.id}" ${+f.cat === c.id ? "selected" : ""}>${esc(c.name)} (${c.type})</option>`).join("")}</select></div>
    ${input("min", "Min ₹", "number")}${input("max", "Max ₹", "number")}<div class="col-auto"><button class="btn btn-sm btn-light" id="clear">Clear</button></div></div></div>
  <div class="panel h-auto" id="list"></div>`;
  bindAdd(el);
  const draw = () => {
    const list = filtered(), size = 10, pages = Math.max(1, Math.ceil(list.length / size));
    state.page = Math.min(state.page, pages);
    let bal = 0; const running = {};
    [...list].reverse().forEach(t => running[t.id] = bal = Core.round2(bal + (t.type === "income" ? t.amount : -t.amount)));
    const s = Core.summary(list);
    $("#list").innerHTML = `<div class="d-flex justify-content-between flex-wrap mb-2"><b>${list.length} transaction(s)</b><span><span class="g-t">Income ${money(s.income)}</span> · <span class="r-t">Expense ${money(s.expense)}</span></span></div>
      ${txTable(list.slice((state.page - 1) * size, state.page * size), true, running)}
      <div class="d-flex justify-content-end align-items-center gap-2 mt-3"><button class="btn btn-sm btn-light" id="prev" ${state.page === 1 ? "disabled" : ""}>‹ Prev</button><span class="small">Page ${state.page} of ${pages}</span><button class="btn btn-sm btn-light" id="next" ${state.page === pages ? "disabled" : ""}>Next ›</button></div>`;
    $("#prev").onclick = () => { state.page--; draw(); };
    $("#next").onclick = () => { state.page++; draw(); };
    $$("[data-edit]").forEach(b => b.onclick = () => txForm(Store.transactions().find(t => t.id === +b.dataset.edit)));
    $$("[data-del]").forEach(b => b.onclick = () => {
      if (confirm("Delete this transaction?")) { Store.deleteTransaction(+b.dataset.del); draw(); toast("Transaction deleted"); }
    });
  };
  $$("[data-f]", el).forEach(i => i.oninput = () => { state.f[i.dataset.f] = i.value; state.page = 1; draw(); });
  $("#clear").onclick = () => { state.f = {}; state.page = 1; render(); };
  $("#csv").onclick = () => exportCSV(filtered(), "transactions.csv");
  draw();
}
function exportCSV(list, name) {
  const cell = v => { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const text = [["Date", "Type", "Category", "Amount", "Description"], ...list.map(t => [t.date, t.type, Store.catName(t.categoryId), t.amount, t.description])].map(r => r.map(cell).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- categories ---------- */
function categories(el) {
  el.innerHTML = head("Categories") + `<div class="row g-3">${["expense", "income"].map(type => `<div class="col-lg-6"><div class="panel"><h2>${type === "expense" ? "Expense" : "Income"} categories</h2>
    <form class="d-flex gap-2 mb-3" data-new="${type}"><input class="form-control" name="name" maxlength="30" placeholder="New category name" aria-label="New ${type} category"><button class="btn btn-primary">Add</button></form>
    <table class="table"><tbody>${Store.categories(type).map(c => `<tr><td>${esc(c.name)}</td><td class="text-secondary small">${Store.usage(c.id)} transaction(s)</td><td class="num"><button class="btn btn-sm btn-light" data-ren="${c.id}">Rename</button> <button class="btn btn-sm btn-outline-danger" data-rm="${c.id}">Delete</button></td></tr>`).join("")}</tbody></table></div></div>`).join("")}</div>`;
  bindAdd(el);
  const attempt = fn => { try { fn(); render(); } catch (e) { toast(e.message, "error"); } };
  $$("[data-new]").forEach(f => f.onsubmit = e => { e.preventDefault(); attempt(() => Store.saveCategory(f.elements.name.value, f.dataset.new)); });
  $$("[data-ren]").forEach(b => b.onclick = () => {
    const c = Store.categories().find(c => c.id === +b.dataset.ren), name = prompt("New name", c.name);
    if (name !== null) attempt(() => Store.saveCategory(name, c.type, c.id));
  });
  $$("[data-rm]").forEach(b => b.onclick = () => {
    const c = Store.categories().find(c => c.id === +b.dataset.rm), n = Store.usage(c.id);
    if (!n) { if (confirm(`Delete "${c.name}"?`)) attempt(() => Store.deleteCategory(c.id)); return; }
    modal(`<h2 class="h5 fw-bold">Category in use</h2><p>"${esc(c.name)}" has ${n} transaction(s). Move them before deleting.</p>
      <select class="form-select mb-3" id="moveTo">${Store.categories(c.type).filter(x => x.id !== c.id).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>
      <div class="d-flex gap-2 justify-content-end"><button class="btn btn-light" data-close>Cancel</button><button class="btn btn-danger" id="moveDel">Move and delete</button></div>`);
    $("#moveDel").onclick = () => { const to = +$("#moveTo").value; closeModal(); attempt(() => Store.deleteCategory(c.id, to)); };
  });
}

/* ---------- budgets ---------- */
function budgets(el) {
  const m = state.budgetMonth, rows = Store.transactions().filter(t => t.date.startsWith(m) && t.type === "expense");
  const spent = cid => Core.summary(cid ? rows.filter(t => t.categoryId === cid) : rows).expense;
  const items = [{ id: 0, name: "Monthly budget (overall)" }, ...Store.categories("expense")];
  el.innerHTML = head("Budgets", `<input type="month" class="form-control w-auto" id="bm" value="${m}" aria-label="Budget month">`) + `
  <div class="row g-3"><div class="col-lg-5"><div class="panel"><h2>Set budget · ${monthName(m)}</h2><form id="bf" novalidate>
    <label class="form-label">Budget for</label><select class="form-select mb-3" name="cat">${items.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>
    <label class="form-label">Amount (₹)</label><input class="form-control mb-3" type="number" name="amount" min="1" step="0.01">
    <button class="btn btn-primary w-100">Save budget</button></form>
    <p class="small text-secondary mt-3 mb-0">Below 80%: on track · 80–100%: warning · above 100%: exceeded</p></div></div>
  <div class="col-lg-7"><div class="panel"><h2>Utilisation</h2>${items.filter(c => Store.budget(m, c.id)).map(c => budgetBlock(c.name, spent(c.id), Store.budget(m, c.id), m) + `<div class="text-end mt-n2 mb-3"><button class="btn btn-sm btn-link text-danger p-0" data-rb="${c.id}">Remove</button></div>`).join("") || '<div class="empty">No budget set for this month.</div>'}</div></div></div>`;
  bindAdd(el);
  $("#bm").onchange = e => { if (e.target.value) { state.budgetMonth = e.target.value; render(); } };
  $("#bf").onsubmit = e => {
    e.preventDefault();
    try { Store.setBudget(m, +e.target.cat.value, e.target.amount.value); render(); toast("Budget saved"); budgetAlerts(m, +e.target.cat.value); }
    catch (x) { toast(x.message, "error"); }
  };
  $$("[data-rb]").forEach(b => b.onclick = () => { Store.removeBudget(m, +b.dataset.rb); render(); });
}

/* ---------- monthly report ---------- */
function reports(el) {
  const m = state.reportMonth, prev = Core.addMonths(m, -1), all = Store.transactions();
  const rows = all.filter(t => t.date.startsWith(m)), before = all.filter(t => t.date.startsWith(prev));
  const s = Core.summary(rows), p = Core.summary(before), cats = Core.categoryTotals(rows);
  const ch = v => v === null ? "—" : (v > 0 ? "+" : "") + v + "%";
  const line = (label, a, b) => `<tr><td>${label}</td><td class="num">${money(a)}</td><td class="num">${money(b)}</td><td class="num">${ch(Core.change(a, b))}</td></tr>`;
  el.innerHTML = head("Monthly Report", `<input type="month" class="form-control w-auto" id="rm" value="${m}" aria-label="Report month"><button class="btn btn-outline-secondary" id="print">Print / Save PDF</button><button class="btn btn-outline-secondary" id="csv">Export CSV</button>`) +
  (!rows.length ? `<div class="panel empty">No data for ${monthName(m)}.</div>` : `<h2 class="h5 mb-3">${monthName(m)} · ${esc(Store.user().name)}</h2><div class="row g-3">
    ${card("Income", money(s.income), "g")}${card("Expense", money(s.expense), "r")}${card("Savings", money(s.savings), "", "Savings rate " + s.savingsRate + "%")}
    ${card("Top category", cats[0] ? esc(Store.catName(cats[0].id)) : "—", "o", cats[0] ? money(cats[0].amount) + " · " + cats[0].share + "%" : "")}
    <div class="col-lg-6"><div class="panel"><h2>Comparison with ${monthName(prev)}</h2><div class="table-responsive"><table class="table"><thead><tr><th></th><th class="num">This month</th><th class="num">Previous</th><th class="num">Change</th></tr></thead><tbody>
      ${line("Income", s.income, p.income)}${line("Expense", s.expense, p.expense)}${line("Savings", s.savings, p.savings)}</tbody></table></div></div></div>
    <div class="col-lg-6"><div class="panel"><h2>Category share</h2><div class="chart">${cats.length ? '<canvas id="rpie"></canvas>' : '<div class="empty">No expenses.</div>'}</div></div></div>
    <div class="col-12"><div class="panel"><h2>Category breakdown</h2><table class="table"><thead><tr><th>Category</th><th class="num">Amount</th><th class="num">Share</th></tr></thead><tbody>${cats.map(c => `<tr><td>${esc(Store.catName(c.id))}</td><td class="num">${money(c.amount)}</td><td class="num">${c.share}%</td></tr>`).join("")}</tbody></table></div></div>
  </div>`);
  bindAdd(el);
  $("#rm").onchange = e => { if (e.target.value) { state.reportMonth = e.target.value; render(); } };
  $("#print").onclick = () => window.print();
  $("#csv").onclick = () => exportCSV(rows, `report-${m}.csv`);
  if (cats.length) doughnut("rpie", cats, rows);
}

/* ---------- profile ---------- */
function profile(el) {
  const u = Store.user(), isDemo = u.email === "demo@tracker.com";
  el.innerHTML = head("Profile") + `<div class="row g-3"><div class="col-lg-6"><div class="panel"><h2>Account</h2><p class="mb-1"><b>${esc(u.name)}</b></p><p class="text-secondary">${esc(u.email)}</p>
    ${isDemo ? '<button class="btn btn-outline-danger" id="reset">Reset demo data</button>' : ""}
    <p class="small text-secondary mt-3 mb-0">Data stays in this browser only. Nothing is sent to any server.</p></div></div>
  <div class="col-lg-6"><div class="panel"><h2>Change password</h2><form id="pw"><input class="form-control mb-2" type="password" name="old" placeholder="Current password" autocomplete="current-password"><input class="form-control mb-3" type="password" name="neu" placeholder="New password (min 6)" autocomplete="new-password"><button class="btn btn-primary">Update</button></form></div></div></div>`;
  bindAdd(el);
  $("#pw").onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    try { await Store.changePassword(f.old.value, f.neu.value); f.reset(); toast("Password updated"); }
    catch (x) { toast(x.message, "error"); }
  };
  if (isDemo) $("#reset").onclick = async () => { if (confirm("Restore the original demo data?")) { await Store.resetDemo(); render(); toast("Demo data restored"); } };
}

render();
