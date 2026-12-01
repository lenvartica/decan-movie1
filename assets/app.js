/* Decan Movies - app logic (vanilla JS, no build step) */
(() => {
"use strict";
const cfg = window.DECAN;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const year = (d) => (d ? d.slice(0, 4) : "TBA");
const fmtDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "TBA");
const fmtRun = (m) => (m ? `${Math.floor(m / 60)}h ${m % 60}m` : "");
const fmtMoney = (n) => (n > 0 ? "$" + n.toLocaleString() : "N/A");
const img = (p, size) => (p ? `${cfg.IMG_BASE}/${size}${p}` : "");
const today = () => new Date().toISOString().slice(0, 10);

/* ---------------- Toast ---------------- */
let toastT;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 2600);
}

/* ---------------- API ---------------- */
const cache = new Map();
async function fetchJSON(url, tries = 2) {
  let err;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(url, { signal: ctl.signal });
      clearTimeout(to);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (e) {
      clearTimeout(to);
      err = e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw err;
}
function api(path, params = {}) {
  const u = new URL(cfg.API_BASE + path);
  u.searchParams.set("language", cfg.LANG);
  Object.entries(params).forEach(([k, v]) => v !== "" && v != null && u.searchParams.set(k, v));
  const key = u.href;
  if (!cache.has(key)) {
    const p = fetchJSON(key);
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return cache.get(key);
}

/* ---------------- Watchlist ---------------- */
const WL_KEY = "decan_watchlist_v1";
let wl = [];
try { wl = JSON.parse(localStorage.getItem(WL_KEY) || "[]"); } catch { wl = []; }
const inWL = (id) => wl.some((m) => m.id === id);
function saveWL() {
  try { localStorage.setItem(WL_KEY, JSON.stringify(wl)); } catch {}
  const c = $("#wlCount");
  c.textContent = wl.length || "";
  c.dataset.n = wl.length;
}
function toggleWL(m) {
  const slim = { id: m.id, title: m.title, poster_path: m.poster_path, vote_average: m.vote_average, release_date: m.release_date, overview: m.overview };
  if (inWL(m.id)) { wl = wl.filter((x) => x.id !== m.id); toast("Removed from My List"); }
  else { wl.unshift(slim); toast("Added to My List"); }
  saveWL();
  $$(`.save[data-id="${m.id}"]`).forEach((b) => { b.classList.toggle("on", inWL(m.id)); b.setAttribute("aria-pressed", inWL(m.id)); });
  $$(`.wl-btn[data-id="${m.id}"]`).forEach((b) => (b.textContent = inWL(m.id) ? "Remove from My List" : "+ My List"));
  if (currentKey === "watchlist") renderBase("/watchlist", true);
}
const store = new Map(); // id -> movie object seen
const remember = (m) => { store.set(m.id, m); return m; };

/* ---------------- Cards ---------------- */
const BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
function card(m, opts = {}) {
  remember(m);
  const el = document.createElement("div");
  el.className = "card";
  el.tabIndex = 0;
  el.setAttribute("role", "link");
  el.dataset.id = m.id;
  const sc = m.vote_average ? m.vote_average.toFixed(1) : "NR";
  const low = m.vote_average && m.vote_average < 5.5 ? " low" : "";
  const p = m.poster_path;
  const poster = p
    ? `<img class="lz" loading="lazy" alt="${esc(m.title)} poster" src="${img(p, "w342")}" srcset="${img(p, "w185")} 185w, ${img(p, "w342")} 342w, ${img(p, "w500")} 500w" sizes="(max-width:720px) 140px, 190px">`
    : `<div class="noimg">${esc(m.title)}</div>`;
  el.innerHTML = `
    <div class="poster">${poster}
      <span class="score${low}">&#9733; ${sc}</span>
      <button class="save${inWL(m.id) ? " on" : ""}" data-id="${m.id}" aria-label="Toggle My List" aria-pressed="${inWL(m.id)}">${BOOK}</button>
    </div>
    ${opts.rank ? `<span class="rank">${opts.rank}</span>` : ""}
    <div class="ctitle">${esc(m.title)}</div>
    <div class="csub">${year(m.release_date)}</div>`;
  return el;
}
function skeletons(n = 8) { return Array.from({ length: n }, () => '<div class="skel skel-card"></div>').join(""); }

document.addEventListener("load", (e) => { if (e.target.classList && e.target.classList.contains("lz")) e.target.classList.remove("lz"); }, true);
document.addEventListener("error", (e) => {
  const t = e.target;
  if (t.tagName === "IMG" && t.classList.contains("lz")) {
    const d = document.createElement("div");
    d.className = "noimg";
    d.textContent = t.alt.replace(/ poster$/, "");
    t.replaceWith(d);
  }
}, true);

/* ---------------- Config links ---------------- */
function initLinks() {
  $$("[data-link]").forEach((a) => {
    const k = a.dataset.link;
    a.href = k === "EMAIL" ? `mailto:${cfg.EMAIL}?subject=${encodeURIComponent("Decan Movies")}` : cfg[k];
  });
  $("#footMail").textContent = cfg.EMAIL;
  $("#yr").textContent = new Date().getFullYear();
  const apk = $("#apkBtn");
  apk.href = cfg.APK_URL;
  apk.setAttribute("download", cfg.APK_NAME);
  checkApk(apk);
}
async function checkApk(btn) {
  const meta = $("#apkMeta");
  // Externally hosted APK (GitHub Releases, R2...): cannot be checked from the browser, so just trust the link.
  if (new URL(cfg.APK_URL, location.href).origin !== location.origin) {
    meta.textContent = `File: ${cfg.APK_NAME} · Android 5.0+`;
    return;
  }
  try {
    const r = await fetch(cfg.APK_URL, { method: "HEAD" });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || type.includes("text/html")) throw new Error("missing");
    const len = +r.headers.get("content-length");
    meta.textContent = `File: ${cfg.APK_NAME}${len ? " · " + (len / 1048576).toFixed(1) + " MB" : ""} · Android 5.0+`;
  } catch {
    if (location.protocol === "file:") return;
    meta.textContent = "The app file is being uploaded. Join the WhatsApp group to be notified when it is live.";
    btn.addEventListener("click", (e) => { e.preventDefault(); toast("APK not uploaded yet. Check back soon!"); });
  }
}

/* ---------------- Genres ---------------- */
let genres = [];
const GCOL = [["#118a39", "#0a0a0a"], ["#b81b23", "#0a0a0a"], ["#19b24b", "#0b3d1a"], ["#e3262f", "#4a0b0f"]];
async function loadGenres() {
  if (genres.length) return genres;
  try { genres = (await api("/3/genre/movie/list")).genres || []; } catch { genres = []; }
  return genres;
}

/* ---------------- Lists ---------------- */
const LISTS = {
  "trending-day": { title: "Trending Today", sub: "What everyone is watching right now.", path: "/3/trending/movie/day" },
  "trending-week": { title: "Trending This Week", sub: "The most watched movies of the week.", path: "/3/trending/movie/week" },
  now_playing: { title: "Now Playing", sub: "In cinemas right now.", path: "/3/movie/now_playing" },
  popular: { title: "Popular", sub: "Popular movies across the world.", path: "/3/movie/popular" },
  top_rated: { title: "Top Rated", sub: "The highest rated movies of all time.", path: "/3/movie/top_rated" },
  upcoming: { title: "Upcoming", sub: "Coming soon to a screen near you.", path: "/3/movie/upcoming" }
};

/* ---------------- Home ---------------- */
let heroTimer, heroIdx = 0, heroItems = [];
function buildHero(items) {
  heroItems = items.filter((m) => m.backdrop_path).slice(0, 6);
  const hero = $("#hero");
  if (!heroItems.length) { hero.innerHTML = ""; hero.style.minHeight = "0"; return; }
  hero.innerHTML = heroItems.map((m, i) => `
    <div class="slide${i === 0 ? " on" : ""}" data-i="${i}">
      <div class="slide-bg" style="background-image:url('${img(m.backdrop_path, "w1280")}')"></div>
      <div class="wrap slide-in"><div class="slide-txt">
        <span class="badge">&#128293; Trending #${i + 1}</span>
        <h2>${esc(m.title)}</h2>
        <div class="meta"><span class="rate">&#9733; ${m.vote_average ? m.vote_average.toFixed(1) : "NR"}</span><span>${year(m.release_date)}</span><span>${(m.genre_ids || []).slice(0, 3).map((id) => esc((genres.find((g) => g.id === id) || {}).name || "")).filter(Boolean).join(" &bull; ")}</span></div>
        <p>${esc(m.overview || "")}</p>
        <div class="acts">
          <button class="btn btn-red" data-open="${m.id}" data-play="1">&#9654; Watch Trailer</button>
          <button class="btn btn-ghost" data-open="${m.id}">Details</button>
          <button class="btn btn-green wl-btn" data-wl="${m.id}" data-id="${m.id}">${inWL(m.id) ? "Remove from My List" : "+ My List"}</button>
        </div>
      </div></div>
    </div>`).join("") +
    `<button class="hero-nav prev" aria-label="Previous">&#8249;</button><button class="hero-nav next" aria-label="Next">&#8250;</button>
     <div class="dots">${heroItems.map((_, i) => `<button class="${i === 0 ? "on" : ""}" data-dot="${i}" aria-label="Slide ${i + 1}"></button>`).join("")}</div>`;
  heroIdx = 0;
  clearInterval(heroTimer);
  heroTimer = setInterval(() => { if (!$("#viewHome").hidden && !hero.matches(":hover") && !document.hidden) goHero(heroIdx + 1); }, 7000);
}
function goHero(i) {
  const n = heroItems.length;
  if (!n) return;
  heroIdx = (i + n) % n;
  $$("#hero .slide").forEach((s, k) => s.classList.toggle("on", k === heroIdx));
  $$("#hero .dots button").forEach((d, k) => d.classList.toggle("on", k === heroIdx));
}

const HOME_ROWS = [
  { key: "now_playing", rank: false },
  { key: "trending-week", rank: true },
  { key: "popular" },
  { key: "top_rated", rank: true },
  { key: "upcoming" },
  { genre: 28, title: "Action Packed" },
  { genre: 35, title: "Comedy Night" },
  { genre: 27, title: "Horror Picks" },
  { genre: 878, title: "Sci-Fi Worlds" },
  { genre: 16, title: "Animation" },
  { genre: 18, title: "Drama Collection" }
];
let homeBuilt = false;
async function buildHome() {
  if (homeBuilt) return;
  homeBuilt = true;
  await loadGenres();
  const rows = $("#rows");
  rows.innerHTML = "";
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); e.target._load(); } }), { rootMargin: "400px" })
    : null;

  // Hero + trending today row first
  api(LISTS["trending-day"].path).then((d) => {
    buildHero(d.results);
    $("#stTrend").textContent = d.results.length;
    $("#stats").hidden = false;
    const sec = makeRow({ key: "trending-day", rank: true }, rows, true);
    sec._fill(d);
    rows.prepend(sec);
  }).catch(() => { $("#hero").innerHTML = `<div class="wrap empty"><b>Could not load movies</b>Check your connection and try again.<br><button class="btn btn-red" onclick="location.reload()">Retry</button></div>`; });

  HOME_ROWS.forEach((r) => {
    const sec = makeRow(r, rows);
    if (io) io.observe(sec); else sec._load();
  });
  api(LISTS.top_rated.path).then((d) => { const best = Math.max(...d.results.map((m) => m.vote_average || 0)); $("#stTop").textContent = best.toFixed(1); }).catch(() => {});
  api(LISTS.upcoming.path).then((d) => { $("#stSoon").textContent = d.results.length; }).catch(() => {});
  $("#stats div:nth-child(1) span").textContent = "Trending today";
  $("#stats div:nth-child(2) span").textContent = "Top score";
  $("#stats div:nth-child(3) span").textContent = "Upcoming";
}
function makeRow(r, parent, noAppend) {
  const L = r.key ? LISTS[r.key] : null;
  const title = L ? L.title : r.title;
  const href = L ? `#/list/${r.key}` : `#/genre/${r.genre}`;
  const sec = document.createElement("section");
  sec.className = "row";
  sec.innerHTML = `<div class="row-head"><h2>${esc(title)}</h2><a href="${href}">See all &rarr;</a></div><div class="scroller">${skeletons(8)}</div>`;
  const sc = $(".scroller", sec);
  sec._fill = (d) => {
    sc.innerHTML = "";
    d.results.filter((m) => m.poster_path).slice(0, 20).forEach((m, i) => sc.appendChild(card(m, r.rank ? { rank: i + 1 } : {})));
    if (!sc.children.length) sec.remove();
  };
  sec._load = () => {
    const req = L ? api(L.path) : api("/3/discover/movie", { with_genres: r.genre, sort_by: "popularity.desc", include_adult: "false", "vote_count.gte": 100 });
    req.then(sec._fill).catch(() => { sc.innerHTML = `<div class="muted">Could not load. <a class="g" href="javascript:location.reload()">Retry</a></div>`; });
  };
  if (!noAppend) parent.appendChild(sec);
  return sec;
}

/* ---------------- Grid view ---------------- */
let gridState = null;
function showView(name) {
  ["Home", "Grid", "Genres"].forEach((n) => { $("#view" + n).hidden = n !== name; });
}
function setupGrid({ title, sub, fetcher, tools, chips, emptyMsg }) {
  showView("Grid");
  $("#gridTitle").textContent = title;
  $("#gridSub").textContent = sub || "";
  const tl = $("#gridTools");
  tl.innerHTML = "";
  if (tools) tools(tl);
  const ch = $("#gridChips");
  ch.innerHTML = chips || "";
  $("#grid").innerHTML = "";
  $("#empty").hidden = true;
  $("#moreWrap").hidden = true;
  const st = (gridState = { page: 0, total: 1, seen: new Set(), loading: false, fetcher, emptyMsg });
  loadMore(st);
}
async function loadMore(st) {
  if (st.loading || st.page >= st.total) return;
  st.loading = true;
  const grid = $("#grid");
  const btn = $("#moreBtn");
  btn.textContent = "Loading...";
  let ph;
  if (st.page === 0) { grid.innerHTML = Array.from({ length: 12 }, () => '<div class="skel" style="aspect-ratio:2/3"></div>').join(""); ph = true; }
  try {
    const d = await st.fetcher(st.page + 1);
    if (st !== gridState) return;
    if (ph) grid.innerHTML = "";
    st.page = d.page || st.page + 1;
    st.total = Math.min(d.total_pages || 1, 500);
    let added = 0;
    (d.results || []).forEach((m) => {
      if (st.seen.has(m.id) || m.adult) return;
      st.seen.add(m.id);
      grid.appendChild(card(m));
      added++;
    });
    if (st.page === 1 && !added) {
      const e = $("#empty");
      e.hidden = false;
      e.innerHTML = st.emptyMsg || "<b>No movies found</b>Try a different search.";
    }
    if (d.total_results != null && st.page === 1 && added) $("#gridSub").textContent = ($("#gridSub").textContent ? $("#gridSub").textContent + " " : "") + (d.total_results > 9999 ? "" : `${d.total_results.toLocaleString()} results`);
  } catch (e) {
    if (st !== gridState) return;
    if (ph) grid.innerHTML = "";
    const em = $("#empty");
    em.hidden = false;
    em.innerHTML = `<b>Something went wrong</b>We could not load movies right now.<br><button class="btn btn-red" id="retry">Try again</button>`;
    $("#retry").onclick = () => { em.hidden = true; st.loading = false; loadMore(st); };
  } finally {
    st.loading = false;
    $("#moreWrap").hidden = st.page >= st.total;
    btn.textContent = "Load more";
  }
}
$("#moreBtn").addEventListener("click", () => gridState && loadMore(gridState));
// infinite scroll
if ("IntersectionObserver" in window) {
  new IntersectionObserver((es) => { if (es[0].isIntersecting && gridState && !$("#viewGrid").hidden) loadMore(gridState); }, { rootMargin: "500px" }).observe($("#moreWrap"));
}

function listChips(active) {
  return Object.entries(LISTS).map(([k, v]) => `<a class="chip${k === active ? " on" : ""}" href="#/list/${k}">${esc(v.title)}</a>`).join("");
}
function genreChips(active) {
  return genres.map((g) => `<a class="chip${String(g.id) === String(active) ? " on" : ""}" href="#/genre/${g.id}">${esc(g.name)}</a>`).join("");
}

/* ---------------- Router ---------------- */
let currentKey = "home", renderedHash = null, baseHash = "#/", baseReady = false;
const NAVKEY = { home: "home", "trending-day": "trending-week", "trending-week": "trending-week", popular: "popular", top_rated: "top_rated", upcoming: "upcoming", now_playing: "", genres: "genres", genre: "genres", watchlist: "watchlist", search: "" };

async function renderBase(path, force) {
  const parts = path.split("/").filter(Boolean);
  const [a, b] = parts;
  const sortSel = (cur) => (t) => {
    const s = document.createElement("select");
    s.setAttribute("aria-label", "Sort by");
    [["popularity.desc", "Most popular"], ["vote_average.desc", "Highest rated"], ["primary_release_date.desc", "Newest first"], ["revenue.desc", "Box office"]].forEach(([v, l]) => s.add(new Option(l, v, false, v === cur)));
    s.onchange = () => { sessionStorage.setItem("decan_sort", s.value); renderBase(path, true); };
    t.appendChild(s);
  };
  baseReady = true;
  if (!a) {
    currentKey = "home";
    document.title = "Decan Movies - Trending, Popular & Upcoming Movies";
    showView("Home");
    buildHome();
  } else if (a === "list" && LISTS[b]) {
    currentKey = b;
    const L = LISTS[b];
    document.title = `${L.title} - Decan Movies`;
    setupGrid({ title: L.title, sub: L.sub, chips: listChips(b), fetcher: (p) => api(L.path, { page: p }) });
  } else if (a === "search") {
    currentKey = "search";
    const q = decodeURIComponent(b || "").trim();
    document.title = `"${q}" - Decan Movies`;
    $("#q").value = q;
    setupGrid({
      title: `Results for "${q}"`, sub: "", fetcher: (p) => api("/3/search/movie", { query: q, page: p, include_adult: "false" }),
      emptyMsg: `<b>No movies found for "${esc(q)}"</b>Check the spelling or try another title.<br><a class="btn btn-green" href="#/list/popular">Browse popular movies</a>`
    });
  } else if (a === "genres") {
    currentKey = "genres";
    document.title = "Genres - Decan Movies";
    await loadGenres();
    showView("Genres");
    $("#genreGrid").innerHTML = genres.map((g, i) => { const c = GCOL[i % GCOL.length]; return `<a class="gcard" style="--c1:${c[0]};--c2:${c[1]}" href="#/genre/${g.id}"><span>${esc(g.name)}</span></a>`; }).join("");
  } else if (a === "genre") {
    currentKey = "genre";
    await loadGenres();
    const g = genres.find((x) => String(x.id) === b) || { name: "Genre" };
    const sort = sessionStorage.getItem("decan_sort") || "popularity.desc";
    document.title = `${g.name} Movies - Decan Movies`;
    setupGrid({
      title: `${g.name} Movies`, sub: "", chips: genreChips(b), tools: sortSel(sort),
      fetcher: (p) => api("/3/discover/movie", { with_genres: b, sort_by: sort, page: p, include_adult: "false", "vote_count.gte": sort === "vote_average.desc" ? 300 : 20, "primary_release_date.lte": sort === "primary_release_date.desc" ? today() : "" })
    });
  } else if (a === "watchlist") {
    currentKey = "watchlist";
    document.title = "My List - Decan Movies";
    setupGrid({
      title: "My List", sub: wl.length ? `${wl.length} saved on this device.` : "",
      tools: (t) => { if (wl.length) { const c = document.createElement("button"); c.className = "btn btn-ghost"; c.textContent = "Clear all"; c.onclick = () => { if (confirm("Remove all movies from My List?")) { wl = []; saveWL(); renderBase("/watchlist", true); } }; t.appendChild(c); } },
      fetcher: async () => ({ page: 1, total_pages: 1, results: wl }),
      emptyMsg: `<b>Your list is empty</b>Tap the bookmark on any poster to save it here.<br><a class="btn btn-green" href="#/">Discover movies</a>`
    });
  } else {
    location.replace("#/");
    return;
  }
  const nk = NAVKEY[currentKey] ?? "";
  $$("#nav a[data-route]").forEach((l) => l.classList.toggle("on", l.dataset.route === nk));
  renderedHash = "#" + path;
  if (!force) window.scrollTo({ top: 0 });
}

function route() {
  const h = location.hash || "#/";
  const path = h.slice(1) || "/";
  const parts = path.split("/").filter(Boolean);
  $("#nav").classList.remove("open");
  $("#burger").setAttribute("aria-expanded", "false");
  if (parts[0] === "movie" && /^\d+$/.test(parts[1] || "")) {
    if (!baseReady) renderBase("/");
    openMovie(+parts[1], sessionStorage.getItem("decan_play") === "1");
    sessionStorage.removeItem("decan_play");
    return;
  }
  closeModalUI();
  baseHash = h;
  if (renderedHash !== h) renderBase(path);
}
window.addEventListener("hashchange", route);

/* ---------------- Modal ---------------- */
const modal = $("#modal"), mBody = $("#modalBody");
let openToken = 0;
function closeModalUI() {
  if (modal.hidden) return;
  modal.hidden = true;
  mBody.innerHTML = "";
  document.body.style.overflow = "";
  openToken++;
}
function closeModal() {
  if (modal.hidden) return;
  if (location.hash.startsWith("#/movie/")) location.hash = baseHash || "#/";
  else closeModalUI();
}
modal.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeModal(); });

async function openMovie(id, play) {
  const token = ++openToken;
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  $("#modalCard").scrollTop = 0;
  mBody.innerHTML = `<div class="m-load"><div class="spin"></div>Loading movie...</div>`;
  try {
    const m = await api(`/3/movie/${id}`, { append_to_response: "videos,credits,similar", include_video_language: "en,null" });
    if (token !== openToken) return;
    renderMovie(m, play);
  } catch {
    if (token !== openToken) return;
    mBody.innerHTML = `<div class="m-load"><b>Could not load this movie.</b><br><br><button class="btn btn-red" id="mRetry">Try again</button></div>`;
    $("#mRetry").onclick = () => openMovie(id, play);
  }
}
function renderMovie(m, play) {
  remember({ id: m.id, title: m.title, poster_path: m.poster_path, vote_average: m.vote_average, release_date: m.release_date, overview: m.overview });
  const vids = ((m.videos || {}).results || []).filter((v) => v.site === "YouTube");
  const vid = vids.find((v) => v.type === "Trailer" && v.official) || vids.find((v) => v.type === "Trailer") || vids.find((v) => v.type === "Teaser") || vids[0];
  const cast = ((m.credits || {}).cast || []).slice(0, 14);
  const crew = (m.credits || {}).crew || [];
  const director = crew.filter((c) => c.job === "Director").map((c) => c.name).join(", ");
  const writers = [...new Set(crew.filter((c) => ["Writer", "Screenplay"].includes(c.job)).map((c) => c.name))].slice(0, 3).join(", ");
  const sim = (((m.similar || {}).results) || []).filter((x) => x.poster_path).slice(0, 14);
  const p = m.poster_path;
  const lang = (m.spoken_languages || []).map((l) => l.english_name).join(", ");
  const facts = [
    ["Release", fmtDate(m.release_date)], ["Runtime", fmtRun(m.runtime) || "N/A"], ["Status", m.status || "N/A"],
    ["Language", lang || "N/A"], ["Director", director || "N/A"], ["Writers", writers || "N/A"],
    ["Budget", fmtMoney(m.budget)], ["Revenue", fmtMoney(m.revenue)]
  ];
  mBody.innerHTML = `
    <div class="m-top"><div class="m-bd" ${m.backdrop_path ? `style="background-image:url('${img(m.backdrop_path, "w1280")}')"` : ""}></div>
      <div class="m-hd">
        <div class="poster">${p ? `<img alt="${esc(m.title)} poster" src="${img(p, "w500")}">` : `<div class="noimg">${esc(m.title)}</div>`}</div>
        <div class="m-info">
          <h2>${esc(m.title)} <span class="muted" style="font-weight:600;font-size:.6em">(${year(m.release_date)})</span></h2>
          ${m.tagline ? `<div class="tagline">${esc(m.tagline)}</div>` : ""}
          <div class="meta"><span class="rate">&#9733; ${m.vote_average ? m.vote_average.toFixed(1) : "NR"}</span><span>${(m.vote_count || 0).toLocaleString()} votes</span>${m.runtime ? `<span>${fmtRun(m.runtime)}</span>` : ""}</div>
          <div class="gen">${(m.genres || []).map((g) => `<span>${esc(g.name)}</span>`).join("")}</div>
          <div class="acts">
            ${vid ? `<button class="btn btn-red" id="mPlay">&#9654; Play Trailer</button>` : ""}
            <button class="btn btn-green wl-btn" data-wl="${m.id}" data-id="${m.id}">${inWL(m.id) ? "Remove from My List" : "+ My List"}</button>
            <button class="btn btn-ghost" id="mShare">Share</button>
          </div>
        </div>
      </div>
    </div>
    <div class="m-body">
      <h3>Overview</h3>
      <p>${esc(m.overview || "No overview available yet.")}</p>
      ${vid ? `<h3>Trailer</h3><div class="trailer" id="trailer" data-key="${esc(vid.key)}"><button id="tPlay" style="position:absolute;inset:0;width:100%;height:100%;display:grid;place-items:center;background:url('https://i.ytimg.com/vi/${esc(vid.key)}/hqdefault.jpg') center/cover" aria-label="Play trailer"><span style="width:76px;height:76px;border-radius:50%;background:var(--red);display:grid;place-items:center;font-size:2rem;box-shadow:0 0 0 10px rgba(227,38,47,.3)">&#9654;</span></button></div>` : ""}
      <h3>Details</h3>
      <div class="facts">${facts.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join("")}</div>
      ${cast.length ? `<h3>Top Cast</h3><div class="cast">${cast.map((c) => `<div class="person">${c.profile_path ? `<img loading="lazy" alt="${esc(c.name)}" src="${img(c.profile_path, "w185")}">` : `<div class="ph">${esc(c.name[0] || "?")}</div>`}<b>${esc(c.name)}</b><small>${esc(c.character || "")}</small></div>`).join("")}</div>` : ""}
      ${sim.length ? `<h3>More Like This</h3><div class="scroller" id="simRow"></div>` : ""}
      <div class="m-cta">
        <p><b>Watch more on your phone.</b> Download the free Decan Movies app and join our WhatsApp community for new release alerts.</p>
        <div class="acts"><a class="btn btn-green" href="${esc(cfg.APK_URL)}" download="${esc(cfg.APK_NAME)}">Download App</a><a class="btn btn-wa" href="${esc(cfg.WHATSAPP)}" target="_blank" rel="noopener">WhatsApp</a></div>
      </div>
      <p class="small muted" style="margin-top:14px"><a class="g" href="https://www.themoviedb.org/movie/${m.id}" target="_blank" rel="noopener">View on TMDB &rarr;</a></p>
    </div>`;
  const row = $("#simRow", mBody);
  if (row) sim.forEach((x) => row.appendChild(card(x)));
  const start = () => {
    const t = $("#trailer", mBody);
    if (!t) return;
    t.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.dataset.key)}?autoplay=1&rel=0" title="Trailer" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  };
  const tp = $("#tPlay", mBody);
  if (tp) tp.onclick = start;
  const mp = $("#mPlay", mBody);
  if (mp) mp.onclick = () => { $("#trailer", mBody).scrollIntoView({ behavior: "smooth", block: "center" }); start(); };
  $("#mShare", mBody).onclick = async () => {
    const url = location.origin + location.pathname + "#/movie/" + m.id;
    try { if (navigator.share) { await navigator.share({ title: m.title + " - Decan Movies", url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { toast(url); }
  };
  if (play && vid) setTimeout(() => mp && mp.click(), 250);
}

/* ---------------- Global events ---------------- */
document.addEventListener("click", (e) => {
  const t = e.target;
  const save = t.closest(".save");
  if (save) { e.stopPropagation(); const m = store.get(+save.dataset.id); if (m) toggleWL(m); return; }
  const wb = t.closest("[data-wl]");
  if (wb) { const m = store.get(+wb.dataset.wl); if (m) toggleWL(m); return; }
  const op = t.closest("[data-open]");
  if (op) { if (op.dataset.play) sessionStorage.setItem("decan_play", "1"); location.hash = "#/movie/" + op.dataset.open; return; }
  const cd = t.closest(".card");
  if (cd) { location.hash = "#/movie/" + cd.dataset.id; return; }
  const sc = t.closest("[data-scroll]");
  if (sc) { e.preventDefault(); closeModal(); const el = document.getElementById(sc.dataset.scroll); el && el.scrollIntoView({ behavior: "smooth" }); return; }
  const dot = t.closest("[data-dot]");
  if (dot) return goHero(+dot.dataset.dot);
  if (t.closest(".hero-nav.next")) return goHero(heroIdx + 1);
  if (t.closest(".hero-nav.prev")) return goHero(heroIdx - 1);
  if (!t.closest(".search")) $("#suggest").hidden = true;
});
document.addEventListener("keydown", (e) => {
  const tag = (document.activeElement || {}).tagName;
  if (e.key === "Escape") { closeModal(); $("#suggest").hidden = true; }
  if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag)) { e.preventDefault(); $("#q").focus(); }
  if ((e.key === "Enter" || e.key === " ") && document.activeElement.classList && document.activeElement.classList.contains("card")) { e.preventDefault(); location.hash = "#/movie/" + document.activeElement.dataset.id; }
  if (!modal.hidden || $("#viewHome").hidden) return;
  if (e.key === "ArrowRight" && !["INPUT", "SELECT"].includes(tag)) goHero(heroIdx + 1);
  if (e.key === "ArrowLeft" && !["INPUT", "SELECT"].includes(tag)) goHero(heroIdx - 1);
});
$("#burger").addEventListener("click", () => {
  const o = $("#nav").classList.toggle("open");
  $("#burger").setAttribute("aria-expanded", o);
});
window.addEventListener("scroll", () => { $("#toTop").hidden = window.scrollY < 700; }, { passive: true });
$("#toTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

/* ---------------- Search ---------------- */
const qIn = $("#q"), sug = $("#suggest");
let sT, sTok = 0, sIdx = -1;
qIn.addEventListener("input", () => {
  clearTimeout(sT);
  const q = qIn.value.trim();
  if (q.length < 2) { sug.hidden = true; return; }
  sT = setTimeout(async () => {
    const tok = ++sTok;
    try {
      const d = await api("/3/search/movie", { query: q, include_adult: "false" });
      if (tok !== sTok) return;
      const r = d.results.slice(0, 6);
      sIdx = -1;
      sug.innerHTML = r.length
        ? r.map((m) => { remember(m); return `<a href="#/movie/${m.id}">${m.poster_path ? `<img alt="" src="${img(m.poster_path, "w92")}">` : `<img alt="">`}<span><b>${esc(m.title)}</b><small>${year(m.release_date)} &middot; &#9733; ${m.vote_average ? m.vote_average.toFixed(1) : "NR"}</small></span></a>`; }).join("")
        : `<a href="#/search/${encodeURIComponent(q)}"><span><b>No quick matches</b><small>Press Enter to search all</small></span></a>`;
      sug.hidden = false;
    } catch { sug.hidden = true; }
  }, 260);
});
qIn.addEventListener("keydown", (e) => {
  const items = $$("a", sug);
  if (sug.hidden || !items.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    sIdx = (sIdx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items.forEach((a, i) => a.classList.toggle("hl", i === sIdx));
  } else if (e.key === "Enter" && sIdx >= 0) { e.preventDefault(); items[sIdx].click(); }
});
sug.addEventListener("click", () => { sug.hidden = true; qIn.blur(); });
$("#searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = qIn.value.trim();
  if (!q) return;
  sug.hidden = true;
  qIn.blur();
  location.hash = "#/search/" + encodeURIComponent(q);
});

/* ---------------- PWA ---------------- */
let deferred;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; $("#pwaBtn").hidden = false; });
$("#pwaBtn").addEventListener("click", async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("#pwaBtn").hidden = true; });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

/* ---------------- Init ---------------- */
initLinks();
saveWL();
loadGenres().finally(route);
})();
