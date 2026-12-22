# CSF Profile — Free, Open-Source NIST CSF 2.0 Assessment Tool

A free, open-source tool for tracking your security posture against the NIST Cybersecurity Framework (CSF) 2.0, one quarter at a time. Pick one subcategory in each of the 22 CSF categories, score it from 1 to 10, and see what improved, what slipped and why. Link each one to the controls, documents and tests you keep elsewhere.

When you need more depth, the same app runs detailed assessments: score individual requirements against a target, record what you examined, and track evidence and findings. It is a lightweight alternative to a commercial GRC platform. There is no account to create, and your data stays in your browser.

**[🚀 Try the Live Demo](https://csf-profile-app.pages.dev)** — no install required. The demo is updated separately, so it can be older than the version described here.

[![Quarterly overview for the fictional company Alma Security: the overall score, a score for each CSF function, the biggest movers and the latest commentary](public/screenshots/quarterly-overview.png)](SCREENSHOTS.md)

## Quick Start

1. **Open the app** — [install it](#installation-and-setup) to get the version described here.
2. **Create a profile** — on the **Overview**, enter a company name, a year and a quarter.
3. **Score the quarter** — in **Assess**, give each category's subcategory a whole number from 1 to 10. Leave anything you have not assessed as "Not scored".
4. **Say what changed** — add commentary for the quarter, and expand a row to comment on one category.
5. **Link the evidence** — in the expanded row, add links to the controls, documents and tests behind a score. See [Links](#links-to-controls-documents-and-tests).
6. **Back it up** — select **Back up now** in the toolbar. Your work exists only in this browser until you do. See [Backups](#backups).
7. **Come back next quarter** — select **New quarter**, score again, then open **Compare** to see the difference.

### Tap through the app

The screenshots show the fictional company "Alma Security".

<table>
  <tr>
    <td align="center" width="25%"><a href="public/screenshots/quarterly-assess.png"><img src="public/screenshots/quarterly-assess.png" width="100%" alt="Quarterly assessment"></a><br><sub><b>Score a quarter</b></sub></td>
    <td align="center" width="25%"><a href="public/screenshots/quarterly-compare.png"><img src="public/screenshots/quarterly-compare.png" width="100%" alt="Quarterly comparison"></a><br><sub><b>Compare two quarters</b></sub></td>
    <td align="center" width="25%"><a href="public/screenshots/quarterly-trend.png"><img src="public/screenshots/quarterly-trend.png" width="100%" alt="Quarterly trend"></a><br><sub><b>Follow the trend</b></sub></td>
    <td align="center" width="25%"><a href="public/screenshots/import-links.png"><img src="public/screenshots/import-links.png" width="100%" alt="Import links preview"></a><br><sub><b>Link the evidence</b></sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><a href="public/screenshots/detailed-dashboard.png"><img src="public/screenshots/detailed-dashboard.png" width="100%" alt="Detailed assessment dashboard"></a><br><sub><b>Detailed dashboard</b></sub></td>
    <td align="center" width="25%"><a href="public/screenshots/detailed-scoring.png"><img src="public/screenshots/detailed-scoring.png" width="100%" alt="Scoring one requirement"></a><br><sub><b>Test one requirement</b></sub></td>
    <td align="center" width="25%"><a href="public/screenshots/finding-detail.png"><img src="public/screenshots/finding-detail.png" width="100%" alt="Finding with a remediation plan"></a><br><sub><b>Track findings</b></sub></td>
    <td align="center" width="25%"><a href="public/screenshots/settings-backup.png"><img src="public/screenshots/settings-backup.png" width="100%" alt="Backup and restore settings"></a><br><sub><b>Back up and restore</b></sub></td>
  </tr>
</table>

**[More Screenshots](SCREENSHOTS.md)** - See the application in action

## Your Capstone in 5 Steps

Building your GRC portfolio artifact for a Simply Cyber Academy course? Use the **Detailed assessment** pages. Here's the whole arc:

1. **Open the app** — [csf-profile-app.pages.dev](https://csf-profile-app.pages.dev) (no install), or pick another door below.
2. **Explore the sample** — a detailed CSF 2.0 assessment of fictional "Alma Security" is pre-loaded. Open **Dashboard** to see where you're headed.
3. **Score your scope** — in **Assessments**, create your own, choose what is in scope, and score current vs. target state using the built-in [0-10 scoring legend](#scoring-system).
4. **Document observations and findings** — record what you examined, who you interviewed, what you tested, and link evidence artifacts.
5. **Export and report** — export your CSV workpapers and write up results; use the [example audit report](ASSESSMENT_CATALOG/6_Audit_Report/) as your template. That deliverable is your portfolio piece.

![Simply Cyber Academy Logo](public/SC_SimplyCyberAcademy_color.png)

## 🏛️ As Seen On NIST.gov

The videos and the Excalidraw walkthrough on this page were made with an earlier version of the interface. The assessment method is the same, but the screens look different now.

[![CSF Profile Assessment Quick Overview](https://img.youtube.com/vi/Zf-84mT17VQ/0.jpg)](https://youtube.com/shorts/Zf-84mT17VQ)

> **👆 Click the image above** to view a short explainer video.

## 🎬 As Seen On CISO Tradecraft!


[![CISO Tradecraft Feature](https://img.youtube.com/vi/4uI-tsaLWaI/0.jpg)](https://www.youtube.com/watch?v=4uI-tsaLWaI&t=1808s)

> **👆 Watch the overview** with G Mark Hardy.

[![CSF Profile Assessment Tool — full walkthrough on Excalidraw](public/screenshots/excalidraw-walkthrough.png)](https://app.excalidraw.com/l/1U6BgkXrdYQ/tLdWtKGDaG)

> **👆 Click the image above** to check out the walkthrough on Excalidraw.

## 🚪 Choose Your Door

The same NIST CSF 2.0 guidance, flattened into proper tables, ships in four formats. Pick the one that fits how you work — you don't need to install the app to get value from this repo:

| Door | Best for | Start here |
|------|----------|------------|
| 📊 **Spreadsheets** | Excel / Power Query users; feeding your AI assistant; zero-tooling quick start | [GET_THE_SPREADSHEETS/](GET_THE_SPREADSHEETS/) |
| 📝 **Notion template** | Individuals and small teams who want a free, dynamic CSF database — no GRC tool budget needed | [GET_THE_NOTION_TEMPLATE/](GET_THE_NOTION_TEMPLATE/) |
| 💻 **React app** | Anyone tracking a quarterly score, and consultants and analysts who want a guided assessment workflow ([or just try the demo](https://csf-profile-app.pages.dev)) | [INSTALL_THE_APP/](INSTALL_THE_APP/) or [Installation](#installation-and-setup) below |
| 🎓 **Practice case study** | Career-changers building a GRC portfolio — run a full assessment of fictional "Alma Security" | [ASSESSMENT_CATALOG/](ASSESSMENT_CATALOG/) |

## 🤝 Contributing

This project is intentionally a first-contribution-friendly repo for GRC practitioners and career-changers — **including contributions that require no code at all** (test procedures, assessment artifacts, case-study findings, documentation). Coders are equally welcome: features, bug squashes, and UI improvements are labeled in [Issues](https://github.com/CPAtoCybersecurity/csf_profile/issues).

👉 Start with [CONTRIBUTING.md](CONTRIBUTING.md). It has two tracks: a catalog test procedure, or a change to the app. Filter issues by [`good first issue`](https://github.com/CPAtoCybersecurity/csf_profile/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) to find a starting point. After your pull request merges, you are listed under [Contributors](#contributors).

Find in depth videos for CSF profile assessments and this tool in Simply Cyber Academy here: [https://academy.simplycyber.io/p/accrp](https://academy.simplycyber.io/p/accrp)

## Installation and Setup

### Walkthrough:

[![CSF Profile Assessment Tool Demo](https://img.youtube.com/vi/xWo9owjk75c/0.jpg)](https://youtu.be/xWo9owjk75c)

### Installation:

[![Video Title](https://img.youtube.com/vi/h206z7wIYqY/0.jpg)](https://youtu.be/h206z7wIYqY)

### Prerequisites by Operating System

#### macOS

macOS typically comes with Git pre-installed. You only need to install Node.js:

1. Download and install Node.js from [nodejs.org](https://nodejs.org/) (LTS version recommended)
2. Verify installation by opening Terminal and running:

   ```
   node --version
   npm --version
   ```

#### Windows

1. **Install Git first**: Download and install Git from [git-scm.com](https://git-scm.com/download/win)

   * During installation, you can accept the default options
2. **Install Node.js**: Download the MSI installer from [nodejs.org](https://nodejs.org/) (LTS version recommended)

   * Run the MSI installer and follow the prompts
3. **Open PowerShell** to run the installation commands below

   * Press `Win + X` and select "Windows PowerShell" or search for "PowerShell" in the Start menu

#### Kali Linux / Debian-based Linux

1. Update your package manager and install Node.js:

   ```bash
   sudo apt update
   sudo apt install nodejs npm git
   ```

### Installation Steps

1. **Clone the repository**

   ```
   git clone https://github.com/CPAtoCybersecurity/csf_profile
   cd csf_profile
   ```

2. **Install dependencies**

   ```
   npm install
   ```

3. **Start the development server**

   ```
   npm start
   ```

4. **Access the application**
   Open your browser and navigate to [http://localhost:3000](http://localhost:3000)

[INSTALL_THE_APP](INSTALL_THE_APP/) covers two more options: installing the web app from Chrome or Edge so it works offline, and building the desktop version.

## Encrypted Exports (.enc.csv)

Exporting assessments to CSV offers optional password protection. If you provide a password, the downloaded file will be named like:

- `assessments_YYYY-MM-DD.enc.csv`

This is an encrypted file format intended for secure backup/storage. It will not open directly in Excel/VS Code.

### How to decrypt

Use the provided Node script to decrypt an encrypted export back into a regular CSV:

**Note:** The script works on modern Node versions (Node 18+ recommended). On Node 22+ `globalThis.crypto` is read-only; the script handles this internally.

```bash
node scripts/decrypt-export.mjs --in <input.enc.csv> --out <output.csv>
```

Example:

```bash
node scripts/decrypt-export.mjs --in assessments_2026-01-19.enc.csv --out assessments_2026-01-19.csv
```

If the password is wrong (or the file is modified), decryption will fail.

Security note: Passing `--password` on the command line may save it in your shell history. If needed for automation, you can still provide `--password "..."`.

### Environment Variables Configuration (Optional)

The application uses an optional `.env` file for backend configuration. It holds three optional credentials: a Claude API key and a Notion token, both used only by the backend, and an access key that you make up and also enter in the browser to use the Notion import. Copy `.env.example` to `.env` to get started:

```bash
cp .env.example .env
```

#### Claude AI Assistant (server-side key)

The AI Assistant's Claude integration is configured **on the backend only** — the browser never sees or stores the API key:

- `CLAUDE_API_KEY` - Your Anthropic API key (used by the backend proxy at `/api/ai/claude`)
- `CLAUDE_MODEL` - Optional model override (defaults to `claude-sonnet-4-20250514`)

Set these in the backend environment (or `.env`) and restart the server. The frontend shows a "Ready" badge when the key is configured (via `GET /api/ai/status`, which returns a boolean only). Without a key, Claude requests return a mock response so local development still works.

#### Notion import (server-side token)

The **Notion Import** page (Admin menu) reads a Notion database of CSF subcategories into your controls. It works with this repo's [Notion template](GET_THE_NOTION_TEMPLATE/) or any database that has a subcategory ID such as `GV.OC-01` in each row. It never writes to Notion.

1. In the [Notion developer portal](https://app.notion.com/developers/connections), create an **internal connection**. You need to be a workspace owner. Give it only the **Read content** capability, plus user information with email addresses if your owners are Notion people.
2. Copy its API token into `NOTION_TOKEN` in `.env`, and set `REACT_APP_API_URL='http://localhost:4000'`.
3. In the same file, set `NOTION_ACCESS_KEY` to a random password of at least 20 characters. This generates one: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`. Use a new value, not your Notion token.
4. In Notion, open the original database (not a linked view), then **•••** → **Add connections** → your connection.
5. Start the backend with `npm --prefix server install` and `node server/index.js`, and the app with `npm start`.
6. Open **Notion Import** and enter the access key when asked. The page remembers it until you close the browser tab. Choose the database, check the property mapping, and select **Preview changes**. Nothing is saved until you apply.

What to expect:

- **Imported:** control name, status, owner, stakeholders, implementation description, tests, frameworks and in-scope. Scores, quarterly results, remediation, artifacts and relation properties are not.
- **Syncing again** updates the same controls. If you edited a value in the app, your edit stays unless you tick the Notion value.
- **Rows that can't be matched** (no ID, an ID outside CSF 2.0, or the same ID twice) are listed and skipped.
- **Limits:** 2,000 rows per database, and 25 people or mentions per property.
- **Access:** the backend has no sign-in, so its Notion routes answer only requests that carry the access key. They also refuse requests that are clearly not from the same computer; see `NOTION_ALLOW_REMOTE` in `.env.example`.
- The desktop app and static hosting have no backend, so the import doesn't work there.

To try it without a Notion account, run `npm --prefix server run mock:notion`, then start the backend with `NOTION_API_BASE_URL=http://localhost:4010 NOTION_TOKEN=mock-token NOTION_ACCESS_KEY=try-the-notion-import`, and enter `try-the-notion-import` as the access key. That key is public, so the backend accepts it only with the mock's token.

**Recommended: Using a `.env` file (All platforms)**

The easiest approach for all platforms is to use a `.env` file in the project root:

1. Copy `.env.example` to `.env`
2. Edit `.env` and fill in your values
3. The `.env` file is automatically excluded from version control
4. Start the backend from the project root, in its own terminal:

   ```bash
   npm --prefix server install
   node server/index.js
   ```

5. Run `npm start` as normal. If it was already running, restart it so it picks up `REACT_APP_API_URL`.

**Important Security Notes:**
- Never commit your `.env` file to version control
- Never share your API tokens publicly
- Rotate tokens periodically for security
- The `.env` file is already listed in `.gitignore` to prevent accidental commits

### Troubleshooting (Kali Linux)

If you encounter issues with `react-scripts` not installing correctly on Kali Linux:

1. **Delete node_modules and reinstall:**

   ```bash
   cd csf_profile
   rm -rf node_modules
   rm package-lock.json
   npm install
   ```

2. **If issues persist**, try installing with the `--legacy-peer-deps` flag:

   ```bash
   npm install --legacy-peer-deps
   ```

3. **Verify react-scripts is installed:**

   ```bash
   ls node_modules/.bin/ | grep react-scripts
   ```

#### Docker Support (Coming Soon)

Docker support is planned for a future release. Draft Docker files are available in `_future/docker/` for reference. These require updates for production use with the new backend integration.

*Contributed by [@SecBurg](https://github.com/SecBurg)*

## Features

### Quarterly Profile

The app opens on the **Overview**: the current quarter's overall and per-function scores, the change since the previous quarter, the biggest movers, what is not scored yet, and the latest commentary. Behind it, the quarterly profile scores a company once a quarter against the 22 CSF 2.0 categories, with one selected subcategory in each. You can keep profiles for several companies.

* **Assess**: Score each selected subcategory from 1 to 10. Expand a row to change its subcategory or note what improved or changed. A category you have not scored stays "Not scored" and is left out of the averages.
* **Compare**: See any two quarters side by side, by category, by function, and overall. Expand a row to read the commentary behind a change.
* **Trend**: Follow the scores across every quarter.

Higher is not always better. Scores and averages above 8 carry the [scoring reference](#scoring-system)'s "Too Much Security" flag. A change that starts or ends above 8 shows its real numbers in a category of its own, and counts as neither an improvement nor a decline. Averages stay plain arithmetic.

A new quarter keeps the previous quarter's subcategories, with blank scores and commentary. You can pick a different subcategory at any time. When a category's subcategory differs between two quarters, the comparison marks it "Not comparable" and leaves it out of the averages instead of showing a change.

#### Links to controls, documents and tests

Link a subcategory to the controls, documents and tests you keep in another GRC tool. Expand a row in Assess to add, edit, open or remove its links. Each has a type, a title, a web address and an optional note.

Links belong to the company and the subcategory, not to a quarter, so they stay in place when you start a new quarter or select a different subcategory. Rows show a count of each type, **No links** filters to the subcategories without any, and Compare lists them read-only.

**Import links** adds many at once, pasted from a spreadsheet or read from a CSV file:

```csv
Subcategory ID,Type,Title,URL,Note
PR.AA-05,Control,AC-6 Least privilege,https://grc.example.com/controls/AC-6,
PR.AA-05,Test,Quarterly access review,https://grc.example.com/tests/118,Due in March
```

The header row and the note are optional. A preview marks each row ready, duplicate or rejected before anything is added, and the rows that were left out are listed again afterwards. One import takes up to 2,000 rows.

Only `http://` and `https://` addresses are accepted. The app never contacts them; they open in a new tab when you click. They are left out of shareable copies unless you include private data.

### Detailed Assessment

Use this when one score per category is not enough, for example for an audit or a client engagement. It is separate from the quarterly profile: scoring one does not change the other.

* **Assessments**: Choose which requirements or controls are in scope. For each one, record a current and a target score every quarter, the assessment methods used, and your observations. Test procedures from the community catalog sit beside the score.
* **Artifacts and Findings**: Keep a register of evidence, and track each gap with its root cause, owner, due date and remediation plan.
* **Dashboard**: See scores against targets by function and quarter, evidence coverage and priority gaps. Averages leave out items you have not scored, and say how many they cover when that is not all of them.
* **Reports**: Create an executive summary (PDF) or an audit report from the **Reports** menu in the toolbar.

To import controls from a Notion database, see [Notion import](#notion-import-server-side-token).

### AI Assistant (Optional)

The **AI** page analyzes gaps in an assessment, suggests how to close them, and answers questions. It uses either [Ollama](https://ollama.com), which runs on your own computer, or [Claude](#claude-ai-assistant-server-side-key), which sends your request to Anthropic through a backend you run. Everything else works without it.

### Backups

Everything is kept in your browser, so clearing your browser's site data deletes it. **Back up now**, in the toolbar and in Settings, downloads the complete database as one JSON file, including quarterly profiles and their links, assessments, evidence and inventory. The History log, theme, AI settings and your Notion Import choices are not part of a backup.

* **Store it somewhere private.** Backup files are not encrypted.
* **Restoring replaces everything.** **Settings > Backup and restore** swaps all current data for the contents of the file. It does not merge the two.
* **Restore into the same version or a newer one.** An older version of the app refuses a newer backup. Older backups still restore here.
* **Share a copy, not a backup.** On the same page, **Shareable Copy** leaves out your quarterly profiles and their links unless you choose to include private data.
* **Set a reminder.** The same page can remind you daily, weekly, monthly or quarterly.

### CSV and JSON Files

File-based exports run entirely in the browser — no backend required.

* **CSV export**: Controls, Assessments, Artifacts, Findings, Users and History each have an export button. Files open in Excel, Google Sheets, or any spreadsheet tool, and most names include the date.
* **JSON export**: Controls also export as JSON.
* **Jira and Confluence**: **Settings > CSV exchange** exports CSV files laid out for them.
* **CSV import**: Importing controls **replaces** all your current controls. Importing assessments, artifacts or findings **adds** to what you have. Back up first either way.

Quarterly profiles have no CSV export. A backup file is how you move them to another browser.

## Navigation

* **Quarterly profile**: Overview, Assess, Compare and Trend
* **Detailed assessment**: Dashboard, Requirements, Controls, Assessments and Metrics, for scoring individual NIST implementation examples
* **Evidence**: Inventory, Artifacts and Findings
* **Admin**: Reference (the scoring legend), History, Users, Notion Import, AI and Settings

## Scoring System

The tool uses a scoring system from 0-10. It comes from the Mastering Cyber Resilience textbook by AKYLADE. Quarterly profiles use whole numbers from 1 to 10. Detailed assessments score the current and desired state of each item from 0 to 10, or on a 5-point maturity scale that you choose when you create the assessment.

* **0-1.9**: Insecurity - Organization rarely or never implements this control
* **2.0-4.9**: Some Security - Organization sometimes implements this control, but unreliably
* **5.0-5.9**: Minimally Acceptable Security - Organization consistently implements this control with minor flaws
* **6.1-6.9**: Optimized Security - Organization consistently implements this control with great effectiveness
* **7.0-7.9**: Fully Optimized Security - Organization implements this control with fully optimized effectiveness
* **8.1-10.0**: Too Much Security - Organization implements this control at excessive financial cost

## Contributors

Thank you to everyone who has helped build this project.

| Name | GitHub |
| --- | --- |
| bad-antics | [@bad-antics](https://github.com/bad-antics) |
| bturnbough81 | [@bturnbough81](https://github.com/bturnbough81) |
| Caitlin "Kat" Gifford | [@sadako000](https://github.com/sadako000) |
| Chandra Shekar | [@chandra-64](https://github.com/chandra-64) |
| DrDoom26 | [@DrDoom26](https://github.com/DrDoom26) |
| Eric | [@ericrihm](https://github.com/ericrihm) |
| Evan Oseen | [@evanoseen](https://github.com/evanoseen) |
| Gerald Auger | [@gerryguy311](https://github.com/gerryguy311) |
| Huy | [@huy-sec](https://github.com/huy-sec) |
| Javierr83 | [@Javierr83](https://github.com/Javierr83) |
| Jay | [@jay23606](https://github.com/jay23606) |
| M.V.RAGHUPATHI SAI | [@M-V-RAGHUPATHI-SAI](https://github.com/M-V-RAGHUPATHI-SAI) |
| Mbonu Blessing | [@Nkemjiks](https://github.com/Nkemjiks) |
| Navneet Tewatia | [@navneet-97](https://github.com/navneet-97) |
| Orlando G. | [@greetingsog](https://github.com/greetingsog) |
| reddyshekhar | [@reddyshekharc55](https://github.com/reddyshekharc55) |
| Ronel Politesse | [@ElRonEl](https://github.com/ElRonEl) |
| Sarthak Bhagat | [@Sarthak-Bhagat2006](https://github.com/Sarthak-Bhagat2006) |
| Sebastian Sartele | [@Sebastians007](https://github.com/Sebastians007) |
| SecBurg | [@SecBurg](https://github.com/SecBurg) |
| Shafqat Baloch | [@shafqat-baloch786](https://github.com/shafqat-baloch786) |
| Ved K | [@Ved178](https://github.com/Ved178) |
| Vineeth Wilson | [@vineethwilson15](https://github.com/vineethwilson15) |

@bturnbough81 is credited for reporting [#354](https://github.com/CPAtoCybersecurity/csf_profile/issues/354), [#355](https://github.com/CPAtoCybersecurity/csf_profile/issues/355), [#356](https://github.com/CPAtoCybersecurity/csf_profile/issues/356) and [#357](https://github.com/CPAtoCybersecurity/csf_profile/issues/357), which led to fixes.

New here? [CONTRIBUTING.md](CONTRIBUTING.md) explains how to join this list. Notes on a few early contributions live in [CONTRIBUTORS.md](CONTRIBUTORS.md).

## About

CSF Profile Assessment Database **v2.2**, from the **Simply Cyber Academy** community.

![Simply Cyber Academy Logo](public/SC_SimplyCyberAcademy_color.png)

This is an open source project, and improvement ideas to drive cyber risk reduction with CSF assessments are welcome from the Simply Cyber and other awesome communities.

## Credit

This tool is based on the NIST Cybersecurity Framework (CSF), developed by the National Institute of Standards and Technology. The framework and implementation examples that make up the basis of this assessment are sourced from [NIST.gov](https://www.nist.gov/cyberframework). We acknowledge and appreciate NIST's work in creating this valuable resource for improving cybersecurity risk management.

As a demonstration of how to conduct CSF profile assessment, fictional company "Alma Security" is used, inspired by Daniel Miessler's open source Telos project here: [https://github.com/danielmiessler/Telos/blob/main/corporate_telos.md](https://github.com/danielmiessler/Telos/blob/main/corporate_telos.md)

## License

The source code of this project is provided under the MIT License. [https://github.com/CPAtoCybersecurity/csf_profile/blob/main/LICENSE](https://github.com/CPAtoCybersecurity/csf_profile/blob/main/LICENSE)

**Scope:** the MIT grant covers the code. Files under `src/data/` and `vendor/` carry their own licenses — generated data banks and vendored third-party content are governed by per-record license metadata, documented in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). A fork inherits those obligations along with the content.

## Disclaimer

By using this tool, you agree to the following:

```
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The CSF Profile Assessment Database is intended for educational and informational purposes only. While efforts have been made to ensure accuracy and functionality, this tool does not guarantee compliance with any regulatory requirements or complete protection against cybersecurity threats. Users implement this software at their own risk.

The creator and contributors of this project cannot be held liable for any damages, data loss, or security incidents that may occur through the use of this tool. Organizations should verify all assessment findings independently and consult with qualified cybersecurity professionals when making security decisions.

By downloading, installing, or using this tool, you acknowledge that you understand these risks and accept full responsibility for any outcomes resulting from its use.
