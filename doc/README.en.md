# X4: Foundations — Production & Storage Planner

[简体中文](../README.md)

A free, ad-free web app for **X4: Foundations** (calibrated to **9.0 Empire** unpacked game data and ready for **10.0** live updates), covering the base game and all major DLC economies (*Split Vendetta*, *Cradle of Humanity*, *Tides of Avarice*, *Kingdom End*, *Timelines*, and *9.0 Empire* Kha'ak scrap recycling chains). It calculates bidirectional station production chains, closed-loop workforce supplies, and 3D storage buffer allocations, running entirely in the browser with no backend server required.

## Features

### Planning Tools

- **Bidirectional Chain Solver**:
  - **Reverse Mode**: enter desired hourly output rates for one or more target wares to solve all upstream intermediate factory counts and raw resource mining requirements.
  - **Forward Mode**: enter available raw or intermediate resource supply caps per hour to automatically identify the primary bottleneck resource (100% utilized) and calculate maximum sustainable downstream output.
- **Closed-Loop Workforce Matrix**: models X4's exact workforce efficiency mechanic (increasing module output without increasing input consumption) across all 6 playable races (Argon, Teladi, Paranid, Split, Boron, Terran), with Gaussian elimination solving for self-sufficient on-station food and medical supply loops.
- **3D Storage Buffer Estimator**: calculates per-ware and total storage volumes ($\text{m}^3$) over a configurable safety buffer duration (hours) across **Container**, **Solid**, and **Liquid** storage categories, recommending both pure Large (`L`) module counts and optimal `L / M / S` module combinations.
- **Dual Interactive Views**:
  - **Production Flow Graph**: automatic hierarchical DAG node graph (`React Flow` + `Dagre`) featuring inline built-module count overrides (`+/-`), per-ware faction recipe selectors, animated hourly item and volume edge flows, and one-click external-import locks.
  - **Tables & Storage Breakdown**: stacked storage occupancy bars, a production module Bill of Materials (BOM), and a complete material throughput balance sheet.

### Live Database & 10.0 Studio

- **Official Unpacked Dataset**: ships with 62 standard wares, 67 production and scrap-recycling recipes (including co-produced recycler byproducts), 6 race habitat profiles, and official S/M/L storage capacities.
- **In-Browser Database Studio**: edit, add, or delete any ware volume, transport category, average price, production cycle time, input/output batch ratio, workforce cap and bonus, sunlight sensitivity toggle, habitat consumption rate, or storage module capacity directly in the UI. Customizations persist in `localStorage` with one-click JSON import, JSON export, and vanilla reset.
- **CLI Data Synchronizer**: run `npm run sync-data` to re-sync unpacked game JSON datasets when X4 10.0 or future updates release.

### Languages

The interface and official game texts are available in **English** and **简体中文**, switchable instantaneously from the header toggle button.

## Development

Built with [React](https://react.dev) 19, TypeScript, [Vite](https://vite.dev) 6, [Tailwind CSS](https://tailwindcss.com) 4, [React Flow](https://reactflow.dev), and [Lucide](https://lucide.dev) icons. Requires Node.js 20+ (Node.js 22+ or 24+ recommended).

```bash
npm install
npm run dev        # start dev server on http://127.0.0.1:5173
npm test           # run solver unit tests (Vitest)
npm run build      # typecheck and build static bundle into dist/
npm run preview    # preview production bundle locally
npm run sync-data  # sync official unpacked X4 JSON data from upstream
```

### Project layout

| Path | Contents |
| :--- | :--- |
| `src/engine/solver.ts` | Bidirectional linear matrix solver, closed-loop workforce, and 3D storage engine |
| `src/data/defaultX4Database.ts` | Official unpacked X4 wares, production recipes, habitats, and storage specs |
| `src/data/presets.ts` | Quick station complex presets (Commonwealth HQ, Terran Trinity, Shipyard, Forward Mining) |
| `src/i18n/index.tsx` | Interface translations and localized game-entity display helpers |
| `src/components/ProductionFlowGraph.tsx` | Interactive DAG topology graph (`@xyflow/react` + `@dagrejs/dagre`) |
| `src/components/QuantitativeTableView.tsx` | Storage distribution bars, module BOM table, and ware balance sheet |
| `src/components/DatabaseStudioModal.tsx` | Live in-browser database editor and JSON importer/exporter for X4 10.0 and mods |
| `scripts/sync-official-x4-data.mjs` | Script to pull and convert unpacked X4 XML/JSON datasets into TypeScript |
| `.github/workflows/github-pages.yml` | Automatic static deployment workflow for GitHub Pages |

### Translations

`src/data/defaultX4Database.ts` holds only language-neutral stats and IDs. All interface strings and game entity names live in per-language bundles at `src/i18n/locales/<locale>.json`. To add a language, copy a bundle, translate it, and drop it into that folder — it is discovered automatically (the header switch becomes a dropdown at 3+ languages). `npm run sync-data` fills official entity names into every bundle present.

## Deployment

Because the production build (`dist/`) consists purely of static client-side assets, you can publish a shareable live URL for free without buying a domain or running a server:

1. **GitHub Pages (pre-configured)**: push this repository to GitHub, navigate to **Settings → Pages → Build and deployment → Source**, and select **GitHub Actions**. Every push automatically deploys to `https://<your-username>.github.io/<repo-name>/`.
2. **Cloudflare Pages or Vercel**: connect your GitHub repository with Build Command `npm run build` and Output Directory `dist` to obtain a free `*.pages.dev` or `*.vercel.app` URL backed by a global CDN.

## Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run build` locally before opening a pull request.

## License

MIT License

X4: Foundations is a trademark of Egosoft. This project is not affiliated with or endorsed by Egosoft.
