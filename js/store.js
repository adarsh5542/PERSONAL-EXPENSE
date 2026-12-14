/* Data layer: browser localStorage, laid out like the four tables in the report */
const Store = (() => {
  const KEY = "expense_tracker_v1";
  const EXPENSE = ["Food & Dining", "Travel", "Shopping", "Education", "Bills & Utilities", "Entertainment", "Health", "Others"];
  const INCOME = ["Salary", "Pocket Money", "Freelance", "Others"];
  const blank = () => ({ users: [], categories: [], transactions: [], budgets: [], seq: 0, session: null });
  let db = blank();
  try { db = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn("Storage unavailable", e); } };
  const id = () => ++db.seq;

  /* Salted, iterated SHA-256 so that plain passwords are never stored */
  async function hash(password, salt) {
    let data = new TextEncoder().encode(salt + ":" + password);
    for (let i = 0; i < 2000; i++) data = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return Array.from(data, b => b.toString(16).padStart(2, "0")).join("");
  }
  const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");

  async function register(name, email, password) {
    email = email.trim().toLowerCase(); name = name.trim();
    if (!name) throw new Error("Name is required");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid e-mail");
    if (password.length < 6) throw new Error("Password must be at least 6 characters");
    if (db.users.some(u => u.email === email)) throw new Error("E-mail already registered");
    const salt = newSalt(), passwordHash = await hash(password, salt);
    const user = { id: id(), name, email, salt, passwordHash };
    db.users.push(user);
    EXPENSE.forEach(n => db.categories.push({ id: id(), userId: user.id, name: n, type: "expense" }));
    INCOME.forEach(n => db.categories.push({ id: id(), userId: user.id, name: n, type: "income" }));
    db.session = user.id; save();
    return user;
  }
  async function login(email, password) {
    const u = db.users.find(u => u.email === email.trim().toLowerCase());
    if (!u || u.passwordHash !== await hash(password, u.salt)) throw new Error("Invalid e-mail or password");
    db.session = u.id; save();
  }
  const logout = () => { db.session = null; save(); };
  const user = () => db.users.find(u => u.id === db.session);
  async function changePassword(oldP, newP) {
    const u = user();
    if (u.passwordHash !== await hash(oldP, u.salt)) throw new Error("Current password is wrong");
    if (newP.length < 6) throw new Error("Password must be at least 6 characters");
    u.salt = newSalt(); u.passwordHash = await hash(newP, u.salt); save();
  }

  /* Every read and write below is restricted to the logged-in user */
  const mine = list => list.filter(x => x.userId === db.session);
  const categories = type => mine(db.categories).filter(c => !type || c.type === type);
  const transactions = () => mine(db.transactions).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const catName = cid => (categories().find(c => c.id === cid) || { name: "?" }).name;

  function saveTransaction(t, editId) {
    const errors = Core.validateTransaction(t.type, t.amount, t.date, t.description);
    if (!categories(t.type).some(c => c.id === +t.categoryId)) errors.push("Unknown category");
    if (errors.length) throw new Error(errors.join(". "));
    const row = { type: t.type, amount: Core.round2(+t.amount), date: t.date, categoryId: +t.categoryId, description: (t.description || "").trim() };
    if (editId) Object.assign(mine(db.transactions).find(x => x.id === editId), row);
    else db.transactions.push({ id: id(), userId: db.session, ...row });
    save();
  }
  const deleteTransaction = tid => { db.transactions = db.transactions.filter(t => !(t.id === tid && t.userId === db.session)); save(); };

  function saveCategory(name, type, editId) {
    name = name.trim();
    if (!name || name.length > 30) throw new Error("Category name must be 1 to 30 characters");
    if (categories(type).some(c => c.id !== editId && c.name.toLowerCase() === name.toLowerCase())) throw new Error("Category already exists");
    if (editId) categories().find(c => c.id === editId).name = name;
    else db.categories.push({ id: id(), userId: db.session, name, type });
    save();
  }
  const usage = cid => mine(db.transactions).filter(t => t.categoryId === cid).length;
  function deleteCategory(cid, moveTo) {
    const c = categories().find(c => c.id === cid);
    if (usage(cid)) {
      if (!categories(c.type).some(x => x.id === moveTo && x.id !== cid)) throw new Error("Move its transactions to another category first");
      mine(db.transactions).forEach(t => { if (t.categoryId === cid) t.categoryId = moveTo; });
    }
    db.categories = db.categories.filter(x => x !== c);
    db.budgets = db.budgets.filter(b => b.categoryId !== cid);
    save();
  }

  /* categoryId 0 = overall monthly budget */
  const budget = (month, categoryId = 0) => (mine(db.budgets).find(b => b.month === month && b.categoryId === categoryId) || {}).amount;
  function setBudget(month, categoryId, amount) {
    const n = Number(amount);
    if (!(n > 0) || !Number.isFinite(n)) throw new Error("Budget must be greater than 0");
    const b = mine(db.budgets).find(b => b.month === month && b.categoryId === categoryId);
    if (b) b.amount = Core.round2(n); else db.budgets.push({ id: id(), userId: db.session, month, categoryId, amount: Core.round2(n) });
    save();
  }
  const removeBudget = (month, categoryId) => { db.budgets = db.budgets.filter(b => !(b.userId === db.session && b.month === month && b.categoryId === categoryId)); save(); };

  /* Demo account. Oct and Nov 2026 are exactly the 12 sample rows of Table 8.1 */
  async function demo() {
    const email = "demo@tracker.com", password = "demo123";
    if (db.users.some(u => u.email === email)) return login(email, password);
    await register("Demo Student", email, password);
    const cat = (type, name) => categories(type).find(c => c.name === name).id;
    const add = (date, type, name, amount, description) => saveTransaction({ date, type, categoryId: cat(type, name), amount, description });
    [["2026-10-01","income","Pocket Money",12000,"Monthly pocket money"],["2026-10-15","income","Freelance",2500,"Poster design"],
     ["2026-10-05","expense","Food & Dining",3100,"Mess and canteen"],["2026-10-09","expense","Travel",1200,"Bus pass"],
     ["2026-10-20","expense","Shopping",2400,"Clothes"],["2026-11-01","income","Pocket Money",12000,"Monthly pocket money"],
     ["2026-11-14","income","Freelance",3000,"Website work"],["2026-11-03","expense","Food & Dining",3400,"Mess and canteen"],
     ["2026-11-08","expense","Travel",1500,"Trip home"],["2026-11-17","expense","Shopping",2100,"Winter jacket"],
     ["2026-11-21","expense","Bills & Utilities",1800,"Electricity and recharge"],["2026-11-25","expense","Entertainment",700,"Movie night"]
    ].forEach(r => add(...r));
    setBudget("2026-10", 0, 12000); setBudget("2026-11", 0, 12000);
    /* Later months up to today, so that the dashboard is never empty */
    const now = new Date(), thisMonth = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    for (let m = "2026-12"; m <= thisMonth; m = Core.addMonths(m, 1)) {
      const day = n => m + "-" + String(m === thisMonth ? Math.min(n, now.getDate()) : n).padStart(2, "0");
      add(day(1), "income", "Pocket Money", 12000, "Monthly pocket money");
      add(day(2), "expense", "Food & Dining", 3200, "Mess fee");
      add(day(4), "expense", "Bills & Utilities", 1500, "Hostel electricity and recharge");
      add(day(6), "expense", "Education", 1800, "Books and printing");
      add(day(9), "expense", "Travel", 1100, "Auto and bus");
      add(day(11), "expense", "Entertainment", 600, "Outing with friends");
      add(day(12), "income", "Freelance", 2000, "Logo design");
      setBudget(m, 0, 11500);
      setBudget(m, cat("expense", "Food & Dining"), 4000);
      setBudget(m, cat("expense", "Travel"), 2000);
      setBudget(m, cat("expense", "Entertainment"), 500);
    }
  }
  function resetDemo() {
    const u = user();
    ["categories", "transactions", "budgets"].forEach(k => db[k] = db[k].filter(x => x.userId !== u.id));
    db.users = db.users.filter(x => x !== u); db.session = null; save();
    return demo();
  }
  return { register, login, logout, user, changePassword, categories, transactions, catName, saveTransaction, deleteTransaction,
    saveCategory, deleteCategory, usage, budget, setBudget, removeBudget, demo, resetDemo };
})();
