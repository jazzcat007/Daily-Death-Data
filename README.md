# 💀 Daily Death Data 💀

A neon retro **actuarial death clock** for one unnamed subject (you know the one), rebuilt
from the [original Daily-Death-Data repo](https://github.com/jazzcat007/Daily-Death-Data) to be
**data-accurate** instead of made-up. Drop `index.html` on GitHub Pages and it just works —
no build, no dependencies, no names.

## What changed vs the original

| | Original | This version |
|---|---|---|
| Mortality basis | flat 0.12/yr joke number | **SSA Period Life Table 2023** (2026 Trustees Report), single-age q<sub>x</sub>, ages 0–119, male & female, embedded |
| Daily risk | `annual / 365` on the fake number | piecewise-constant hazard: `1 − e^(−h·RF/365.2425)` at exact attained age |
| Age precision | whole years | exact attained age, prorated to the fraction of the current age-year remaining |
| Risk factors | guessed multipliers (1.2, 1.3, 1.4 …) | peer-reviewed relative risks with citations shown on-page |
| Outputs | one annual % | daily odds, annual vs average-American delta, 1/5/10-yr cumulative, survival to 80/85/90/95/100, life expectancy (exact integral), **median exit date + sunrise countdown**, age-vs-death-probability chart, per-birthday feed |
| Subject | hardcoded | fully editable form, presets, shareable URL (`?s=base64`), localStorage |
| Validation | none | 30-assertion actuarial test suite + UI smoke test (`node test/*.js`) |

## Default subject (documented public data, no name used)

- **Born** June 14, 1946 · male · **6'3", 238 lb** (BMI 29.7) — June 2026 physician memo, as reported
  by AP; April 2025 memo said 224 lb ([coverage](https://www.timesnowworld.com/trending-news/trump-weight-gain-medical-check-2025-article-154446282))
- **Never smoked, never drank** (documented teetotaler)
- **Fast-food/ultra-processed heavy diet** (extensively documented)
- **Light activity** — regular golf, otherwise sedentary
- **Sleeps under 6 h** (self-reported ~4–5 h)
- **Elite healthcare** (round-the-clock presidential care) — inferred protective factor
- **Both parents lived past 85** (father 93, mother 88) — documented
- **Maximum-stakes occupation**; **hospitalized COVID with oxygen, Oct 2020**; **partnered**

### Headline output (computed 2026-12-07, age 80.48)

- Chance of dying today: **0.020%** → **1 in 4,958** (average American his age: 1 in 6,381)
- Annual mortality at age 80: **7.10%** vs 5.56% average → net risk ×1.287
- Remaining life expectancy: **7.0 yr** vs 8.2 yr average
- Probability of reaching 85: **65%**; reaching 90: **29%**
- **Projected median exit: ≈ June 20, 2033** (median age 87.0) — the fully average-risk version of the same person buys ~15 extra months (Sept 2034)

## Methodology

1. **Baseline:** SSA period life table qx by single age (2023, as used in the 2026 Trustees Report,
   OACT table 4c6). Today→next-birthday risk is `1 − e^(−h·RF·(1−f))` with `h = −ln(1−qx)`, the
   exact fraction `f` of the current age-year elapsed.
2. **Factors:** each documented trait applies a relative-risk multiplier to the age-specific hazard
   (the standard "mortality scale factor" approach). On the page these are presented as our own
   demo choices — the study names below are engineering notes for the curious, printed nowhere
   in the shipped file:
   smoking ×2.5 current/×1.6 recent quitter/×1.25 long-quit (Thun *NEJM* 2013; Pirie *BMJ* 2013);
   BMI per-5-unit HR 1.18 above 25, neutral 18.5–25, flattened at 35, halved after 65 (Global BMI
   Mortality Collaboration, *Lancet* 2016); ultra-processed diet ×1.15 (Lane *BMJ* 2024);
   inactivity ×1.25, light ×1.10 (WHO 2020); heavy alcohol ×1.7 (Wood/GBD *Lancet* 2018);
   short sleep ×1.15 (Cappuccio *Sleep* 2010); limited care ×1.3 (Wilper *AJPH* 2009);
   both parents ≥85 ×0.85 (Terry *JAGS* 2008); social isolation ×1.3, partnered ×0.9
   (Holt-Lunstad *Perspect Psychol Sci* 2015); job strain ×1.08 [inferred] (Kivimäki *Lancet* 2012);
   hospitalized COVID ×1.10 [inferred, decaying] (Al-Aly *Nat Med* 2022);
   elite care ×0.90 [inferred]. Total clamped ×0.5–×3.2.
3. **Derived:** life expectancy = exact integral of the adjusted survival curve; median exit date =
   survival crossing 50%, mapped back to the calendar via 365.2425-day years (± a few days).

**Limitations:** 2023 period rates applied to a 1946-born cohort, no future-improvement trend;
multipliers are population-relative; single-point estimates, no confidence band. It's a party
favor wearing a lab coat — see the on-page disclaimer.

## Live data — the predictions update themselves

On every page load (and via **⟳ Update live data**) the site pulls the newest
**CDC/NCHS provisional all-cause weekly deaths by age band** — data.cdc.gov dataset
[`53g5-jf7x`](https://data.cdc.gov/resource/53g5-jf7x) (CORS-enabled, updated weekly) —
and recalibrates the life table against reality:

1. Take the 65+ all-cause weekly totals; drop the 2 most recent weeks (they're still incomplete);
   average a 10-week window (weeks `2026-09-05 → 2026-11-07` as of build time: ≈44,973 deaths/wk).
2. Compute the deaths the same SSA table would expect over the same window given the current
   Census population structure (NC-EST2025 single-age×sex estimates, embedded; 100+ distributed
   by survival weights): ≈48,837/wk.
3. The ratio (observed/expected ≈ **×0.921** on build day — 2026 mortality is running below the
   2023 baseline) becomes a hazard multiplier for ages **55+** (linear ramp 55→65), clamped
   ×0.8–×1.25. Flu waves push predictions up within weeks; calm years pull them down.

Caching: 12 h in localStorage, with a "Baseline only" switch; every failure path degrades
gracefully (cache → baseline) and the provenance chip always shows the exact window, observed
and expected counts, and fetch time. Younger age bands are deliberately not calibrated —
NCHS coding completeness for deaths under 65 is too patchy to trust for calibration.

**Validated by tests:** `test/fixtures/nchs_rows.json` freezes a live feed snapshot;
the suite asserts calibrate() returns ×0.9209 with observed 44,973/wk, that ×1.15 calibration
scales hazards exactly, clamps at ×1.25, blends via the 55→65 ramp, and the UI smoke test runs
the whole boot→fetch→chip→factor-table pipeline with a mocked feed — plus a live network
integration check performed at build time.

## Run & test

```bash
open index.html          # or any static host (GitHub Pages)
node test/engine.test.js # 30 actuarial assertions vs SSA anchors
node test/ui.smoke.js    # DOM-free UI smoke test
```

## Make it anyone else

Edit the dossier in the page (it persists in localStorage), or use **Average-risk factors** for
the same-age neutral comparator, or click **Copy link** to mint a `?s=<base64>` URL that encodes
any subject. Nothing on the page names anyone.
