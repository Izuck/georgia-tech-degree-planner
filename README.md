this lowk all vibe coded but it works

# GT Degree Planner — Georgia Tech degree and course planner for Windows

An unofficial, free desktop app for Georgia Tech (GT / gatech) students. Pick your major, threads or
concentration, and any minors; drag courses into semesters; and the planner checks prerequisites,
corequisites and **when each course is actually offered**.

**[Download the Windows installer](https://github.com/Izuck/georgia-tech-degree-planner/releases/latest)** (about 1.5 MB).

![GT Degree Planner showing a semester plan with a prerequisite thread](docs/screenshot.jpg)

> Not affiliated with or endorsed by the Georgia Institute of Technology. Always confirm your plan with
> DegreeWorks and your academic advisor before you register.

## What it does

- **All 42 undergraduate majors and 86 minors**, with every thread, concentration, track and option, from
  the 2026–2027 Georgia Tech catalog.
- **Requirement tracking.** Each requirement shows what satisfies it and what is still missing, including
  Core IMPACTS areas, "choose N of" lists, credit-hour pools and free electives.
- **Prerequisite and corequisite checks** for about 4,200 courses, using Georgia Tech registration data.
- **Offering history.** Every course shows how many of the last four falls, four springs and three
  summers it ran, including online sections and the first-year summer session. Putting a
  spring-only course in a fall semester raises a warning. Department schedules
  (ECE, Math, Biology, Psychology, ChBE, Chemistry, EAS) are included where they are published.
- **Hover a course** to highlight its prerequisites and draw a thread to each one.
- **Drag and drop** any course from search, requirements or the plan into any term. Warnings show but
  never block. Right-click a course to move, mark or remove it.
- **Course search filters** and a **Recommended** feed of courses that fit your plan.
- **VS Code-style layout**: resizable, collapsible side bar (Ctrl+B), Problems panel (Ctrl+J), zoom
  (Ctrl+= / Ctrl+-), and the window remembers its size and layout.
- **Import your DegreeWorks audit.** Save your audit as a PDF, drop it in, and your AP, transfer,
  completed and registered courses are filled in. The file is read on your computer and your name and
  student ID are not stored.
- **Advanced standing exams and AP / IB credit.** Plan a course by GT exam: CS exams are in week 1, so a pass
  counts that term; Math (mid-semester) and Physics (finals) count from the next term. Each term shows
  exams in blocks by when they are given. Enter AP, IB or
  A-level scores to add the credit from GT's official tables.
- **Current standing.** Classification, GPA, credits earned, upper-division hours and hours in residence,
  all editable.
- **Auto-place.** One click places every fixed required course in the earliest semester where its
  prerequisites are met and it is offered.
- **Autosave**, multiple plans, export and import, print, light and dark themes.

## Install

1. Download `GT-Degree-Planner-Setup-<version>.exe` from the [latest release](https://github.com/Izuck/georgia-tech-degree-planner/releases/latest).
2. Run it. It installs for your Windows account only, needs no administrator rights, and adds Start menu
   and desktop shortcuts. Uninstall it from Windows Settings > Apps like any other program.
3. The installer is not code-signed, so Windows SmartScreen may show "Windows protected your PC". Choose
   **More info**, then **Run anyway**.

Requirements: Windows 10 or 11 (64-bit). The app uses Microsoft Edge WebView2, which Windows 11 and up-to-date
Windows 10 already include; the installer adds it if it is missing.

Plans are saved automatically to `Documents\GT Degree Planner\plans.json`, with one backup per day in the
`backups` folder next to it. Use **More > Export plan** to share a plan with someone else.

## Privacy

Everything runs on your computer. The planner makes no network requests, has no accounts and collects
nothing. Your plans stay in your Documents folder.

## How accurate is it?

- **Requirements** were transcribed from the Georgia Tech catalog (2026–2027 edition). Each degree and
  minor lists its catalog sources and footnotes in the app. Transcription can contain mistakes, and some
  requirements are approximated where the catalog gives no course list (for example "lab science").
- **Prerequisites and offering history** come from public registration schedules, Fall 2023 through
  Spring 2027, by way of the [gt-scheduler](https://github.com/gt-scheduler) crawler data. Past offerings
  do not guarantee future ones, and the data does not record when a prerequisite may be taken
  concurrently, so same-semester prerequisites appear as warnings.

Found a mistake in a degree or minor? Each one is a single JSON file in `data/degrees` or `data/minors`.
Fixes by pull request are welcome; `tools/SCHEMA.md` describes the format and
`node tools/validate.mjs <file>` checks it.

## Build from source

The app is a [Tauri](https://tauri.app) (Rust) desktop shell around an HTML, CSS and JavaScript interface
with no dependencies. You need Node.js 22 or newer and a Rust toolchain.

```
npm install              # the Tauri command-line tool
npm run build:data       # rebuild data/degrees.js and data/minors.js after editing the JSON files
npm run build            # build the app into app/
npm run build:installer  # build the setup wizard into installer/
```

`node tools/build-courses.mjs` refreshes the course catalog (prerequisites and offering history) from
registration data when new terms are published. The **Release** workflow in the Actions tab builds the
installer on GitHub and attaches it to a draft release.

| Path | What it is |
| --- | --- |
| `index.html`, `app.js`, `app.css` | The planner interface |
| `audit.js` | DegreeWorks audit reader (PDF or pasted text) |
| `desktop-tauri.js`, `src-tauri/` | Desktop shell: window, saving, export (Rust) |
| `data/degrees/`, `data/minors/` | One JSON file per major and minor |
| `data/courses.js` | Course catalog: prerequisites, corequisites, offering history |
| `assets/` | App icon |
| `tools/` | Data builders, validator and build scripts |

## Licence

Code is released under the MIT licence (see `LICENSE`). Degree and course information is derived from
public Georgia Tech sources. "Georgia Tech", "GT" and related names are trademarks of the Georgia
Institute of Technology and are used here only to describe what the planner is for.

---

Keywords: Georgia Tech degree planner, GT course planner, gatech schedule planner, four-year plan,
semester planner, prerequisite checker, DegreeWorks, CS threads, ECE threads, minors, course offerings.
