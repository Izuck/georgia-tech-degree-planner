# Exam credit data format

Research files live in `data/exams/` and are bundled into the app. All course IDs are `SUBJ NNNN`
exactly as in `data/course_index.txt`.

## Advanced standing exams (`data/exams/advanced-standing-*.json`)

Georgia Tech department exams that give credit for a course ("advanced standing", "credit by
examination", "proficiency", "exemption" or "placement" exams).

```json
{
  "department": "School of Computer Science",
  "sources": ["https://..."],
  "notes": ["One short line per rule that applies to every exam in this file."],
  "exams": [
    {
      "course": "CS 1301",
      "credit": ["CS 1301"],
      "hours": 3,
      "terms": ["Fall", "Spring"],
      "window": "first-week",
      "windowText": "Week 1 of classes",
      "sameTerm": true,
      "postsAs": "Credit by exam (no grade, no GPA effect)",
      "eligibility": ["Not if already enrolled in or passed CS 1301"],
      "format": "Online, 2 hours, proctored",
      "fee": "None",
      "register": "https://...",
      "lastVerified": "2026-11",
      "sources": ["https://..."],
      "notes": ["Short line"],
      "confidence": "confirmed"
    }
  ]
}
```

Field rules:

- `window`: when in the term the exam is given. One of
  `"before-term"` (before classes start, e.g. orientation or the week before),
  `"first-week"` (first week or drop/add, early enough to change registration),
  `"early"` (weeks 2-4), `"mid"` (around mid-term), `"late"` (end of term or finals week),
  `"on-demand"` (scheduled with the department any time), `"unknown"`.
- `sameTerm`: true only if a source says (or the dates make clear) that a passed exam can be used
  to register for the follow-on course in that same term. false if results come too late. null if unknown.
- `terms`: which terms the exam is offered; `[]` if unknown.
- `credit`: the course(s) credited when passed (usually the same as `course`).
- `maxPerTerm`: optional; the most exams of this department a student may take in one term.
- `exam`: optional exam name when one course has more than one exam (e.g. a bridge exam).
- `confidence`: `"confirmed"` (stated on an official page), `"likely"` (official page is vague or
  old), `"unverified"` (only unofficial sources such as Reddit, student blogs, old pages).
- Text fields are short: one line each. No citations inside text; put URLs in `sources`.
- Never guess. Unknown is `null`, `"unknown"` or `[]`.

## AP, IB and other external credit (`data/exams/external-credit.json`)

```json
{
  "sources": ["https://..."],
  "catalogYear": "2026-2027",
  "notes": ["Short line"],
  "ap":     [ { "exam": "Calculus BC", "minScore": 4, "credit": ["MATH 1551", "MATH 1552"], "hours": 6, "note": "" } ],
  "ib":     [ { "exam": "Mathematics: Analysis and Approaches HL", "minScore": 6, "credit": ["..."], "hours": 4, "note": "" } ],
  "alevel": [ ... ],
  "clep":   [ ... ]
}
```

One row per exam and score band. If a higher score gives more credit, add a second row with the
higher `minScore`. Generic credit (e.g. "HTS 1XXX", "SS 1XXX") is written exactly as Georgia Tech
lists it.
