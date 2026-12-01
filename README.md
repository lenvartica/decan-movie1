# Decan Movies

Static movie discovery site (no build step): trending, popular, top rated, series, anime, drama, genres, search, trailers, cast, episodes, My List, Android APK download, WhatsApp / website / email links and an installable PWA. Colors: green, red, black, white.

## Folder layout

```
index.html            main app (hash routes: #/browse/movies, #/movie/123 ...)
privacy.html          privacy page
404.html              served for unknown paths
favicon.ico
manifest.webmanifest  PWA manifest (192, 512 and maskable PNG icons, shortcuts)
sw.js                 service worker (offline shell, cached images and API)
robots.txt
sitemap.xml
_headers              security headers, CSP and cache rules (Cloudflare)
wrangler.toml
assets/
  config.js           links and API base URL live here
  app.js, page.js
  style.css, extra.css
  icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png
  apple-touch-icon.png, favicon-32.png
  og-image.png        1200x630 link preview used by WhatsApp, Facebook, X, LinkedIn
```

Icons are an inline SVG sprite at the top of `index.html` (`<symbol id="i-name">`). Use one with `<svg class="ic"><use href="#i-name"/></svg>` in HTML or `ic("name")` in `app.js`.

## Before you deploy: set your live domain

`index.html`, `robots.txt` and `sitemap.xml` use `https://movies.decankonnect.co.ke` for the canonical URL, Open Graph / Twitter preview URLs and the sitemap. If your live address is different, replace it everywhere:

```bash
sed -i 's#https://movies.decankonnect.co.ke#https://YOUR-DOMAIN#g' index.html robots.txt sitemap.xml
```

Link previews need absolute URLs, so this step matters for WhatsApp and social sharing.

## Deploy

### Cloudflare Workers (CLI)
```bash
npm i -g wrangler
wrangler login
wrangler deploy
```
`wrangler.toml` serves this folder and returns `404.html` for unknown paths.

### Cloudflare Pages
```bash
npx wrangler pages deploy . --project-name decan-movies
```

## Android APK

The download button uses `APK_URL` in `assets/config.js` (a GitHub release asset). The page reads that release from the GitHub API to show the real version, size and date, and falls back to the file name if the API is unavailable. To ship a new version, publish the release, then update `APK_URL` and `APK_NAME`.

## Customize

Edit `assets/config.js`: `API_BASE` (your TMDB proxy worker, needs `/3/...` routes), `WHATSAPP`, `MAIN_SITE`, `EMAIL`, `APK_URL`, `APK_NAME`.

`_headers` contains a Content-Security-Policy. If you add a new external host (another API, image CDN, analytics), add it to the matching directive or the browser will block it.

## Notes
- Movie data and images are from TMDB. The footer attribution is required by TMDB's terms; keep it.
- My List and Recently viewed are stored in the visitor's browser (localStorage) and never leave the device.
- After changing cached files, bump `V` in `sw.js` (currently `decan-v3`) so returning visitors get the update.
- Hover previews appear for mouse users only. Touch devices go straight to the detail page.

## License
All rights reserved, Decan Konnect.
