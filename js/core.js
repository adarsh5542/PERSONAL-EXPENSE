/* Calculation logic: JavaScript version of core.py in the project report */
const Core = (() => {
  const validDate = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
    const [y, m, d] = s.split("-").map(Number), x = new Date(y, m - 1, d);
    return y >= 1900 && x.getMonth() === m - 1 && x.getDate() === d;
  };
  function validateTransaction(type, amount, date, description = "") {
    const e = [];
    if (type !== "income" && type !== "expense") e.push("Type must be income or expense");
    const n = Number(amount);
    if (String(amount).trim() === "" || !Number.isFinite(n)) e.push("Amount must be a number");
    else if (n <= 0 || Math.round(n * 100) <= 0) e.push("Amount must be greater than 0");
    else if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) e.push("Amount can have at most two decimals");
    if (!validDate(date)) e.push("Date must be valid (YYYY-MM-DD)");
    if ((description || "").length > 200) e.push("Description is limited to 200 characters");
    return e;
  }
  const round1 = n => Math.round(n * 10) / 10;
  const round2 = n => Math.round(n * 100) / 100;
  function budgetStatus(spent, budget, daysLeft) {
    const used = round1(spent / budget * 100);
    const level = used < 80 ? "on track" : used <= 100 ? "warning" : "exceeded";
    const out = { utilisation: used, level, remaining: round2(budget - spent) };
    if (daysLeft) out.dailyLimit = round2(Math.max(budget - spent, 0) / daysLeft);
    return out;
  }
  const total = (rows, type) => round2(rows.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0));
  function summary(rows) {
    const income = total(rows, "income"), expense = total(rows, "expense"), savings = round2(income - expense);
    return { income, expense, savings, savingsRate: income ? round1(savings / income * 100) : 0 };
  }
  function categoryTotals(rows, type = "expense") {
    const g = {};
    rows.filter(t => t.type === type).forEach(t => g[t.categoryId] = round2((g[t.categoryId] || 0) + t.amount));
    const sum = Object.values(g).reduce((a, b) => a + b, 0);
    return Object.entries(g).map(([id, amount]) => ({ id: +id, amount, share: round1(amount / sum * 100) }))
      .sort((a, b) => b.amount - a.amount);
  }
  const addMonths = (month, n) => {
    const [y, m] = month.split("-").map(Number), d = new Date(y, m - 1 + n, 1);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  };
  const change = (now, prev) => prev ? round1((now - prev) / prev * 100) : null;
  return { validDate, validateTransaction, budgetStatus, summary, categoryTotals, addMonths, change, round1, round2 };
})();
