# GT Degree Planner — Georgia Tech degree and course planner

An unofficial, free degree planner for Georgia Tech (GT / gatech) students. Pick your major, threads or
concentration, and any minors; drag courses into semesters; and the planner checks prerequisites,
corequisites and **when each course is actually offered**.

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
  summers it ran. Putting a spring-only course in a fall semester raises a warning. Department schedules
  (ECE, Math, Biology, Psychology, ChBE, Chemistry, EAS) are included where they are published.
- **Hover a course** to highlight its prerequisites and draw a thread to each one.
- **Drag and drop** between semesters, add summer terms, add years, and right-click a course to move,
  mark or remove it.
- **Import your DegreeWorks audit.** Save your audit as a PDF, drop it in, and your AP, transfer,
  completed and registered courses are filled in. The file is read on your computer and your name and
  student ID are not stored.
- **Current standing.** Classification, GPA, credits earned, upper-division hours and hours in residence,
  all editable.
- **Auto-place.** One click places every fixed required course in the earliest semester where its
  prerequisites are met and it is offered.
- **Autosave**, multiple plans, export and import, print, light and dark themes.

## Use it

**In a browser, nothing to install.** Download this repository and open `index.html`. Plans are saved in
that browser. If this repository has GitHub Pages turned on, the same page is served from its Pages
address.

**As a Windows app.** Download the installer from the Releases page and run it. It installs for your user
account only (no administrator rights) and saves plans to `Documents\GT Degree Planner`, with one backup
per day. The installer is not code-signed, so Windows SmartScreen may ask you to confirm.

## Privacy

Everything runs on your computer. The planner makes no network requests, has no accounts and collects
nothing. Plans live in your browser's storage or in your Documents folder.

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

## Run or build from source

The interface is plain HTML, CSS and JavaScript with no dependencies. The desktop app wraps it with
[Tauri](https://tauri.app) (Rust).

```
npm run serve            # serve the planner locally in a browser window
npm run build:data       # rebuild data/degrees.js and data/minors.js after editing the JSON files
npm run build            # build the desktop app into app/
npm run build:installer  # build the Windows setup wizard into installer/
```

Building the desktop app needs Node.js 22 or newer and a Rust toolchain. `node tools/build-courses.mjs`
refreshes the course catalog (prerequisites and offering history) from registration data when new terms
are published.

| Path | What it is |
| --- | --- |
| `index.html`, `app.js`, `app.css` | The planner |
| `audit.js` | DegreeWorks audit reader (PDF or pasted text) |
| `data/degrees/`, `data/minors/` | One JSON file per major and minor |
| `data/courses.js` | Course catalog: prerequisites, corequisites, offering history |
| `src-tauri/` | Desktop app shell (Rust) |
| `tools/` | Data builders, validator and build scripts |

## Licence

Code is released under the MIT licence (see `LICENSE`). Degree and course information is derived from
public Georgia Tech sources. "Georgia Tech", "GT" and related names are trademarks of the Georgia
Institute of Technology and are used here only to describe what the planner is for.

---

Keywords: Georgia Tech degree planner, GT course planner, gatech schedule planner, four-year plan,
semester planner, prerequisite checker, DegreeWorks, CS threads, ECE threads, minors, course offerings.
