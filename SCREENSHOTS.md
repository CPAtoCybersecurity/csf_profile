# CSF Profile Assessment Database - Screenshots

All screenshots show the fictional company "Alma Security". The detailed assessment, evidence and findings ship with the app as sample data. The quarterly profile does not: it starts empty. The one shown here uses scores from the [case study](ASSESSMENT_CATALOG/7_CISO_Self_Assessment/), rounded down to whole numbers, and its links go to made-up addresses.

**Quarterly profile:** [Overview](#overview) · [Assess](#assess) · [Import links](#import-links) · [Compare](#compare) · [Trend](#trend)

**Detailed assessment:** [Dashboard](#dashboard) · [Requirements](#requirements) · [Controls](#controls) · [Assessments](#assessments)

**Evidence and admin:** [Artifacts](#artifacts) · [Findings](#findings) · [Scoring reference](#scoring-reference) · [Users](#users) · [Backup and restore](#backup-and-restore) · [Encrypted exports](#encrypted-exports)

## Overview

The app opens here. It shows the latest quarter's overall score, the score for each CSF function, the biggest movers since the previous quarter, the latest commentary, and any category that is not scored yet.

![Quarterly overview with an overall score of 4.95 for Q4 2026](public/screenshots/quarterly-overview.png)

Every page also has a dark mode. The switch is in the toolbar.

![The same overview in dark mode](public/screenshots/quarterly-overview-dark.png)

## Assess

Score one subcategory in each of the 22 categories from 1 to 10. Expand a row to change its subcategory, add commentary, or link the controls, documents and tests behind the score. Last quarter's commentary appears under the box.

![Scoring Q4 2026, with the Risk Management Strategy row expanded](public/screenshots/quarterly-assess.png)

## Import links

Add many links at once from pasted rows or a CSV file. The preview marks each row ready, duplicate or rejected before anything is added.

![Preview of links to import, with one duplicate and one rejected row](public/screenshots/import-links.png)

## Compare

Put any two quarters side by side, and filter to what improved, declined or stayed the same. Expand a row to read the commentary behind a change and open its links.

![Comparing Q3 2026 with Q4 2026](public/screenshots/quarterly-compare.png)

## Trend

Follow the overall and per-function averages across every quarter. The shaded band marks scores above 8, "Too Much Security".

![Average scores from Q2 to Q4 2026](public/screenshots/quarterly-trend.png)

---

## Dashboard

The dashboard for a detailed assessment. It compares actual scores with targets by function and quarter. Further down are evidence completeness, assessment status, controls by owner and priority gaps.

![Detailed assessment dashboard](public/screenshots/detailed-dashboard.png)

## Requirements

Search and filter the CSF 2.0 implementation examples, and see which ones have an owner, artifacts or findings.

![Requirements table](public/screenshots/requirements.png)

Select a row to open its details: the category and subcategory descriptions, the NIST implementation example, and how the organization implements it.

![Requirement detail panel](public/screenshots/requirement-detail.png)

## Controls

Record how each control is implemented, with its status, owner, stakeholders and linked requirements.

![Controls table](public/screenshots/controls.png)

## Assessments

Keep several assessments side by side, each with its own scope and progress.

![Assessments list](public/screenshots/assessments.png)

Open an assessment and select **Score Assessment** to work through it. The test procedure is on the left. The assessment methods, scores and observations for each quarter are on the right.

![Scoring DE.AE-02 in the detailed assessment](public/screenshots/detailed-scoring.png)

---

## Artifacts

Keep a register of the evidence that supports an assessment. Import or export it as CSV.

![Artifacts table](public/screenshots/evidence-artifacts.png)

## Findings

Track each gap with its priority, status, root cause, owner, due date and remediation plan.

![Finding with a remediation plan](public/screenshots/finding-detail.png)

## Scoring reference

The scoring legend behind every score, from the Mastering Cyber Resilience textbook by AKYLADE. Red marks too little or too much security, yellow marks "Some Security", and green marks "Just Right".

![Scoring reference](public/screenshots/scoring-reference.png)

## Users

List the people you assign as owners, assessors and stakeholders. These are records, not logins.

![Users page](public/screenshots/user-management.png)

## Backup and restore

Download the complete database, restore it, and choose how often to be reminded. Backup files are not encrypted.

![Backup and restore settings](public/screenshots/settings-backup.png)

## Encrypted exports

When you export assessments to CSV, you can set a password. The download is then an encrypted `.enc.csv` file. The README explains [how to decrypt it](README.md#how-to-decrypt).

![Export dialog with an optional password](public/screenshots/encrypted-export.png)
