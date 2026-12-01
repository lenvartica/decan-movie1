/* Decan Movies v2 - movies, series, anime, drama. Vanilla JS, no build step. */
(() => {
"use strict";
const cfg = window.DECAN;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const year = (d) => (d ? d.slice(0, 4) : "TBA");
const fmtDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "TBA");
const fmtRun = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`) : "");
const fmtMoney = (n) => (n > 0 ? "US$ " + n.toLocaleString() : "");
const img = (p, size) => (p ? `${cfg.IMG_BASE}/${size}${p}` : "");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const rate = (v) => (v ? v.toFixed(1) : "NR");
const ic = (n, c = "") => `<svg class="ic${c ? " " + c : ""}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
const num = (n) => Number(n || 0).toLocaleString();
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const wlLabel = (on) => (on ? ic("check") + "In My List" : ic("plus") + "My List");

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

/* Unified item: { id, type:'movie'|'tv', title, date, poster_path, backdrop_path, vote_average, overview, genre_ids } */
function norm(m, def) {
  const type = m.media_type || def;
  if (type !== "movie" && type !== "tv") return null;
  return {
    id: m.id, type, title: m.title || m.name || "Untitled", date: m.release_date || m.first_air_date || "",
    poster_path: m.poster_path, backdrop_path: m.backdrop_path, vote_average: m.vote_average || 0,
    overview: m.overview || "", genre_ids: m.genre_ids || [], adult: !!m.adult
  };
}
const list = (path, params, def) => api(path, params).then((d) => ({ ...d, results: (d.results || []).map((m) => norm(m, def)).filter((m) => m && !m.adult) }));
const keyOf = (m) => `${m.type}:${m.id}`;
const store = new Map();
const remember = (m) => { store.set(keyOf(m), m); return m; };

/* ---------------- Watchlist + recently viewed ---------------- */
const WL_KEY = "decan_watchlist_v2", RC_KEY = "decan_recent_v1";
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let wl = load(WL_KEY);
if (!wl.length) { // migrate v1 list (movies only)
  wl = load("decan_watchlist_v1").map((m) => ({ id: m.id, type: "movie", title: m.title, date: m.release_date || "", poster_path: m.poster_path, vote_average: m.vote_average, overview: m.overview || "" }));
}
let recent = load(RC_KEY);
const inWL = (m) => wl.some((x) => x.id === m.id && x.type === m.type);
const slim = (m) => ({ id: m.id, type: m.type, title: m.title, date: m.date, poster_path: m.poster_path, backdrop_path: m.backdrop_path, vote_average: m.vote_average, overview: (m.overview || "").slice(0, 240) });
function refreshWL() {
  save(WL_KEY, wl);
  const c = $("#wlCount");
  c.textContent = wl.length || "";
}
function toggleWL(m) {
  if (inWL(m)) { wl = wl.filter((x) => !(x.id === m.id && x.type === m.type)); toast("Removed from My List"); }
  else { wl.unshift(slim(m)); toast("Added to My List"); }
  refreshWL();
  const k = keyOf(m), on = inWL(m);
  $$(`.save[data-k="${k}"]`).forEach((b) => { b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  $$(`.wl-btn[data-k="${k}"]`).forEach((b) => { b.innerHTML = wlLabel(on); b.setAttribute("aria-pressed", on); });
  if (curRoute && curRoute.parts[0] === "watchlist") render(curRoute);
}
function addRecent(m) {
  recent = [slim(m), ...recent.filter((x) => !(x.id === m.id && x.type === m.type))].slice(0, 20);
  save(RC_KEY, recent);
}

/* ---------------- Cards ---------------- */
const BOOK = ic("bookmark");
function card(m, opts = {}) {
  remember(m);
  const el = document.createElement("div");
  el.className = "card";
  el.tabIndex = 0;
  el.setAttribute("role", "link");
  el.setAttribute("aria-label", `${m.title}, ${m.type === "tv" ? "series" : "movie"}, ${year(m.date)}`);
  el.dataset.type = m.type;
  el.dataset.id = m.id;
  const low = m.vote_average && m.vote_average < 5.5 ? " low" : "";
  const p = m.poster_path;
  const poster = p
    ? `<img class="lz" loading="lazy" decoding="async" alt="${esc(m.title)} poster" src="${img(p, "w342")}" srcset="${img(p, "w185")} 185w, ${img(p, "w342")} 342w, ${img(p, "w500")} 500w" sizes="(max-width:720px) 140px, 190px">`
    : `<div class="noimg">${ic("image", "ic-lg")}<span>${esc(m.title)}</span></div>`;
  el.innerHTML = `
    <div class="poster">${poster}
      <span class="score${low}">${ic("star")}${rate(m.vote_average)}</span>
      <button class="save${inWL(m) ? " on" : ""}" data-k="${keyOf(m)}" aria-label="${inWL(m) ? "Remove from" : "Add to"} My List: ${esc(m.title)}" title="My List" aria-pressed="${inWL(m)}">${BOOK}</button>
      <span class="tag-type ${m.type}">${m.type === "tv" ? "Series" : "Movie"}</span>
      ${opts.rank ? `<span class="rank" aria-hidden="true">${opts.rank}</span>` : ""}
    </div>
    <div class="ctitle">${esc(m.title)}</div>
    <div class="csub">${year(m.date)}</div>`;
  return el;
}
const skeletons = (n = 8) => Array.from({ length: n }, () => '<div class="skel skel-card"></div>').join("");

document.addEventListener("load", (e) => { if (e.target.classList && e.target.classList.contains("lz")) e.target.classList.remove("lz"); }, true);
document.addEventListener("error", (e) => {
  const t = e.target;
  if (t.tagName === "IMG" && t.classList.contains("lz")) {
    const d = document.createElement("div");
    d.className = "noimg";
    d.innerHTML = ic("image", "ic-lg") + "<span></span>";
    d.lastChild.textContent = t.alt.replace(/ poster$/, "");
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
  apk.rel = "noopener noreferrer";
  checkApk(apk);
}
async function checkApk(btn) {
  const meta = $("#apkMeta");
  const base = `File: ${cfg.APK_NAME} \u00b7 Android 5.0 or newer`;
  meta.textContent = base;
  const m = /github\.com\/([^/]+)\/([^/]+)\/releases\//.exec(cfg.APK_URL);
  if (!m) return;
  const ck = "decan_release_v1";
  try {
    let rel = null;
    try { const c = JSON.parse(sessionStorage.getItem(ck) || "null"); if (c && Date.now() - c.t < 3600000) rel = c.d; } catch {}
    if (!rel) {
      const r = await fetchJSON(`https://api.github.com/repos/${m[1]}/${m[2]}/releases/tags/${cfg.APK_URL.split("/download/")[1].split("/")[0]}`, 1);
      const a = (r.assets || []).find((x) => x.name === cfg.APK_NAME);
      if (!a) return;
      rel = { tag: r.tag_name, size: a.size, date: a.updated_at || r.published_at };
      try { sessionStorage.setItem(ck, JSON.stringify({ t: Date.now(), d: rel })); } catch {}
    }
    const mb = rel.size ? ` \u00b7 ${(rel.size / 1048576).toFixed(1)} MB` : "";
    const dt = rel.date ? ` \u00b7 Released ${fmtDate(rel.date.slice(0, 10))}` : "";
    meta.textContent = `Version ${rel.tag.replace(/^v/, "")}${mb}${dt} \u00b7 Android 5.0 or newer`;
  } catch { /* keep the file name line */ }
}

/* ---------------- Genres ---------------- */
const genres = { movie: [], tv: [] };
const gname = (id) => (genres.movie.concat(genres.tv).find((g) => g.id === id) || {}).name || "";
let gPromise;
function loadGenres() {
  if (!gPromise) {
    gPromise = Promise.all(["movie", "tv"].map((t) => api(`/3/genre/${t}/list`).then((d) => { genres[t] = d.genres || []; }).catch(() => {})));
  }
  return gPromise;
}
const GCOL = [["#118a39", "#0a0a0a"], ["#b81b23", "#0a0a0a"], ["#19b24b", "#0b3d1a"], ["#e3262f", "#4a0b0f"]];

/* ---------------- Curated lists ---------------- */
const D = (type, params) => (p) => list(`/3/discover/${type}`, { include_adult: "false", sort_by: "popularity.desc", ...params, page: p }, type);
const LISTS = {
  "trending-day": { title: "Trending Today", sub: "What everyone is watching right now.", fetch: (p) => list("/3/trending/all/day", { page: p }) },
  "trending-week": { title: "Most Watched This Week", sub: "The most watched titles of the week.", fetch: (p) => list("/3/trending/all/week", { page: p }) },
  latest: { title: "Latest Releases", sub: "Now playing in cinemas.", fetch: (p) => list("/3/movie/now_playing", { page: p }, "movie") },
  popular: { title: "Popular Movies", sub: "Popular movies across the world.", fetch: (p) => list("/3/movie/popular", { page: p }, "movie") },
  top_rated: { title: "Top Rated Movies", sub: "The highest rated movies of all time.", fetch: (p) => list("/3/movie/top_rated", { page: p }, "movie") },
  upcoming: { title: "Coming Soon", sub: "Movies arriving soon.", fetch: (p) => list("/3/movie/upcoming", { page: p }, "movie") },
  "tv-airing": { title: "New Episodes Today", sub: "Series airing episodes today.", fetch: (p) => list("/3/tv/airing_today", { page: p }, "tv") },
  "tv-ontheair": { title: "On The Air", sub: "Series with episodes in the next 7 days.", fetch: (p) => list("/3/tv/on_the_air", { page: p }, "tv") },
  "tv-popular": { title: "Popular Series", sub: "The most popular TV series.", fetch: (p) => list("/3/tv/popular", { page: p }, "tv") },
  "tv-top": { title: "Top Rated Series", sub: "The best rated TV series ever.", fetch: (p) => list("/3/tv/top_rated", { page: p }, "tv") },
  "tv-new": { title: "Fresh Series", sub: "Newly released series.", fetch: D("tv", { sort_by: "first_air_date.desc", "first_air_date.lte": today(), "vote_count.gte": 5 }) },
  anime: { title: "Trending Anime", sub: "Popular anime series.", fetch: D("tv", { with_genres: 16, with_original_language: "ja" }) },
  "anime-top": { title: "Top Rated Anime", sub: "The best anime of all time.", fetch: D("tv", { with_genres: 16, with_original_language: "ja", sort_by: "vote_average.desc", "vote_count.gte": 200 }) },
  "anime-movies": { title: "Anime Movies", sub: "Feature-length anime films.", fetch: D("movie", { with_genres: 16, with_original_language: "ja" }) },
  kdrama: { title: "K-Drama Hits", sub: "Korean drama series.", fetch: D("tv", { with_genres: 18, with_original_language: "ko" }) },
  cdrama: { title: "Chinese Dramas", sub: "Popular C-dramas.", fetch: D("tv", { with_genres: 18, with_original_language: "zh" }) },
  turkish: { title: "Turkish Dramas", sub: "Popular Turkish series.", fetch: D("tv", { with_genres: 18, with_original_language: "tr" }) }
};

/* ---------------- Home ---------------- */
let heroTimer, heroIdx = 0, heroItems = [];
function seeded(str) {
  let h = 7;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
}
function dailyPicks(items, n) {
  const rnd = seeded(today());
  const pool = items.filter((m) => m.backdrop_path && m.overview).slice(0, 16);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, n);
}
function buildHero(items) {
  heroItems = dailyPicks(items, 6);
  const hero = $("#hero");
  if (!heroItems.length) { hero.innerHTML = ""; hero.style.minHeight = "0"; return; }
  heroItems.forEach(remember);
  hero.innerHTML = heroItems.map((m, i) => `
    <div class="slide${i === 0 ? " on" : ""}" aria-hidden="${i === 0 ? "false" : "true"}">
      <div class="slide-bg" role="img" aria-label="${esc(m.title)} backdrop" style="background-image:url('${img(m.backdrop_path, "w1280")}')"></div>
      <div class="wrap slide-in"><div class="slide-txt">
        <span class="badge">${ic("calendar")}Today's pick</span>
        <h2>${esc(m.title)}</h2>
        <div class="meta"><span class="rate">${ic("star")}${rate(m.vote_average)}</span><span class="pill ${m.type === "tv" ? "r" : "g"}">${m.type === "tv" ? "Series" : "Movie"}</span><span>${year(m.date)}</span><span>${m.genre_ids.slice(0, 3).map((id) => esc(gname(id))).filter(Boolean).join(", ")}</span></div>
        <p>${esc(m.overview)}</p>
        <div class="acts">
          <button type="button" class="btn btn-red" data-go="#/${m.type}/${m.id}?play=1">${ic("play")}Watch trailer</button>
          <button type="button" class="btn btn-ghost" data-go="#/${m.type}/${m.id}">Details</button>
          <button type="button" class="btn btn-green wl-btn" data-wl="${keyOf(m)}" data-k="${keyOf(m)}" aria-pressed="${inWL(m)}">${wlLabel(inWL(m))}</button>
        </div>
      </div></div>
    </div>`).join("") +
    `<div class="hero-ctl"><button type="button" class="hero-nav prev" aria-label="Previous title">${ic("chevron-left")}</button>
     <div class="dots">${heroItems.map((_, i) => `<button type="button" class="${i === 0 ? "on" : ""}" data-dot="${i}" aria-label="Show title ${i + 1} of ${heroItems.length}"></button>`).join("")}</div>
     <button type="button" class="hero-nav next" aria-label="Next title">${ic("chevron-right")}</button></div>`;
  heroIdx = 0;
  clearInterval(heroTimer);
  if (!reduceMotion) heroTimer = setInterval(() => { if (!$("#viewHome").hidden && !hero.matches(":hover") && !document.hidden) goHero(heroIdx + 1); }, 7000);
}
function goHero(i) {
  const n = heroItems.length;
  if (!n) return;
  heroIdx = (i + n) % n;
  $$("#hero .slide").forEach((s, k) => { s.classList.toggle("on", k === heroIdx); s.setAttribute("aria-hidden", k === heroIdx ? "false" : "true"); });
  $$("#hero .dots button").forEach((d, k) => d.classList.toggle("on", k === heroIdx));
}

const HOME_ROWS = [
  { list: "trending-day", rank: true },
  { list: "trending-week", title: "Most Watched This Week" },
  { list: "latest", title: "Latest Releases" },
  { list: "tv-airing", title: "New Episodes Today" },
  { list: "tv-popular" },
  { list: "tv-top", title: "Top 10 Series", rank: true },
  { list: "anime", title: "Trending Anime" },
  { list: "anime-movies" },
  { list: "kdrama" },
  { list: "cdrama" },
  { list: "turkish" },
  { list: "top_rated", title: "Top 10 Movies", rank: true },
  { list: "tv-new" },
  { list: "upcoming" },
  { type: "movie", genre: 28, title: "Action Packed", href: "#/browse/movies?genre=28" },
  { type: "movie", genre: 35, title: "Comedy Night", href: "#/browse/movies?genre=35" },
  { type: "movie", genre: 27, title: "Horror Picks", href: "#/browse/movies?genre=27" },
  { type: "movie", genre: 878, title: "Sci-Fi Worlds", href: "#/browse/movies?genre=878" },
  { type: "tv", genre: 80, title: "Crime Series", href: "#/browse/series?genre=80" },
  { type: "tv", genre: 10765, title: "Sci-Fi & Fantasy Series", href: "#/browse/series?genre=10765" },
  { type: "tv", genre: 10759, title: "Action & Adventure Series", href: "#/browse/series?genre=10759" },
  { type: "tv", genre: 35, title: "Comedy Series", href: "#/browse/series?genre=35" }
];
let homeBuilt = false;
async function buildHome() {
  renderRecent();
  if (homeBuilt) return;
  homeBuilt = true;
  await loadGenres();
  const rows = $("#rows");
  rows.innerHTML = "";
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); e.target._load(); } }), { rootMargin: "500px" })
    : null;
  LISTS["trending-day"].fetch(1).then((d) => buildHero(d.results)).catch(() => {
    $("#hero").innerHTML = `<div class="wrap empty">${ic("alert", "ic-xl")}<b>Could not load titles</b>Check your connection and try again.<br><button type="button" class="btn btn-red" data-action="reload">Retry</button></div>`;
  });
  HOME_ROWS.forEach((r) => {
    const sec = makeRow(r);
    rows.appendChild(sec);
    if (io) io.observe(sec); else sec._load();
  });
}
function makeRow(r) {
  const L = r.list ? LISTS[r.list] : null;
  const title = r.title || (L && L.title);
  const href = L ? `#/list/${r.list}` : r.href;
  const sec = document.createElement("section");
  sec.className = "row";
  sec.innerHTML = `<div class="row-head"><h2>${esc(title)}</h2><a href="${href}">See all${ic("arrow-right")}</a></div><div class="scroller">${skeletons(8)}</div>`;
  const sc = $(".scroller", sec);
  sec._load = () => {
    const req = L ? L.fetch(1) : D(r.type, { with_genres: r.genre, "vote_count.gte": 100 })(1);
    req.then((d) => {
      sc.innerHTML = "";
      d.results.filter((m) => m.poster_path).slice(0, 20).forEach((m, i) => sc.appendChild(card(m, r.rank ? { rank: i + 1 } : {})));
      if (!sc.children.length) sec.remove();
    }).catch(() => { sc.innerHTML = `<div class="muted">Could not load this row. <button type="button" class="linkbtn" data-action="reload">Retry</button></div>`; });
  };
  return sec;
}
function renderRecent() {
  const w = $("#recentWrap");
  w.innerHTML = "";
  if (!recent.length) return;
  const sec = document.createElement("section");
  sec.className = "row";
  sec.innerHTML = `<div class="row-head"><h2>Recently Viewed</h2><button type="button" class="linkbtn" data-action="clear-recent">Clear</button></div><div class="scroller"></div>`;
  recent.forEach((m) => $(".scroller", sec).appendChild(card(m)));
  w.appendChild(sec);
}

/* ---------------- Grid view ---------------- */
let gridState = null;
function showView(name) {
  ["Home", "Grid", "Genres", "Detail"].forEach((n) => { $("#view" + n).hidden = n !== name; });
}
function setupGrid({ title, sub, fetcher, tools, chips, emptyMsg }) {
  showView("Grid");
  $("#gridTitle").textContent = title;
  $("#gridSub").textContent = sub || "";
  const tl = $("#gridTools");
  tl.innerHTML = "";
  if (tools) tools(tl);
  $("#gridChips").innerHTML = chips || "";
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
  btn.textContent = "Loading"; btn.disabled = true;
  const first = st.page === 0;
  if (first) grid.innerHTML = Array.from({ length: 12 }, () => '<div class="skel" style="aspect-ratio:2/3"></div>').join("");
  try {
    const d = await st.fetcher(st.page + 1);
    if (st !== gridState) return;
    if (first) grid.innerHTML = "";
    st.page = d.page || st.page + 1;
    st.total = Math.min(d.total_pages || 1, 500);
    let added = 0;
    (d.results || []).forEach((m) => {
      const k = keyOf(m);
      if (st.seen.has(k)) return;
      st.seen.add(k);
      grid.appendChild(card(m));
      added++;
    });
    if (st.page === 1 && !added) {
      const e = $("#empty");
      e.hidden = false;
      e.innerHTML = ic("search", "ic-xl") + (st.emptyMsg || "<b>Nothing found</b>Try different filters or search.");
    }
  } catch {
    if (st !== gridState) return;
    if (first) grid.innerHTML = "";
    const em = $("#empty");
    em.hidden = false;
    em.innerHTML = `${ic("alert", "ic-xl")}<b>Something went wrong</b>We could not load titles right now.<br><button type="button" class="btn btn-red" id="retry">Try again</button>`;
    $("#retry").onclick = () => { em.hidden = true; st.loading = false; loadMore(st); };
  } finally {
    st.loading = false;
    $("#moreWrap").hidden = st.page >= st.total;
    btn.textContent = "Load more"; btn.disabled = false;
  }
}
$("#moreBtn").addEventListener("click", () => gridState && loadMore(gridState));
if ("IntersectionObserver" in window) {
  new IntersectionObserver((es) => { if (es[0].isIntersecting && gridState && !$("#viewGrid").hidden) loadMore(gridState); }, { rootMargin: "500px" }).observe($("#moreWrap"));
}

const chipRow = (html) => `<div class="chip-row">${html}</div>`;
const listChips = (active) => chipRow(Object.entries(LISTS).map(([k, v]) => `<a class="chip${k === active ? " on" : ""}" href="#/list/${k}">${esc(v.title)}</a>`).join(""));

/* ---------------- Browse (movies / series / anime / drama) ---------------- */
const CATS = {
  movies: { title: "Movies", type: "movie", sub: "Every kind of movie, filter and sort to find your next watch." },
  series: { title: "TV Series", type: "tv", sub: "Binge-worthy series from around the world." },
  anime: { title: "Anime", type: "tv", sub: "Anime series and movies." },
  drama: { title: "Drama", type: "tv", sub: "Drama series from every corner of the world." }
};
const LANGS = [["", "Any language"], ["en", "English"], ["ko", "Korean"], ["ja", "Japanese"], ["zh", "Chinese"], ["tr", "Turkish"], ["hi", "Hindi"], ["es", "Spanish"], ["fr", "French"], ["th", "Thai"], ["sw", "Swahili"]];
const DRAMA_CHIPS = [["", "All"], ["ko", "K-Drama"], ["zh", "C-Drama"], ["tr", "Turkish"], ["ja", "J-Drama"], ["hi", "Indian"], ["th", "Thai"], ["en", "Western"], ["es", "Spanish"]];
const sortOpts = (type) => [["popularity.desc", "Most popular"], ["vote_average.desc", "Highest rated"], [(type === "movie" ? "primary_release_date" : "first_air_date") + ".desc", "Newest first"]].concat(type === "movie" ? [["revenue.desc", "Box office"]] : []);
function hashFor(path, q) {
  const sp = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => v && sp.set(k, v));
  const s = sp.toString();
  return "#/" + path + (s ? "?" + s : "");
}
function selectEl(label, opts, value, onchange) {
  const w = document.createElement("label");
  w.textContent = label;
  const s = document.createElement("select");
  opts.forEach(([v, l]) => s.add(new Option(l, v, false, String(v) === String(value))));
  s.onchange = () => onchange(s.value);
  w.appendChild(s);
  return w;
}
function browse(cat, q) {
  const C = CATS[cat];
  const type = cat === "anime" && q.kind === "movie" ? "movie" : C.type;
  const sorts = sortOpts(type);
  const sort = sorts.some(([v]) => v === q.sort) ? q.sort : "popularity.desc";
  const lang = cat === "anime" ? "ja" : q.lang || "";
  const genre = q.genre || "";
  const dateKey = type === "movie" ? "primary_release_date" : "first_air_date";
  const gl = genres[type].filter((g) => !(cat === "anime" && g.id === 16) && !(cat === "drama" && g.id === 18));
  const fetcher = (p) => {
    const o = { page: p, sort_by: sort, include_adult: "false" };
    const gs = [];
    if (cat === "anime") gs.push(16);
    if (cat === "drama") gs.push(18);
    if (genre) gs.push(genre);
    if (gs.length) o.with_genres = [...new Set(gs)].join(",");
    if (lang) o.with_original_language = lang;
    if (cat === "drama" && lang === "ja") o.without_genres = 16;
    if (sort.startsWith(dateKey)) { o[dateKey + ".lte"] = today(); o["vote_count.gte"] = 5; }
    if (sort.startsWith("vote_average")) o["vote_count.gte"] = type === "movie" ? 300 : 150;
    return list(`/3/discover/${type}`, o, type);
  };
  const set = (patch) => go(hashFor("browse/" + cat, { kind: q.kind, sort, lang, genre, ...patch }));
  const cats = chipRow(Object.entries(CATS).map(([k, v]) => `<a class="chip cat${k === cat ? " on" : ""}" href="#/browse/${k}">${esc(v.title)}</a>`).join(""));
  let sub = "";
  if (cat === "anime") sub = chipRow([["", "Anime Series"], ["movie", "Anime Movies"]].map(([v, l]) => `<a class="chip red${(q.kind || "") === v ? " on" : ""}" href="${hashFor("browse/anime", { kind: v })}">${l}</a>`).join(""));
  if (cat === "drama") sub = chipRow(DRAMA_CHIPS.map(([v, l]) => `<a class="chip red${lang === v ? " on" : ""}" href="${hashFor("browse/drama", { lang: v })}">${l}</a>`).join(""));
  document.title = `${C.title} - Decan Movies`;
  setupGrid({
    title: cat === "anime" && type === "movie" ? "Anime Movies" : C.title, sub: C.sub, chips: cats + sub,
    tools: (t) => {
      t.appendChild(selectEl("Genre", [["", "All genres"]].concat(gl.map((g) => [g.id, g.name])), genre, (v) => set({ genre: v })));
      if (cat !== "anime" && cat !== "drama") t.appendChild(selectEl("Language", LANGS, lang, (v) => set({ lang: v })));
      t.appendChild(selectEl("Sort by", sorts, sort, (v) => set({ sort: v === "popularity.desc" ? "" : v })));
    },
    fetcher
  });
  return { navKey: cat };
}

/* ---------------- Search ---------------- */
function search(q, typeFilter) {
  const ep = typeFilter === "movie" ? "/3/search/movie" : typeFilter === "tv" ? "/3/search/tv" : "/3/search/multi";
  document.title = `"${q}" - Decan Movies`;
  $("#q").value = q;
  const chips = chipRow([["", "All"], ["movie", "Movies"], ["tv", "Series"]].map(([v, l]) => `<a class="chip cat${(typeFilter || "") === v ? " on" : ""}" href="#/search/${encodeURIComponent(q)}${v ? "?type=" + v : ""}">${l}</a>`).join(""));
  setupGrid({
    title: `Results for "${q}"`, sub: "", chips,
    fetcher: (p) => list(ep, { query: q, page: p, include_adult: "false" }, typeFilter || undefined),
    emptyMsg: `<b>No results for "${esc(q)}"</b>Check the spelling or try another title.<br><a class="btn btn-green" href="#/list/trending-week">See what's trending</a>`
  });
  return { navKey: "" };
}

/* ---------------- Detail page ---------------- */
let detailTok = 0;
async function showDetail(type, id, q) {
  showView("Detail");
  const el = $("#detail");
  const tok = ++detailTok;
  el.innerHTML = `<div class="wrap"><div class="skel" style="height:420px;margin:30px 0"></div><div class="skel" style="height:180px"></div></div>`;
  try {
    const append = "videos,credits,similar,recommendations,images,reviews,watch/providers," + (type === "tv" ? "content_ratings" : "release_dates");
    const m = await api(`/3/${type}/${id}`, { append_to_response: append, include_video_language: "en,null", include_image_language: "en,null" });
    if (tok !== detailTok) return;
    renderDetail(m, type, q);
  } catch {
    if (tok !== detailTok) return;
    el.innerHTML = `<div class="wrap empty">${ic("alert", "ic-xl")}<b>Could not load this title</b>It may not exist, or the connection failed.<br><button type="button" class="btn btn-red" id="dRetry">Try again</button> <a class="btn btn-ghost" href="#/">Home</a></div>`;
    $("#dRetry").onclick = () => showDetail(type, id, q);
  }
}
function certification(m, type) {
  try {
    if (type === "tv") { const r = (m.content_ratings.results || []).find((x) => x.iso_3166_1 === "US"); return r ? r.rating : ""; }
    const r = (m.release_dates.results || []).find((x) => x.iso_3166_1 === "US");
    const c = r && r.release_dates.find((x) => x.certification);
    return c ? c.certification : "";
  } catch { return ""; }
}
function provHTML(m) {
  const res = (m["watch/providers"] || {}).results || {};
  const region = res.KE ? "KE" : res.US ? "US" : Object.keys(res)[0];
  if (!region) return "";
  const p = res[region];
  const groups = [["flatrate", "Stream"], ["free", "Free"], ["ads", "Free with ads"], ["rent", "Rent"], ["buy", "Buy"]];
  const body = groups.filter(([k]) => p[k] && p[k].length).map(([k, l]) => `<div><h3>${l}</h3><div class="prov-row">${p[k].slice(0, 8).map((x) => `<img loading="lazy" src="${img(x.logo_path, "w92")}" alt="${esc(x.provider_name)}" title="${esc(x.provider_name)}">`).join("")}</div></div>`).join("");
  if (!body) return "";
  return `<div class="box"><h2>Where to watch</h2><div class="prov">${body}<small>Availability in ${esc(region)}. Data by JustWatch.${p.link ? ` <a class="g" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">See all options</a>` : ""}</small></div></div>`;
}
function renderDetail(m, type, q) {
  const it = remember({
    id: m.id, type, title: m.title || m.name, date: m.release_date || m.first_air_date || "", poster_path: m.poster_path,
    backdrop_path: m.backdrop_path, vote_average: m.vote_average || 0, overview: m.overview || "", genre_ids: (m.genres || []).map((g) => g.id)
  });
  addRecent(it);
  document.title = `${it.title} (${year(it.date)}) - Decan Movies`;
  const vids = ((m.videos || {}).results || []).filter((v) => v.site === "YouTube");
  const order = { Trailer: 0, Teaser: 1, Clip: 2, Featurette: 3 };
  vids.sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9) || (b.official ? 1 : 0) - (a.official ? 1 : 0));
  const cast = ((m.credits || {}).cast || []).slice(0, 18);
  const crew = (m.credits || {}).crew || [];
  const names = (arr) => arr.map((c) => c.name).filter(Boolean).join(", ");
  const director = names(crew.filter((c) => c.job === "Director").slice(0, 3));
  const writers = names([...new Map(crew.filter((c) => ["Writer", "Screenplay", "Story"].includes(c.job)).map((c) => [c.name, c])).values()].slice(0, 3));
  const creators = names((m.created_by || []).slice(0, 4));
  const cert = certification(m, type);
  const runtime = type === "movie" ? m.runtime : (m.episode_run_time || [])[0] || (m.last_episode_to_air || {}).runtime;
  const lang = (m.spoken_languages || []).map((l) => l.english_name).join(", ");
  const rec = ((m.recommendations || {}).results || []).map((x) => norm(x, type)).filter((x) => x && x.poster_path).slice(0, 18);
  const sim = ((m.similar || {}).results || []).map((x) => norm(x, type)).filter((x) => x && x.poster_path && !rec.some((r) => r.id === x.id)).slice(0, 18);
  const reviews = ((m.reviews || {}).results || []).slice(0, 3);
  const photos = ((m.images || {}).backdrops || []).slice(0, 10);
  const seasons = (m.seasons || []).filter((s) => s.episode_count > 0);
  const firstSeason = (seasons.find((s) => s.season_number > 0) || seasons[0] || {}).season_number;
  const backSrc = m.backdrop_path ? img(m.backdrop_path, "w1280") : "";

  const facts = type === "tv"
    ? [["First aired", fmtDate(m.first_air_date)], ["Last aired", m.status === "Ended" || m.status === "Canceled" ? fmtDate(m.last_air_date) : ""], ["Status", m.status], ["Seasons", m.number_of_seasons], ["Episodes", m.number_of_episodes],
       ["Episode length", runtime ? fmtRun(runtime) : ""], ["Created by", creators], ["Network", names((m.networks || []).slice(0, 3))], ["Language", lang], ["Country", (m.origin_country || []).join(", ")]]
    : [["Release", fmtDate(m.release_date)], ["Runtime", fmtRun(runtime)], ["Status", m.status], ["Director", director], ["Writers", writers], ["Language", lang],
       ["Budget", fmtMoney(m.budget)], ["Revenue", fmtMoney(m.revenue)], ["Studio", names((m.production_companies || []).slice(0, 2))]];

  $("#detail").innerHTML = `
  <div class="d-hero">
    <div class="d-bd" ${backSrc ? `style="background-image:url('${backSrc}')"` : ""}></div>
    <div class="wrap">
      <a class="back" href="#/" id="backBtn">${ic("arrow-left")}Back</a>
      <div class="d-head">
        <div class="poster">${m.poster_path ? `<img alt="${esc(it.title)} poster" decoding="async" src="${img(m.poster_path, "w500")}">` : `<div class="noimg">${ic("image", "ic-lg")}<span>${esc(it.title)}</span></div>`}</div>
        <div class="d-info">
          <span class="pill ${type === "tv" ? "r" : "g"}">${type === "tv" ? "TV Series" : "Movie"}</span>
          <h1>${esc(it.title)} <span class="yr">(${year(it.date)})</span></h1>
          ${m.tagline ? `<div class="tagline">${esc(m.tagline)}</div>` : ""}
          <div class="meta"><span class="rate">${ic("star")}${rate(it.vote_average)}</span><span>${plural(m.vote_count || 0, "vote")}</span>${runtime ? `<span>${fmtRun(runtime)}${type === "tv" ? " / ep" : ""}</span>` : ""}${type === "tv" && m.number_of_seasons ? `<span>${plural(m.number_of_seasons, "season")}</span>` : ""}${cert ? `<span class="pill">${esc(cert)}</span>` : ""}</div>
          <div class="gen">${(m.genres || []).map((g) => `<a class="pill" href="#/browse/${type === "tv" ? "series" : "movies"}?genre=${g.id}">${esc(g.name)}</a>`).join("")}</div>
          <div class="acts">
            ${vids.length ? `<button type="button" class="btn btn-red" id="dPlay">${ic("play")}Play trailer</button>` : ""}
            <button type="button" class="btn btn-green wl-btn" data-wl="${keyOf(it)}" data-k="${keyOf(it)}" aria-pressed="${inWL(it)}">${wlLabel(inWL(it))}</button>
            <button type="button" class="btn btn-ghost" id="dShare">${ic("share")}Share</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="wrap d-body">
    <div class="d-main">
      <section><h2>Overview</h2><p>${esc(m.overview || "No overview available yet.")}</p></section>
      ${vids.length ? `<section id="trailers"><h2>Trailers &amp; Videos</h2>
        <div class="player" id="player" data-key="${esc(vids[0].key)}"><button type="button" class="pl" id="pPlay" aria-label="Play video" style="background-image:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.25)),url('https://i.ytimg.com/vi/${esc(vids[0].key)}/hqdefault.jpg')"><span class="pbtn">${ic("play", "ic-xl")}</span></button></div>
        ${vids.length > 1 ? `<div class="vlist">${vids.slice(0, 12).map((v, i) => `<button type="button" class="vthumb${i === 0 ? " on" : ""}" data-vid="${esc(v.key)}"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(v.key)}/mqdefault.jpg"><span>${esc(v.type)}: ${esc(v.name)}</span></button>`).join("")}</div>` : ""}
      </section>` : ""}
      ${type === "tv" && seasons.length ? `<section id="seasonsSec"><h2>Seasons &amp; Episodes</h2>
        ${m.next_episode_to_air ? `<div class="next-ep"><b>Next episode:</b> S${m.next_episode_to_air.season_number}E${m.next_episode_to_air.episode_number}${m.next_episode_to_air.name ? " &middot; " + esc(m.next_episode_to_air.name) : ""} &middot; ${fmtDate(m.next_episode_to_air.air_date)}</div>` : ""}
        <div class="seasons">${seasons.map((s) => `<button type="button" class="chip${s.season_number === firstSeason ? " on" : ""}" data-season="${s.season_number}">${s.season_number === 0 ? "Specials" : "Season " + s.season_number} <small>(${s.episode_count})</small></button>`).join("")}</div>
        <div class="eps" id="eps"></div></section>` : ""}
      ${cast.length ? `<section><h2>Top Cast</h2><div class="cast">${cast.map((c) => `<div class="person">${c.profile_path ? `<img loading="lazy" alt="${esc(c.name)}" src="${img(c.profile_path, "w185")}">` : `<div class="ph">${esc((c.name || "?")[0])}</div>`}<b>${esc(c.name)}</b><small>${esc(c.character || "")}</small></div>`).join("")}</div></section>` : ""}
      ${photos.length ? `<section><h2>Photos</h2><div class="photos">${photos.map((p) => `<a href="${img(p.file_path, "w1280")}" target="_blank" rel="noopener noreferrer" aria-label="Open larger photo from ${esc(it.title)}"><img loading="lazy" alt="Scene from ${esc(it.title)}" src="${img(p.file_path, "w500")}"></a>`).join("")}</div></section>` : ""}
      ${reviews.length ? `<section><h2>Reviews</h2><div class="reviews">${reviews.map((r) => { const t = (r.content || "").replace(/\r/g, ""); return `<div class="rev"><header><b>${esc(r.author)}</b>${r.author_details && r.author_details.rating ? `<span class="rt g">${ic("star")}${r.author_details.rating}/10</span>` : ""}</header>${t.length > 320 ? `<p>${esc(t.slice(0, 320))}&hellip;</p><details><summary>Read full review</summary><p>${esc(t)}</p></details>` : `<p>${esc(t)}</p>`}</div>`; }).join("")}</div></section>` : ""}
    </div>
    <aside class="d-side">
      <div class="box"><h2>Details</h2><dl class="dl">${facts.filter(([, v]) => v !== "" && v != null && v !== "N/A").map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></div>
      ${provHTML(m)}
      <div class="box cta"><h2>Decan Movies app</h2><p>Get the free Android app, or join the WhatsApp group for updates and support.</p>
        <div class="acts"><a class="btn btn-green" href="${esc(cfg.APK_URL)}" download="${esc(cfg.APK_NAME)}" rel="noopener noreferrer">${ic("download")}Download app</a><a class="btn btn-wa" href="${esc(cfg.WHATSAPP)}" target="_blank" rel="noopener noreferrer">${ic("whatsapp")}Join WhatsApp</a></div>
      </div>
      <div class="box"><h2>Links</h2><div class="acts">
        <a class="btn btn-ghost" href="https://www.themoviedb.org/${type}/${m.id}" target="_blank" rel="noopener noreferrer">${ic("external")}View on TMDB</a>
        ${m.homepage ? `<a class="btn btn-ghost" href="${esc(m.homepage)}" target="_blank" rel="noopener noreferrer">${ic("external")}Official site</a>` : ""}
      </div></div>
    </aside>
  </div>
  <div class="wrap d-rows" id="dRows"></div>`;

  const rows = $("#dRows");
  [["You may also like", rec], ["More like this", sim]].forEach(([t, arr]) => {
    if (!arr.length) return;
    const s = document.createElement("section");
    s.className = "row";
    s.innerHTML = `<div class="row-head"><h2>${t}</h2></div><div class="scroller"></div>`;
    arr.forEach((x) => $(".scroller", s).appendChild(card(x)));
    rows.appendChild(s);
  });

  // trailer player
  const player = $("#player");
  const play = (key) => {
    if (!player) return;
    player.dataset.key = key || player.dataset.key;
    player.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(player.dataset.key)}?autoplay=1&rel=0" title="Video player" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  };
  if ($("#pPlay")) $("#pPlay").onclick = () => play();
  $$("[data-vid]").forEach((b) => (b.onclick = () => { $$("[data-vid]").forEach((x) => x.classList.toggle("on", x === b)); play(b.dataset.vid); }));
  if ($("#dPlay")) $("#dPlay").onclick = () => { player.scrollIntoView({ behavior: "smooth", block: "center" }); play(); };
  $("#dShare").onclick = async () => {
    const url = location.origin + location.pathname + `#/${type}/${m.id}`;
    try { if (navigator.share) { await navigator.share({ title: it.title + " - Decan Movies", url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { toast(url); }
  };
  $("#backBtn").onclick = (e) => { if (navCount > 1) { e.preventDefault(); history.back(); } };
  // seasons
  const eps = $("#eps");
  if (eps) {
    const loadSeason = async (n) => {
      eps.innerHTML = `<div class="skel" style="height:90px"></div><div class="skel" style="height:90px"></div>`;
      try {
        const s = await api(`/3/tv/${m.id}/season/${n}`);
        eps.innerHTML = (s.episodes || []).map((e) => `<div class="ep"><div class="ep-img">${e.still_path ? `<img loading="lazy" alt="" src="${img(e.still_path, "w300")}">` : e.episode_number}</div><div><b>${e.episode_number}. ${esc(e.name)}</b><div class="em"><span>${fmtDate(e.air_date)}</span>${e.runtime ? `<span>${fmtRun(e.runtime)}</span>` : ""}${e.vote_average ? `<span class="rt">${ic("star")}${e.vote_average.toFixed(1)}</span>` : ""}</div><p>${esc(e.overview || "No description yet.")}</p></div></div>`).join("") || `<p class="muted">No episodes listed yet.</p>`;
      } catch { eps.innerHTML = `<p class="muted">Could not load episodes. Check your connection and select the season again.</p>`; }
    };
    $$("[data-season]").forEach((b) => (b.onclick = () => { $$("[data-season]").forEach((x) => x.classList.toggle("on", x === b)); loadSeason(b.dataset.season); }));
    if (firstSeason != null) loadSeason(firstSeason);
  }
  if (q.play && vids.length) setTimeout(() => { player.scrollIntoView({ behavior: "smooth", block: "center" }); play(); }, 350);
}

/* ---------------- Router ---------------- */
let curRoute = null, fresh = true, navCount = 0, lastY = 0;
const pos = new Map();
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
const NAVKEY = { home: "home", movies: "movies", series: "series", anime: "anime", drama: "drama", genres: "genres", watchlist: "watchlist" };
const safeDecode = (value) => {
  try { return decodeURIComponent(value || "").trim(); }
  catch { return String(value || "").trim(); }
};
function parseHash() {
  const raw = location.hash || "#/";
  const [p, qs] = raw.slice(1).split("?");
  return { raw, parts: (p || "/").split("/").filter(Boolean), q: Object.fromEntries(new URLSearchParams(qs || "")) };
}
function go(h) {
  fresh = true;
  if (location.hash === h) route(); else location.hash = h;
}
async function render(r) {
  const [a, b] = r.parts;
  let navKey = "";
  $("#nav").classList.remove("open");
  $("#burger").setAttribute("aria-expanded", "false");
  $("#suggest").hidden = true;
  await loadGenres();
  if (!a) {
    navKey = "home";
    document.title = "Decan Movies - Movies, Series, Anime & Drama";
    showView("Home");
    buildHome();
  } else if (a === "browse" && CATS[b]) {
    navKey = browse(b, r.q).navKey;
  } else if (a === "list" && LISTS[b]) {
    const L = LISTS[b];
    document.title = `${L.title} - Decan Movies`;
    setupGrid({ title: L.title, sub: L.sub, chips: listChips(b), fetcher: L.fetch });
  } else if (a === "search") {
    navKey = search(safeDecode(b), r.q.type).navKey;
  } else if (a === "genres") {
    navKey = "genres";
    document.title = "Genres - Decan Movies";
    showView("Genres");
    const draw = (t, id, path) => { $(id).innerHTML = genres[t].map((g, i) => { const c = GCOL[i % GCOL.length]; return `<a class="gcard" style="--c1:${c[0]};--c2:${c[1]}" href="#/browse/${path}?genre=${g.id}"><span>${esc(g.name)}</span></a>`; }).join(""); };
    draw("movie", "#genreGridMovie", "movies");
    draw("tv", "#genreGridTv", "series");
  } else if (a === "watchlist") {
    navKey = "watchlist";
    document.title = "My List - Decan Movies";
    setupGrid({
      title: "My List", sub: wl.length ? `${wl.length} saved on this device.` : "",
      tools: (t) => { if (wl.length) { const c = document.createElement("button"); c.className = "btn btn-ghost"; c.textContent = "Clear all"; c.onclick = () => { if (confirm("Remove everything from My List?")) { wl = []; refreshWL(); render(curRoute); } }; t.appendChild(c); } },
      fetcher: async () => ({ page: 1, total_pages: 1, results: wl }),
      emptyMsg: `<b>Your list is empty</b>Select the bookmark on any poster to save it here.<br><a class="btn btn-green" href="#/">Discover titles</a>`
    });
  } else if ((a === "movie" || a === "tv") && /^\d+$/.test(b || "")) {
    showDetail(a, +b, r.q);
  } else {
    location.replace("#/");
    return;
  }
  $$("#nav a[data-route]").forEach((l) => { const on = l.dataset.route === (NAVKEY[navKey] || ""); l.classList.toggle("on", on); on ? l.setAttribute("aria-current", "page") : l.removeAttribute("aria-current"); });
}
function restoreScroll(y) {
  let n = 0;
  const t = setInterval(() => {
    n++;
    if (document.documentElement.scrollHeight >= y + innerHeight || n > 18) { clearInterval(t); window.scrollTo(0, y); }
  }, 100);
}
function route() {
  const r = (curRoute = parseHash());
  navCount++;
  const restore = fresh ? 0 : pos.get(r.raw) || 0;
  fresh = false;
  Promise.resolve(render(r)).then(() => {
    if (restore > 0) restoreScroll(restore); else window.scrollTo(0, 0);
    if (navCount > 1) $("#main").focus({ preventScroll: true });
  });
}
window.addEventListener("hashchange", (e) => {
  try { pos.set(new URL(e.oldURL).hash || "#/", lastY); } catch {}
  route();
});
window.addEventListener("scroll", () => { lastY = window.scrollY; $("#toTop").hidden = window.scrollY < 700; }, { passive: true });

async function surprise() {
  toast("Picking something for you...");
  try {
    const d = await list("/3/trending/all/week", { page: 1 + Math.floor(Math.random() * 5) });
    const pool = d.results.filter((m) => m.poster_path && m.vote_average >= 6);
    const m = pool[Math.floor(Math.random() * pool.length)] || d.results[0];
    go(`#/${m.type}/${m.id}`);
  } catch { toast("Could not pick right now. Try again."); }
}

/* ---------------- Global events ---------------- */
document.addEventListener("click", (e) => {
  const t = e.target;
  if (t.closest('a[href^="#/"]')) fresh = true;
  const sv = t.closest(".save");
  if (sv) { e.stopPropagation(); const m = store.get(sv.dataset.k); if (m) toggleWL(m); return; }
  const wb = t.closest("[data-wl]");
  if (wb) { const m = store.get(wb.dataset.wl); if (m) toggleWL(m); return; }
  const gt = t.closest("[data-go]");
  if (gt) return go(gt.dataset.go);
  const ac = t.closest("[data-action]");
  if (ac) {
    e.preventDefault();
    if (ac.dataset.action === "reload") { location.reload(); return; }
    if (ac.dataset.action === "surprise") surprise();
    if (ac.dataset.action === "clear-recent") { recent = []; save(RC_KEY, recent); renderRecent(); }
    $("#nav").classList.remove("open");
    return;
  }
  const cd = t.closest(".card");
  if (cd) return go(`#/${cd.dataset.type}/${cd.dataset.id}`);
  const sc = t.closest("[data-scroll]");
  if (sc) { e.preventDefault(); const el = document.getElementById(sc.dataset.scroll); el && el.scrollIntoView({ behavior: "smooth" }); $("#nav").classList.remove("open"); return; }
  const dot = t.closest("[data-dot]");
  if (dot) return goHero(+dot.dataset.dot);
  if (t.closest(".hero-nav.next")) return goHero(heroIdx + 1);
  if (t.closest(".hero-nav.prev")) return goHero(heroIdx - 1);
  if (!t.closest(".search")) $("#suggest").hidden = true;
});
document.addEventListener("keydown", (e) => {
  const ae = document.activeElement || {};
  const tag = ae.tagName;
  if (e.key === "Escape") $("#suggest").hidden = true;
  if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag)) { e.preventDefault(); $("#q").focus(); }
  if ((e.key === "Enter" || e.key === " ") && ae.classList && ae.classList.contains("card")) { e.preventDefault(); go(`#/${ae.dataset.type}/${ae.dataset.id}`); }
  if ($("#viewHome").hidden || !ae.closest || !ae.closest("#hero")) return;
  if (e.key === "ArrowRight") goHero(heroIdx + 1);
  if (e.key === "ArrowLeft") goHero(heroIdx - 1);
});
$("#burger").addEventListener("click", () => {
  const o = $("#nav").classList.toggle("open");
  $("#burger").setAttribute("aria-expanded", o);
});
$("#toTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

/* ---------------- Search box ---------------- */
const qIn = $("#q"), sug = $("#suggest");
let sT, sTok = 0, sIdx = -1;
qIn.addEventListener("input", () => {
  clearTimeout(sT);
  const q = qIn.value.trim();
  if (q.length < 2) { sug.hidden = true; return; }
  sT = setTimeout(async () => {
    const tok = ++sTok;
    try {
      const d = await list("/3/search/multi", { query: q, include_adult: "false" });
      if (tok !== sTok) return;
      const r = d.results.slice(0, 6);
      sIdx = -1;
      sug.innerHTML = r.length
        ? r.map((m) => { remember(m); return `<a href="#/${m.type}/${m.id}">${m.poster_path ? `<img alt="" width="34" height="50" loading="lazy" src="${img(m.poster_path, "w92")}">` : `<img alt="" width="34" height="50">`}<span><b>${esc(m.title)}</b><small>${m.type === "tv" ? "Series" : "Movie"} &middot; ${year(m.date)} &middot; ${ic("star")}${rate(m.vote_average)}</small></span></a>`; }).join("")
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
  go("#/search/" + encodeURIComponent(q));
});

/* ---------------- Hover preview (mouse pointers only) ---------------- */
const pv = $("#preview");
const canHover = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches;
let pvTimer, pvCard;
function hidePreview() { clearTimeout(pvTimer); pvCard = null; pv.hidden = true; }
function showPreview(cd) {
  const m = store.get(`${cd.dataset.type}:${cd.dataset.id}`);
  if (!m) return;
  const g = (m.genre_ids || []).slice(0, 3).map(gname).filter(Boolean).join(", ");
  pv.innerHTML = `<b>${esc(m.title)}</b>
    <div class="meta"><span class="rate">${ic("star")}${rate(m.vote_average)}</span><span class="pill ${m.type === "tv" ? "r" : "g"}">${m.type === "tv" ? "Series" : "Movie"}</span><span>${year(m.date)}</span></div>
    ${g ? `<div class="pv-g">${esc(g)}</div>` : ""}
    <p>${esc(m.overview || "No overview available yet.")}</p>`;
  pv.hidden = false;
  const r = cd.querySelector(".poster").getBoundingClientRect(), w = pv.offsetWidth, h = pv.offsetHeight;
  let x = r.right + 12;
  if (x + w > innerWidth - 8) x = r.left - w - 12;
  if (x < 8) x = Math.max(8, Math.min(r.left, innerWidth - w - 8));
  const y = Math.max(8, Math.min(r.top, innerHeight - h - 8));
  pv.style.left = x + "px";
  pv.style.top = y + "px";
}
if (canHover) {
  document.addEventListener("mouseover", (e) => {
    const cd = e.target.closest && e.target.closest(".card");
    if (!cd || cd === pvCard) return;
    hidePreview();
    pvCard = cd;
    pvTimer = setTimeout(() => showPreview(cd), 450);
  });
  document.addEventListener("mouseout", (e) => {
    const cd = e.target.closest && e.target.closest(".card");
    if (cd && cd === pvCard && !cd.contains(e.relatedTarget)) hidePreview();
  });
  window.addEventListener("scroll", hidePreview, { passive: true });
  document.addEventListener("click", hidePreview, true);
}

/* ---------------- Connection status ---------------- */
window.addEventListener("offline", () => toast("You are offline. Saved pages and images still work."));
window.addEventListener("online", () => toast("Back online"));

/* ---------------- PWA ---------------- */
let deferred;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; $("#pwaBtn").hidden = false; });
$("#pwaBtn").addEventListener("click", async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("#pwaBtn").hidden = true; });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

/* ---------------- Init ---------------- */
initLinks();
refreshWL();
route();
})();
