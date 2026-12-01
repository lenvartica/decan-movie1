# Changelog

## 3.0.0
### Changed
- Removed every emoji and HTML-entity symbol (stars, play arrows, arrows, category emojis). All icons are now one consistent inline SVG set.
- Replaced marketing-style copy with plain descriptions (category tiles, Android app section, FAQ, community block).
- Flattened the visual style: removed glow shadows, pulsing button, gradient backgrounds and the gradient category tiles.
- Rank numerals on Top 10 rows now sit on the poster instead of covering the title.
- Hero arrows moved beside the slide dots so they no longer overlap the title.
- Android section shows the real release version, size and date from the GitHub release, with a file-name fallback.
- "Today" is now the visitor's local date (was UTC, which was off by a day in Kenya between midnight and 03:00).
- Singular/plural handling for votes and seasons; budgets and revenue are labelled US$.

### Added
- Hover preview card (title, rating, type, year, genres, overview) on desktop.
- Link previews: Open Graph and Twitter card tags, 1200x630 `og-image.png`, canonical URL, JSON-LD.
- Favicon set: `favicon.ico`, SVG, 32 px PNG, Apple touch icon, 192/512 and maskable PNG icons; manifest shortcuts.
- `privacy.html`, `404.html`, `robots.txt`, `sitemap.xml`, `CHANGELOG.md`.
- Content-Security-Policy and permissions headers; real 404 handling in `wrangler.toml`.
- Offline and back-online notices, noscript message, icons on empty and error states.

### Fixed
- Placeholder `href="#"` links now have real URLs in the HTML (work before JavaScript runs).
- Inline `onclick` and `javascript:` retry links replaced with delegated handlers (required by the CSP).
- Accessibility: card and icon-button labels, `aria-current` on navigation, focus moves to content after route changes, hero no longer auto-rotates when reduced motion is requested, hero arrow keys only act when focus is in the hero.
- Removed unused modal and stats CSS and a duplicate iframe `allowfullscreen` attribute that logged a browser warning.
- README no longer tells you to upload the APK to the site folder.
