# Seller’s Page / Private Desk

Personal fashion resale workspace. Minimal monochrome UI; Korean task labels.

## Run

No build step or API key required.

```sh
python3 -m http.server 8080 --directory dist
```

Open http://localhost:8080. Host `dist` on any static host for HTTPS bookmarklet and clipboard support.

## Features

- Import listings from Bunjang, Joongna and Fruits Family using source-page bookmarklets
- Preserve original descriptions and line breaks; prepare listing images
- Generate platform-specific listing codes, titles and descriptions
- Track sale states per platform in this browser
- Preview and undo bulk price reductions
- Fee and reverse settlement calculators
- Collapsible bookmarklet with proportional size control

Product records stay in local browser storage. The repository contains application code only. A private repository alone does not make a deployed website private; retain authenticated hosting for personal-only access.
