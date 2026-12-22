# Fonts

The site uses three licensed families from the Figma file. The licence files are not in this repo, so drop them in here as WOFF2 with these exact names (the `@font-face` rules in `css/styles.css` point at them):

| File | Family (Figma name) | Weight |
| --- | --- | --- |
| `TWKLausanne-100.woff2` | TWK Lausanne | 100 |
| `TWKLausanne-300.woff2` | TWK Lausanne | 300 |
| `TWKLausanne-400.woff2` | TWK Lausanne | 400 |
| `ClarenvilleTrial-200.woff2` | Clarenville Trial VAR | 200 |
| `ClarenvilleTrial-400.woff2` | Clarenville Trial VAR | 400 |
| `RBVitruvTextTest-400.woff2` | RB Vitruv Text Test | 400 |

Until these are present the site falls back to Helvetica/Arial (sans) and Georgia (serif), so layout is intact but the type will not match the frames.

Weights are capped at 600, per the brand guidelines.
