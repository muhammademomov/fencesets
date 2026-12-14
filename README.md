# FenceSets

**[www.fencesets.com](https://www.fencesets.com/)**

Website of **[FenceSets](https://www.fencesets.com/)**, [composite fence kits](https://www.fencesets.com/shop.html) supplied from Kentucky: complete WPC composite fence kits (1 box = 1 section, 6 × 6 ft).

## Structure

| Folder | What it is |
|---|---|
| `site/` | Static website (vanilla HTML/CSS/JS): home, shop, product pages, fence calculator, cart, contractor program, support |
| `video/` | Remotion project for the installation video (`site/install-guide.mp4`) |
| `share/` | Screenshots, catalog PDF and the feedback prompt |
| `backup-v1/` | Previous (dark) version of the site |

## Run locally

```bash
python3 -m http.server 8765 --directory site
```

Open http://localhost:8765

## Re-render the video

```bash
cd video && npm install
npx remotion render src/index.ts InstallGuide ../site/install-guide.mp4 --codec=h264 --crf=26
```

## Settings

Prices, discount, contacts and the form endpoint live in `CONFIG` in `site/data.js`.

## Status

Phase 1 done: catalog, product pages, calculator and browser cart. Online checkout, accounts, the contractor portal and the admin panel still need a backend (Phase 2+).

## Search engines and AI assistants

`server/seo.mjs` sends every public page already drawn, with title, description, canonical address, structured data, `sitemap.xml`, `robots.txt` and `llms.txt`. The address comes from `SITE_URL` (default `https://www.fencesets.com`). Titles and descriptions are edited in Admin → Pages.
