"use strict";
/* منطق سمت کاربر فاز دوم: داده ها از فایل های JSON خوانده می شوند و نسخه کاری در localStorage می ماند.
   در فاز بعد این بخش با ویوها و پایگاه داده جنگو جایگزین می شود (قالب JSON ثابت می ماند). */
const NAMES = ["users", "categories", "articles", "reading_statuses", "summaries", "notes", "shares", "comments"];
const U = { login: "/login/", list: "/articles/", form: "/articles/form/", detail: "/articles/detail/", summary: "/articles/summary/", share: "/articles/share/", reports: "/panel/reports/" };
const STATUS = { queue: "در صف مطالعه", reading: "در حال مطالعه", done: "تمام شده" };
const NEXT = { queue: [["reading", "شروع مطالعه"]], reading: [["done", "تمام شد"], ["queue", "بازگشت به صف"]], done: [["reading", "مطالعه دوباره"]] };
const ACCESS = { owner: "صاحب مقاله", comment: "مشاهده و نظر", view: "فقط مشاهده" };
const T = {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const val = id => $("#" + id).value.trim();
const today = () => new Date().toISOString().slice(0, 10);
const fd = d => new Date(d).toLocaleDateString("fa-IR");
const byId = (n, id) => T[n].find(x => x.id == id);
const nextId = n => Math.max(0, ...T[n].map(x => x.id)) + 1;
const save = n => localStorage.setItem("ps_" + n, JSON.stringify(T[n]));
const me = () => byId("users", localStorage.getItem("ps_session"));
const param = k => new URLSearchParams(location.search).get(k);
const page = document.body.dataset.page;

async function loadData() {
  for (const n of NAMES) {
    const s = localStorage.getItem("ps_" + n);
    if (s) { T[n] = JSON.parse(s); continue; }
    T[n] = await (await fetch("/static/data/" + n + ".json")).json();
    save(n);
  }
}
/* پیام ها */
function flash(msg, type = "success") {
  const d = document.createElement("div"); d.className = "msg " + type; d.textContent = msg;
  $("#flash").appendChild(d); setTimeout(() => d.remove(), 4000);
}
function go(url, msg, type = "success") {
  if (msg) sessionStorage.setItem("ps_flash", JSON.stringify([msg, type]));
  location.href = url;
}
function showErrors(form, errs) {
  $$("[data-err]", form.closest(".card") || form).forEach(e => e.textContent = "");
  $$(".invalid", form).forEach(e => e.classList.remove("invalid"));
  for (const k in errs) {
    const e = $(`[data-err="${k}"]`); if (e) e.textContent = errs[k];
    const i = $("#" + k); if (i) i.classList.add("invalid");
  }
  if (Object.keys(errs).length) { flash("لطفا خطاهای فرم را اصلاح کنید", "error"); return true; }
  return false;
}
function pager(el, total, cur, per, cb) {
  const n = Math.ceil(total / per); el.innerHTML = "";
  if (n < 2) return;
  for (let i = 1; i <= n; i++) {
    const b = document.createElement("button"); b.textContent = i; b.type = "button";
    if (i === cur) b.className = "cur"; b.onclick = () => cb(i); el.appendChild(b);
  }
}
/* دسترسی و وضعیت */
function access(a, u = me()) {
  if (!a || !u) return null;
  if (a.owner_id == u.id) return "owner";
  const s = T.shares.find(x => x.article_id == a.id && x.user_id == u.id);
  return s ? s.access : null;
}
function getStatus(aid, uid) {
  let r = T.reading_statuses.find(x => x.article_id == aid && x.user_id == uid);
  if (!r) { r = { id: nextId("reading_statuses"), user_id: uid, article_id: aid, status: "queue", updated_at: today() }; T.reading_statuses.push(r); save("reading_statuses"); }
  return r;
}
const catName = id => (byId("categories", id) || {}).name || "-";
const userName = id => (byId("users", id) || {}).username || "-";
function fillCats(sel, first) {
  sel.innerHTML = `<option value="">${first}</option>` + T.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
}
function getArticle(needOwner) {
  const a = byId("articles", param("id")), acc = access(a);
  if (!a || !acc || (needOwner && acc !== "owner")) { go(U.list, "دسترسی به این مقاله مجاز نیست", "error"); return null; }
  return a;
}
function fileError(f, types, mb) {
  if (!f) return "";
  const ok = types.some(t => f.type === t || (t.endsWith("/*") && f.type.startsWith(t.slice(0, -1))));
  if (!ok) return "نوع فایل مجاز نیست";
  if (f.size > mb * 1024 * 1024) return `حجم فایل بیشتر از ${mb} مگابایت است`;
  return "";
}

/* ---------- ورود و ثبت نام ---------- */
function loginPage() {
  $("#loginForm").onsubmit = e => {
    e.preventDefault();
    const name = val("username"), pass = $("#password").value, err = {};
    const u = T.users.find(x => x.username === name);
    if (!name) err.username = "نام کاربری را وارد کنید";
    if (!pass) err.password = "رمز عبور را وارد کنید";
    if (!err.username && !err.password) {
      if (!u || u.password !== pass) err.password = "نام کاربری یا رمز عبور اشتباه است";
      else if (!u.is_active) err.username = "این حساب غیرفعال شده است";
    }
    if (showErrors(e.target, err)) return;
    localStorage.setItem("ps_session", u.id);
    go(u.role === "admin" ? U.reports : U.list, "خوش آمدید " + u.username);
  };
}
function registerPage() {
  $("#registerForm").onsubmit = e => {
    e.preventDefault();
    const n = val("username"), m = val("email"), p = $("#password").value, err = {};
    if (!/^\w{3,}$/.test(n)) err.username = "نام کاربری حداقل ۳ حرف انگلیسی یا عدد باشد";
    else if (T.users.some(x => x.username === n)) err.username = "این نام کاربری قبلا گرفته شده";
    if (!/^\S+@\S+\.\S+$/.test(m)) err.email = "ایمیل معتبر وارد کنید";
    else if (T.users.some(x => x.email === m)) err.email = "این ایمیل قبلا ثبت شده";
    if (p.length < 6) err.password = "رمز عبور حداقل ۶ نویسه باشد";
    if ($("#password2").value !== p) err.password2 = "تکرار رمز با رمز یکی نیست";
    if (showErrors(e.target, err)) return;
    const u = { id: nextId("users"), username: n, email: m, password: p, role: "user", is_active: true, date_joined: today() };
    T.users.push(u); save("users"); localStorage.setItem("ps_session", u.id);
    go(U.list, "حساب شما ساخته شد");
  };
}

/* ---------- فهرست مطالعه ---------- */
function listPage() {
  const u = me(); let cur = 1; const PER = 5;
  fillCats($("#fcat"), "همه");
  function render() {
    const q = val("q").toLowerCase(), c = $("#fcat").value, s = $("#fstatus").value;
    const items = T.articles.filter(a => access(a)).map(a => ({ a, st: getStatus(a.id, u.id).status, acc: access(a) }))
      .filter(x => x.a.title.toLowerCase().includes(q) && (!c || x.a.category_id == c) && (!s || x.st === s))
      .sort((x, y) => y.a.created_at.localeCompare(x.a.created_at) || y.a.id - x.a.id);
    const rows = items.slice((cur - 1) * PER, cur * PER);
    $("#rows").innerHTML = rows.length ? rows.map(({ a, st, acc }) => `<tr>
      <td data-l="عنوان"><a href="${U.detail}?id=${a.id}">${esc(a.title)}</a></td>
      <td data-l="دسته‌بندی">${esc(catName(a.category_id))}</td><td data-l="سال">${esc(a.year || "-")}</td>
      <td data-l="نوع">${acc === "owner" ? "مقاله من" : `<span class="badge b-shared">اشتراکی از ${esc(userName(a.owner_id))}</span>`}</td>
      <td data-l="وضعیت"><span class="badge b-${st}">${STATUS[st]}</span></td></tr>`).join("")
      : `<tr><td colspan="5" class="empty">مقاله‌ای پیدا نشد</td></tr>`;
    pager($("#pager"), items.length, cur, PER, p => { cur = p; render(); });
  }
  ["q", "fcat", "fstatus"].forEach(id => $("#" + id).oninput = () => { cur = 1; render(); });
  $("#filterForm").onsubmit = e => e.preventDefault();
  $("#clearFilter").onclick = () => { $("#filterForm").reset(); cur = 1; render(); };
  render();
}

/* ---------- فرم مقاله ---------- */
function articleFormPage() {
  const u = me(), edit = param("id") ? getArticle(true) : null;
  if (param("id") && !edit) return;
  fillCats($("#category_id"), "انتخاب کنید");
  if (edit) {
    $("#formTitle").textContent = "ویرایش مقاله"; $("#formCrumb").textContent = "ویرایش مقاله";
    $("#cancelLink").href = `${U.detail}?id=${edit.id}`;
    ["title", "authors", "year", "doi", "category_id", "link"].forEach(k => $("#" + k).value = edit[k] ?? "");
    if (edit.file) $("#oldFile").textContent = "- فایل فعلی: " + edit.file;
  }
  $("#articleForm").onsubmit = e => {
    e.preventDefault();
    const d = {}, err = {}, f = $("#file").files[0];
    ["title", "authors", "year", "doi", "category_id", "link"].forEach(k => d[k] = val(k));
    if (!d.title) err.title = "عنوان اجباری است";
    if (!d.category_id) err.category_id = "دسته‌بندی اجباری است";
    if (d.year && !(+d.year >= 1900 && +d.year <= 2100)) err.year = "سال معتبر نیست";
    if (d.doi) {
      if (!/^10\.\d{4,9}\/\S+$/.test(d.doi)) err.doi = "قالب دی او آی درست نیست";
      else if (T.articles.some(a => a.owner_id == u.id && a.doi === d.doi && (!edit || a.id !== edit.id))) err.doi = "شما قبلا مقاله‌ای با این دی او آی ثبت کرده‌اید";
    }
    if (d.link && !/^https?:\/\/\S+\.\S+/.test(d.link)) err.link = "لینک معتبر نیست";
    const fe = fileError(f, ["application/pdf"], 10); if (fe) err.file = fe;
    if (!d.link && !f && !(edit && edit.file) && !err.file) err.file = "حداقل یکی از لینک یا فایل را وارد کنید";
    if (showErrors(e.target, err)) return;
    const rec = { title: d.title, authors: d.authors, year: d.year ? +d.year : "", doi: d.doi, category_id: +d.category_id, link: d.link };
    let a = edit;
    if (edit) { Object.assign(edit, rec); if (f) edit.file = f.name; }
    else { a = { id: nextId("articles"), ...rec, file: f ? f.name : "", owner_id: u.id, created_at: today() }; T.articles.push(a); getStatus(a.id, u.id); }
    save("articles");
    go(`${U.detail}?id=${a.id}`, edit ? "تغییرات مقاله ذخیره شد" : "مقاله جدید ثبت شد");
  };
}

/* ---------- جزئیات مقاله ---------- */
function detailPage() {
  const u = me(), a = byId("articles", param("id")), acc = access(a);
  if (!acc) { $("#denied").hidden = false; return; }
  $("#content").hidden = false; $("#crumbTitle").textContent = a.title;
  const own = acc === "owner";
  let cpage = 1; const CPER = 5;
  function render() {
    $("#aTitle").textContent = a.title;
    $("#aMeta").innerHTML = [["دسته‌بندی", esc(catName(a.category_id))], ["نویسندگان", esc(a.authors || "-")], ["سال", esc(a.year || "-")],
      ["دی او آی", esc(a.doi || "-")], ["صاحب مقاله", esc(userName(a.owner_id))], ["تاریخ ثبت", fd(a.created_at)], ["سطح دسترسی من", ACCESS[acc]],
      ["لینک", a.link ? `<a href="${esc(a.link)}" target="_blank" rel="noopener">باز کردن لینک</a>` : "-"], ["فایل مقاله", esc(a.file || "-")]]
      .map(([k, v]) => `<div><b>${k}</b>${v}</div>`).join("");
    $("#ownerActions").innerHTML = own ? `<a class="btn sec" href="${U.form}?id=${a.id}">ویرایش</a><a class="btn sec" href="${U.share}?id=${a.id}">اشتراک‌گذاری</a><button class="btn del" data-act="delArticle">حذف مقاله</button>` : "";
    const st = getStatus(a.id, u.id).status;
    $("#statusBox").innerHTML = `<span class="badge b-${st}">${STATUS[st]}</span> ` + NEXT[st].map(([to, t]) => `<button class="btn sm sec" data-act="status" data-to="${to}">${t}</button>`).join(" ");
    $("#othersBox").hidden = !own;
    if (own) {
      const sh = T.shares.filter(s => s.article_id == a.id);
      $("#othersRows").innerHTML = sh.length ? sh.map(s => { const x = getStatus(a.id, s.user_id).status; return `<tr><td data-l="کاربر">${esc(userName(s.user_id))}</td><td data-l="وضعیت"><span class="badge b-${x}">${STATUS[x]}</span></td></tr>`; }).join("") : `<tr><td colspan="2" class="empty">این مقاله با کسی به اشتراک گذاشته نشده</td></tr>`;
    }
    const sm = T.summaries.find(s => s.article_id == a.id);
    $("#summaryAction").innerHTML = own ? `<a class="btn sm" href="${U.summary}?id=${a.id}">${sm ? "ویرایش خلاصه" : "نوشتن خلاصه"}</a>` : "";
    $("#summaryBox").innerHTML = sm ? `<p style="white-space:pre-wrap">${esc(sm.text)}</p>${sm.attachment ? `<p class="hint">فایل ضمیمه: ${esc(sm.attachment)}</p>` : ""}<p class="hint">آخرین ویرایش: ${fd(sm.updated_at)}</p>` : `<p class="empty">هنوز خلاصه‌ای نوشته نشده</p>`;
    const notes = T.notes.filter(n => n.article_id == a.id && n.user_id == u.id);
    $("#noteList").innerHTML = notes.length ? notes.map(n => `<div class="item"><div class="txt">${esc(n.text)}</div><small>${fd(n.created_at)}</small>
      <div class="actions" style="margin-top:4px"><button class="btn sm sec" data-act="edit" data-t="notes" data-id="${n.id}">ویرایش</button><button class="btn sm del" data-act="del" data-t="notes" data-id="${n.id}">حذف</button></div></div>`).join("") : `<p class="empty">یادداشتی ندارید</p>`;
    const cm = T.comments.filter(c => c.article_id == a.id).sort((x, y) => x.id - y.id);
    const pages = Math.max(1, Math.ceil(cm.length / CPER)); if (cpage > pages) cpage = pages;
    const cmPage = cm.slice((cpage - 1) * CPER, cpage * CPER);
    pager($("#commentPager"), cm.length, cpage, CPER, p => { cpage = p; render(); });
    $("#commentList").innerHTML = cm.length ? cmPage.map(c => `<div class="item"><b>${esc(userName(c.author_id))}</b> <small>${fd(c.created_at)}</small><div class="txt">${esc(c.text)}</div><div class="actions" style="margin-top:4px">
      ${c.author_id == u.id ? `<button class="btn sm sec" data-act="edit" data-t="comments" data-id="${c.id}">ویرایش</button>` : ""}
      ${c.author_id == u.id || own ? `<button class="btn sm del" data-act="del" data-t="comments" data-id="${c.id}">حذف</button>` : ""}</div></div>`).join("") : `<p class="empty">هنوز نظری ثبت نشده</p>`;
    const can = own || acc === "comment";
    $("#commentForm").hidden = !can; $("#commentHint").textContent = can ? "" : "سطح دسترسی شما فقط مشاهده است و نظر نمی‌توانید بنویسید";
  }
  function add(table, input, extra) {
    const t = val(input); if (!t) { flash("متن را وارد کنید", "error"); return; }
    T[table].push({ id: nextId(table), article_id: a.id, text: t, created_at: today(), ...extra });
    if (table === "comments") cpage = 1e9;
    save(table); $("#" + input).value = ""; flash("ثبت شد"); render();
  }
  $("#noteForm").onsubmit = e => { e.preventDefault(); add("notes", "noteText", { user_id: u.id }); };
  $("#commentForm").onsubmit = e => { e.preventDefault(); if (own || acc === "comment") add("comments", "commentText", { author_id: u.id }); };
  $("#content").onclick = e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act, t = b.dataset.t, id = b.dataset.id, item = b.closest(".item");
    if (act === "status") {
      const r = getStatus(a.id, u.id);
      if (!NEXT[r.status].some(x => x[0] === b.dataset.to)) { flash("این انتقال وضعیت مجاز نیست", "error"); return; }
      r.status = b.dataset.to; r.updated_at = today(); save("reading_statuses"); flash("وضعیت مطالعه تغییر کرد"); render();
    } else if (act === "del") {
      if (!confirm("آیا از حذف مطمئن هستید؟")) return;
      T[t] = T[t].filter(x => x.id != id); save(t); flash("حذف شد", "warning"); render();
    } else if (act === "edit") {
      const r = byId(t, id);
      item.querySelector(".txt").innerHTML = `<input value="${esc(r.text)}">`;
      item.querySelector(".actions").innerHTML = `<button class="btn sm" data-act="saveEdit" data-t="${t}" data-id="${id}">ذخیره</button><button class="btn sm sec" data-act="cancel">انصراف</button>`;
    } else if (act === "saveEdit") {
      const v = item.querySelector("input").value.trim(); if (!v) { flash("متن نمی‌تواند خالی باشد", "error"); return; }
      byId(t, id).text = v; save(t); flash("ویرایش شد"); render();
    } else if (act === "cancel") render();
    else if (act === "delArticle") {
      if (!confirm("با حذف مقاله همه اشتراک‌ها و نظرها و خلاصه و یادداشت‌های آن هم پاک می‌شود. ادامه می‌دهید؟")) return;
      ["reading_statuses", "summaries", "notes", "shares", "comments"].forEach(n => { T[n] = T[n].filter(x => x.article_id != a.id); save(n); });
      T.articles = T.articles.filter(x => x.id != a.id); save("articles");
      go(U.list, "مقاله و اطلاعات وابسته به آن حذف شد", "warning");
    }
  };
  render();
}

/* ---------- فرم خلاصه ---------- */
function summaryPage() {
  const a = getArticle(true); if (!a) return;
  const sm = T.summaries.find(s => s.article_id == a.id), back = `${U.detail}?id=${a.id}`;
  $("#backLink").href = back; $("#backLink").textContent = a.title; $("#cancelLink").href = back;
  if (sm) { $("#sumTitle").textContent = "ویرایش خلاصه"; $("#text").value = sm.text; if (sm.attachment) $("#oldAtt").textContent = "- فایل فعلی: " + sm.attachment; }
  $("#summaryForm").onsubmit = e => {
    e.preventDefault();
    const text = val("text"), f = $("#attachment").files[0], err = {};
    if (!text) err.text = "متن خلاصه را بنویسید";
    const fe = fileError(f, ["application/pdf", "image/*"], 5); if (fe) err.attachment = fe;
    if (showErrors(e.target, err)) return;
    if (sm) { sm.text = text; sm.updated_at = today(); if (f) sm.attachment = f.name; }
    else T.summaries.push({ id: nextId("summaries"), article_id: a.id, text, attachment: f ? f.name : "", updated_at: today() });
    save("summaries"); go(back, "خلاصه ذخیره شد");
  };
}

/* ---------- اشتراک گذاری ---------- */
function sharePage() {
  const a = getArticle(true); if (!a) return;
  $("#backLink").href = `${U.detail}?id=${a.id}`; $("#backLink").textContent = a.title; $("#shTitle").textContent = "اشتراک‌گذاری: " + a.title;
  function render() {
    const sh = T.shares.filter(s => s.article_id == a.id);
    $("#shareRows").innerHTML = sh.length ? sh.map(s => `<tr><td data-l="کاربر">${esc(userName(s.user_id))}</td>
      <td data-l="دسترسی"><select data-id="${s.id}" class="acc"><option value="view" ${s.access === "view" ? "selected" : ""}>فقط مشاهده</option><option value="comment" ${s.access === "comment" ? "selected" : ""}>مشاهده و نظر</option></select></td>
      <td data-l="تاریخ">${fd(s.created_at)}</td><td data-l="عملیات"><button class="btn sm del" data-id="${s.id}">لغو اشتراک</button></td></tr>`).join("")
      : `<tr><td colspan="4" class="empty">هنوز اشتراکی ساخته نشده</td></tr>`;
  }
  $("#shareForm").onsubmit = e => {
    e.preventDefault();
    const n = val("uname"), r = T.users.find(x => x.username === n && x.role === "user"), err = {};
    if (!n) err.uname = "نام کاربری گیرنده را وارد کنید";
    else if (!r) err.uname = "کاربری با این نام کاربری ثبت‌نام نکرده";
    else if (r.id == a.owner_id) err.uname = "اشتراک با خودتان ممکن نیست";
    else if (!r.is_active) err.uname = "این کاربر غیرفعال است";
    else if (T.shares.some(s => s.article_id == a.id && s.user_id == r.id)) err.uname = "این مقاله قبلا با این کاربر اشتراک شده؛ سطح دسترسی را از جدول تغییر دهید";
    if (showErrors(e.target, err)) return;
    T.shares.push({ id: nextId("shares"), article_id: a.id, user_id: r.id, access: $("#access").value, created_at: today() }); save("shares");
    getStatus(a.id, r.id); $("#uname").value = ""; flash("مقاله با " + n + " به اشتراک گذاشته شد"); render();
  };
  $("#shareRows").onchange = e => {
    if (!e.target.classList.contains("acc")) return;
    byId("shares", e.target.dataset.id).access = e.target.value; save("shares"); flash("سطح دسترسی تغییر کرد");
  };
  $("#shareRows").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const s = byId("shares", b.dataset.id);
    if (!confirm("با لغو اشتراک، وضعیت مطالعه و یادداشت‌های این کاربر برای مقاله پاک می‌شود ولی نظرهایش می‌ماند. ادامه می‌دهید؟")) return;
    T.shares = T.shares.filter(x => x.id != s.id); save("shares");
    T.reading_statuses = T.reading_statuses.filter(x => !(x.article_id == a.id && x.user_id == s.user_id)); save("reading_statuses");
    T.notes = T.notes.filter(x => !(x.article_id == a.id && x.user_id == s.user_id)); save("notes");
    flash("اشتراک لغو شد", "warning"); render();
  };
  render();
}

/* ---------- پنل ادمین ---------- */
function adminUsersPage() {
  let cur = 1; const PER = 6;
  function render() {
    const q = val("uq").toLowerCase(), list = T.users.filter(u => u.username.toLowerCase().includes(q));
    $("#rows").innerHTML = list.slice((cur - 1) * PER, cur * PER).map(u => `<tr><td data-l="نام کاربری">${esc(u.username)}${u.role === "admin" ? " (ادمین)" : ""}</td><td data-l="ایمیل">${esc(u.email)}</td>
      <td data-l="تاریخ ثبت‌نام">${fd(u.date_joined)}</td><td data-l="وضعیت"><span class="badge ${u.is_active ? "b-done" : "b-off"}">${u.is_active ? "فعال" : "غیرفعال"}</span></td>
      <td data-l="عملیات">${u.role === "admin" ? "-" : `<button class="btn sm ${u.is_active ? "del" : ""}" data-id="${u.id}">${u.is_active ? "غیرفعال کردن" : "فعال کردن"}</button>`}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">کاربری پیدا نشد</td></tr>`;
    pager($("#pager"), list.length, cur, PER, p => { cur = p; render(); });
  }
  $("#uq").oninput = () => { cur = 1; render(); };
  $("#rows").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const u = byId("users", b.dataset.id);
    if (u.is_active && !confirm("کاربر غیرفعال شود؟ اطلاعات او پاک نمی‌شود.")) return;
    u.is_active = !u.is_active; save("users"); flash(u.is_active ? "کاربر فعال شد" : "کاربر غیرفعال شد", u.is_active ? "success" : "warning"); render();
  };
  render();
}
function adminCategoriesPage() {
  const f = $("#catForm"); let cur = 1; const PER = 5;
  function reset() { $("#catId").value = ""; $("#catName").value = ""; $("#catBtn").textContent = "افزودن"; $("#catCancel").hidden = true; }
  function render() {
    const pages = Math.max(1, Math.ceil(T.categories.length / PER)); if (cur > pages) cur = pages;
    pager($("#pager"), T.categories.length, cur, PER, p => { cur = p; render(); });
    $("#rows").innerHTML = T.categories.slice((cur - 1) * PER, cur * PER).map(c => `<tr><td data-l="نام">${esc(c.name)}</td><td data-l="تعداد مقاله">${T.articles.filter(a => a.category_id == c.id).length}</td>
      <td data-l="عملیات"><button class="btn sm sec" data-act="edit" data-id="${c.id}">ویرایش</button> <button class="btn sm del" data-act="del" data-id="${c.id}">حذف</button></td></tr>`).join("") || `<tr><td colspan="3" class="empty">دسته‌بندی‌ای نیست</td></tr>`;
  }
  f.onsubmit = e => {
    e.preventDefault();
    const n = val("catName"), id = $("#catId").value, err = {};
    if (!n) err.catName = "نام دسته‌بندی را وارد کنید";
    else if (T.categories.some(c => c.name === n && c.id != id)) err.catName = "این دسته‌بندی قبلا ساخته شده";
    if (showErrors(f, err)) return;
    if (id) byId("categories", id).name = n; else T.categories.push({ id: nextId("categories"), name: n });
    save("categories"); flash(id ? "دسته‌بندی ویرایش شد" : "دسته‌بندی ساخته شد"); reset(); render();
  };
  $("#catCancel").onclick = reset;
  $("#rows").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const c = byId("categories", b.dataset.id);
    if (b.dataset.act === "edit") { $("#catId").value = c.id; $("#catName").value = c.name; $("#catBtn").textContent = "ذخیره"; $("#catCancel").hidden = false; $("#catName").focus(); return; }
    if (T.articles.some(a => a.category_id == c.id)) { flash("دسته‌بندی که مقاله دارد حذف نمی‌شود", "error"); return; }
    if (!confirm("دسته‌بندی حذف شود؟")) return;
    T.categories = T.categories.filter(x => x.id != c.id); save("categories"); flash("دسته‌بندی حذف شد", "warning"); render();
  };
  render();
}
function adminCommentsPage() {
  let cur = 1; const PER = 6;
  function render() {
    const q = val("cq").toLowerCase();
    const list = T.comments.filter(c => c.text.toLowerCase().includes(q) || userName(c.author_id).toLowerCase().includes(q)).sort((x, y) => y.id - x.id);
    const pages = Math.max(1, Math.ceil(list.length / PER)); if (cur > pages) cur = pages;
    $("#rows").innerHTML = list.slice((cur - 1) * PER, cur * PER).map(c => `<tr><td data-l="نویسنده">${esc(userName(c.author_id))}</td>
      <td data-l="مقاله">${esc((byId("articles", c.article_id) || {}).title || "-")}</td><td data-l="متن نظر">${esc(c.text)}</td><td data-l="تاریخ">${fd(c.created_at)}</td>
      <td data-l="عملیات"><button class="btn sm del" data-id="${c.id}">حذف</button></td></tr>`).join("") || `<tr><td colspan="5" class="empty">نظری پیدا نشد</td></tr>`;
    pager($("#pager"), list.length, cur, PER, p => { cur = p; render(); });
  }
  $("#cq").oninput = () => { cur = 1; render(); };
  $("#rows").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (!confirm("این نظر حذف شود؟")) return;
    T.comments = T.comments.filter(x => x.id != b.dataset.id); save("comments"); flash("نظر حذف شد", "warning"); render();
  };
  render();
}
function adminReportsPage() {
  const count = (arr, keyFn) => { const m = {}; arr.forEach(x => { const k = keyFn(x); m[k] = (m[k] || 0) + 1; }); return m; };
  const month = d => d.slice(0, 7), mLabel = k => new Date(k + "-15").toLocaleDateString("fa-IR", { year: "numeric", month: "long" });
  const sorted = m => Object.entries(m).sort((x, y) => x[0].localeCompare(y[0]));
  function tbl(title, heads, rows, bar) {
    const max = Math.max(1, ...rows.map(r => r[r.length - 1]));
    return `<div class="card"><h2>${title}</h2><div class="tbl-wrap"><table class="stack"><thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}${bar ? "<th></th>" : ""}</tr></thead><tbody>` +
      (rows.length ? rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${heads[i]}">${esc(c)}</td>`).join("")}${bar ? `<td><div class="bar" style="width:${Math.round(r[r.length - 1] / max * 100)}%"></div></td>` : ""}</tr>`).join("") : `<tr><td colspan="${heads.length}" class="empty">داده‌ای نیست</td></tr>`) + `</tbody></table></div></div>`;
  }
  const r1 = sorted(count(T.users.filter(u => u.role === "user"), u => month(u.date_joined))).map(([k, v]) => [mLabel(k), v]);
  const r2 = T.categories.map(c => [c.name, T.articles.filter(a => a.category_id == c.id).length]);
  const r3 = T.categories.map(c => [c.name, T.reading_statuses.filter(s => s.status === "done" && (byId("articles", s.article_id) || {}).category_id == c.id).length]);
  const act = {};
  T.users.filter(u => u.role === "user").forEach(u => act[u.id] = { s: 0, c: 0 });
  T.summaries.forEach(s => { const a = byId("articles", s.article_id); if (a && act[a.owner_id]) act[a.owner_id].s++; });
  T.comments.forEach(c => { if (act[c.author_id]) act[c.author_id].c++; });
  const r4 = Object.entries(act).map(([id, v]) => [userName(id), v.s, v.c, v.s + v.c]).sort((x, y) => y[3] - x[3]).slice(0, 10);
  const r5 = sorted(count(T.shares, s => month(s.created_at))).map(([k, v]) => [mLabel(k), v]);
  $("#reports").innerHTML = tbl("گزارش ۱: تعداد کاربران ثبت‌نام شده در هر ماه", ["ماه", "تعداد"], r1, true) +
    tbl("گزارش ۲: تعداد مقاله‌ها در هر دسته‌بندی", ["دسته‌بندی", "تعداد"], r2, true) +
    tbl("گزارش ۳: تعداد مقاله‌های تمام شده در هر دسته‌بندی", ["دسته‌بندی", "تعداد تمام شده"], r3, true) +
    tbl("گزارش ۴: فعال‌ترین کاربران (ده نفر اول)", ["کاربر", "تعداد خلاصه", "تعداد نظر", "مجموع"], r4, true) +
    tbl("گزارش ۵: تعداد اشتراک‌های ساخته شده در هر ماه", ["ماه", "تعداد اشتراک"], r5, true);
}

/* ---------- شروع کار: محافظ دسترسی و ناوبری ---------- */
(async function init() {
  await loadData();
  let u = me();
  if (u && !u.is_active) { localStorage.removeItem("ps_session"); u = null; }
  const need = document.body.dataset.access;
  if (need === "guest" && u) return go(u.role === "admin" ? U.reports : U.list);
  if (need !== "guest" && !u) return go(U.login, "ابتدا وارد حساب خود شوید", "warning");
  if (need === "user" && u.role === "admin") return go(U.reports, "ادمین به صفحات کاربران دسترسی ندارد", "warning");
  if (need === "admin" && u.role !== "admin") return go(U.list, "این بخش فقط برای ادمین است", "error");
  const role = u ? u.role : "guest";
  $$("[data-role]").forEach(e => e.hidden = !e.dataset.role.split(" ").includes(role));
  if (u) $("#who").textContent = "👤 " + u.username;
  $$("#nav a").forEach(a => {
    const same = a.pathname === location.pathname, sub = a.pathname === U.list && ["detail", "summary_form", "share"].includes(page);
    if (same || sub) { a.classList.add("active"); a.setAttribute("aria-current", "page"); }
  });
  $("#navToggle").onclick = () => $("#nav").classList.toggle("open");
  $("#logoutBtn").onclick = () => { localStorage.removeItem("ps_session"); go(U.login, "از حساب خارج شدید"); };
  $("#resetBtn").onclick = () => {
    if (!confirm("همه تغییرات پاک شود و داده‌های نمونه برگردد؟")) return;
    Object.keys(localStorage).filter(k => k.startsWith("ps_")).forEach(k => localStorage.removeItem(k));
    go(U.login, "داده‌های نمونه بازنشانی شد", "warning");
  };
  const fl = sessionStorage.getItem("ps_flash");
  if (fl) { sessionStorage.removeItem("ps_flash"); flash(...JSON.parse(fl)); }
  const pages = { login: loginPage, register: registerPage, list: listPage, article_form: articleFormPage, detail: detailPage, summary_form: summaryPage, share: sharePage, admin_users: adminUsersPage, admin_categories: adminCategoriesPage, admin_comments: adminCommentsPage, admin_reports: adminReportsPage };
  if (pages[page]) pages[page]();
})();
