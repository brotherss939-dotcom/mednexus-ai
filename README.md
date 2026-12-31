# MEDNEXUS AI — Bilingual Healthcare Operations MVP

Synthetic-data demonstration platform for bilingual healthcare operations in the Gulf region.

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:3000. The API runs on http://localhost:8787 and proxies through Vite.

## Scripts

- `npm run dev` — run API and web together
- `npm run build` — build frontend and bundle server
- `npm run typecheck` — TypeScript checks for app and server
- `npm run test` — run automated tests
- `npm run db:reset` — reset the synthetic SQLite database

## Demo access

- Public demo organisation slug: `mednexus-demo`
- Enterprise users: `admin@mednexus.demo`, `operations@mednexus.demo`, `clinician@mednexus.demo`, `viewer@mednexus.demo`
- Second tenant: `admin@altcare.demo`
- Demo password: `DemoOnly-2026!`

## Notes

All records are synthetic demo data. Clinical and imaging modules are research demonstrations only. No real integrations, approvals, customers, revenue, or clinical validation is claimed.

## 3D digital twin

The executive dashboard includes an interactive 3D campus twin built with Three.js (WebGL). It uses procedural geometry with PBR materials, environment lighting, soft shadows, orbit camera controls, selectable buildings connected to demo data records, and animated operations. A lightweight 2D SVG fallback is available via the "2D view" button.

Limitations:
- Buildings and equipment are procedural geometry, not GLTF/GLB assets (no external model files ship with the demo).
- Ambient occlusion uses contact shadows; screen-space AO post-processing is not enabled for performance.
- Camera controls are orbit-style; no fly-through mode.
- Mobile devices use reduced geometry, no shadows, and a lower pixel ratio for performance; a 2D fallback is provided.
- Labels follow the app language (English/Arabic). Bahasa Melayu labels are not included in this demo.
