# Degree data format

One JSON file per degree in `data/degrees/<id>.json`. Validate with:

    node tools/validate.mjs data/degrees/<id>.json

Course IDs are always `SUBJ NNNN` with one space, exactly as in `data/course_index.txt`
(e.g. `CS 1332`, `CHEM 1211K`, `MATH 1554`). `data/course_index.txt` is a greppable list of every
course GT has scheduled in the last 11 terms: `ID | credits | title | F/S/U offering counts | coreqs | flags`.

## Top level

```json
{
  "id": "aerospace-engineering",
  "name": "Aerospace Engineering",
  "degree": "B.S. in Aerospace Engineering",
  "college": "College of Engineering",
  "catalogYear": "2026-2027",
  "totalCredits": 132,
  "sources": ["https://catalog.gatech.edu/programs/aerospace-engineering-bs/"],
  "notes": ["Degree-wide rules worth showing the student: minimum grades, GPA rules, pass/fail limits..."],
  "groups": [ ...requirement groups every student in the degree must complete... ],
  "concentrations": null,
  "courseInfo": { ... }
}
```

## Requirement groups

```json
{ "id": "math", "name": "Mathematics", "notes": "optional text", "items": [ ...items... ] }
```

Use the catalog's own section names where sensible (Wellness, Core IMPACTS areas such as
"Communicating in Writing", "Mathematics", "Technology, Mathematics & Sciences", "Social Sciences",
"Arts, Humanities & Ethics", "Citizenship", then "Major Requirements", "Major Electives",
"Free Electives" and so on). Group ids must be unique within the file.

### Item types

1. A specific required course:
   ```json
   { "type": "course", "course": "MATH 1551", "minGrade": "C", "note": "optional" }
   ```
2. Choose N options from a list. An option is a course ID, or an array of course IDs that must be
   taken together (a sequence/bundle):
   ```json
   { "type": "choose", "label": "Intro computing", "count": 1, "options": ["CS 1301", "CS 1371"] }
   { "type": "choose", "label": "Lab science sequence", "count": 1,
     "options": [["PHYS 2211", "PHYS 2212"], ["CHEM 1211K", "CHEM 1212K"]] }
   ```
3. N credit hours from a list and/or a described pool:
   ```json
   { "type": "credits", "label": "AE Options electives", "credits": 9,
     "options": ["AE 4040", "AE 4071"],
     "pool": { "subjects": ["AE"], "minLevel": 3000, "maxLevel": 4999 },
     "description": "Any 3000/4000-level AE course not otherwise required" }
   ```
   - `options`: explicit course IDs (list ALL of them when the catalog gives a finite list).
   - `pool` (optional, combined with options by OR). Keys, all optional:
     `subjects` (array of subject codes), `minLevel`, `maxLevel` (course number bounds),
     `flag`: `"humanities"`, `"social-science"` or `"ethics"` (matches GT's official course attribute),
     `any`: true (any course at all - use for free electives),
     `exclude`: array of course IDs that do not count.
   - `description`: optional. Only when the label and course list leave the rule unclear; a few words, e.g. "Any 3000+ AE course".
4. Free electives whose hour count depends on the concentration/thread combination:
   ```json
   { "type": "fill", "label": "Free Electives", "description": "Enough hours to reach 126 total" }
   ```
   Use `credits` with `pool: {"any": true}` when the catalog gives a fixed number of free elective hours.

Any item may add `"shared": true` if a course used for another requirement may also satisfy this one
(e.g. an ethics overlay requirement), and `"note": "..."` for footnotes.

## Concentrations / threads / tracks / options

`null` if the degree has none. Otherwise:

```json
"concentrations": {
  "label": "Thread",          // the word GT uses: Thread, Concentration, Track, Option...
  "pick": 2,                  // how many the student selects (1 for most degrees, 2 for CS/ECE threads)
  "required": true,           // false if a concentration is optional (then "groups" above must be complete without one)
  "options": [
    { "id": "intelligence", "name": "Intelligence", "notes": ["..."],
      "sources": ["https://..."],
      "groups": [ ...requirement groups added when this option is selected... ] }
  ]
}
```

If a "General"/"Standard" option exists alongside concentrations, include it as an option too.
If selecting a concentration REPLACES some general requirement (rather than adding to it), put that
requirement inside every option instead of in the top-level `groups`.
For thread-pair degrees (CS, EE, CmpE), where the catalog publishes one page per pair, derive the
requirements each thread contributes on its own and use a `fill` item for free electives.

## courseInfo

Per-course facts gathered from the catalog or department pages. Only add an entry when you have
something to say - do NOT copy prerequisites (those come from registration data).

```json
"courseInfo": {
  "AE 4342": {
    "title": "Space System Design Project",   // REQUIRED (with credits) only when the course is missing from data/course_index.txt
    "credits": 3,
    "offered": ["Spring"],                    // subset of Fall/Spring/Summer - ONLY when a source explicitly says so
    "offeredNote": "Catalog: 'offered spring semester only'",
    "offeredSource": "https://...",
    "coreqs": ["AE 4341"],                    // corequisites a source states that are not already in course_index.txt
    "concurrentOk": ["MATH 1552"],            // prerequisites a source says may be taken concurrently
    "note": "Anything else a planner should warn about (e.g. 'must be taken in final year', 'two-semester sequence starting in fall only')"
  }
}
```

## Minors

Minors use the same format, one file per minor in `data/minors/<id>.json`, with two extra top-level fields:
`"kind": "minor"` and an optional `"school"`. `totalCredits` is the minor's hours. Prerequisites that do not count
toward those hours go in a group with id `prerequisites` whose items are all `"shared": true`. A minor whose
requirements all sit in its tracks may have `"groups": []`. Files starting with `_` are not minors;
`_general-rules.json` holds the institute-wide rules shown under the minor picker.

## Writing style

Keep all text short. Notes are one line each and keep only real rules (grades, caps, exclusions, sequencing,
restrictions). For anything longer, write a short line and end it with the official URL from the file's
`sources`; the app shows URLs as short links. No citations, process notes or advisor boilerplate.
