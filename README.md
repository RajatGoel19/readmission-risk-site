# SafeStay Hospital Check

A free public website that compares 2,833 U.S. hospitals on 30-day
readmissions, overall and for six conditions, using official CMS data.

Live site: https://rajatgoel.me/readmission-risk-site/

Version 1.0, December 2026. See `changelog.html` for the dated record of
changes and corrections.

## What is here

```
index.html        the site (single page, no build step)
changelog.html    dated change log
css/, js/         styles and the browser code (search, comparison, calculator,
                  shareable links, printable hospital profile)
data/
  facilities.json                 hospital lookup table used by the site
  safestay_hospitals_v1.0.csv     the same hospitals as a table, with CMS facility IDs
  results.json, web_model.json    model summary and the calculator's coefficients
docs/SafeStay_methods_v1.0.pdf    methods note and data dictionary
```

## Data sources

- CMS Hospital Readmissions Reduction Program, fiscal year 2026
  (discharges from 1 July 2021 to 30 June 2024)
- CMS Hospital General Information
- County Health Rankings 2025, for county income, insurance and rurality

Nursing designations shown on the site are matched from the public ANCC
directories. The match is imperfect and the directories are incomplete, so
designations are not part of the downloadable table.

## How to cite

Goel R. SafeStay Hospital Check, version 1.0. December 2026.
https://rajatgoel.me/readmission-risk-site/

The hospital table is archived on Zenodo: Goel R. SafeStay hospital table:
30-day readmission ratios for 2,833 U.S. hospitals (CMS HRRP fiscal year 2026),
version 1.0. Zenodo. 2026. https://doi.org/10.5281/zenodo.25546614
The same table is on Kaggle:
https://www.kaggle.com/datasets/rajatgoel19/safestay-us-hospital-readmission-ratios-fy2026

The modelling approach is described in: Goel R, Mohammad AF, Vuppala S,
Viswanadham DP. Readmission prevention in healthcare using AI. Procedia
Computer Science. 2026. https://doi.org/10.1016/j.procs.2026.10.217
Code and data for that study, with the December 2026 corrected rerun:
https://github.com/RajatGoel19/Readmission-Prevention-in-Healthcare-using-AI

## Tell us how you used it

If you used the site or the table in your work, teaching or reporting, please
open an issue with the "I used SafeStay" template, or email
rajatgoel19@gmail.com. Corrections are welcome the same way.

## Run locally

```bash
python -m http.server 8000   # then open http://localhost:8000
```

The page is fully static. The search, the comparison and the calculator run in
the browser, and no patient data is involved.

## Licence

Code: MIT (`LICENSE`). Text, figures and the derived table: CC BY 4.0
(`LICENSE-CONTENT.md`). CMS source files are U.S. government public data.

SafeStay is a personal research project built from public data. It is general
information, not medical advice and not a medical device.

Magnet and Pathway to Excellence are registered trademarks of the American
Nurses Credentialing Center. SafeStay Hospital Check is neither sponsored nor
endorsed by ANCC.
