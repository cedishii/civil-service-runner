# UI and UX

**Status:** Proposed (2026-11-29). No screens exist yet. The visual identity is a proposal that **needs the owner's approval**.

## 1. Design principles

1. **A game first, a tool second, both done well.** Menus feel like a polished mobile game (bold shapes, motion, rewards). Reviewer management feels calm and precise, never like an admin dashboard.
2. **Readable before pretty.** Question text is large, high-contrast and never animated while it is being read.
3. **One primary action per screen** ("Play", "Review 12 due", "Approve 30 validated").
4. **Show the source.** Any question can open its source page in one tap.
5. **Honest status.** Processing, validation and mastery always show what is known and what is not ("Not enough data", "Pages 14–15 unreadable").
6. **Thumb-friendly.** Primary actions in the bottom half; touch targets ≥ 44 px.

## 2. Visual identity (proposal)

Fits the proposed "Endless Archive" world (GAME_DESIGN §4): ink, paper, brass, light.

| Token | Value | Use |
|---|---|---|
| `ink-900` | #14182B | dark backgrounds, game menus |
| `ink-700` | #252B48 | cards on dark |
| `paper-50` | #FBF7EF | light backgrounds, question cards |
| `paper-200` | #EFE6D2 | borders, dividers |
| `brass-500` | #E0A93B | primary actions, quills, rewards |
| `teal-500` | #2BB3A3 | correct, progress, mastery |
| `coral-500` | #E5675A | wrong answer, errors (always with an icon/label) |
| `violet-500` | #7C6CF2 | XP, levels, special encounters |

- Light and dark themes; game screens default to dark, study screens follow the system setting.
- Contrast: all text pairs meet WCAG AA (to be checked with a contrast tool when the tokens are implemented).
- **Typography** (open licences): *Fredoka* (OFL) for game headings and numbers; *Inter* (OFL) for UI and question text; *JetBrains Mono* (OFL) for code. KaTeX fonts for math.
- **Shapes:** rounded corners 16 px on cards, 999 px on pills; soft shadows; a subtle paper-grain texture only on large surfaces.
- **Motion:** 150–250 ms ease-out for UI; celebratory animations only on results and rewards; everything respects reduced motion.

## 3. Navigation

Bottom tab bar with 5 tabs: **Home · Play · My Reviewers · Progress · Profile.** Play is the centre tab and is visually raised.

## 4. Screens

| Screen | Contents | MVP |
|---|---|---|
| Home | continue studying, daily goal ring, streak, reviews due, recent performance, suggested session | ✔ |
| Play | reviewer picker (or "Mixed"), mode picker (Runner / Practice / Error notebook), character preview, Start | ✔ |
| Run HUD | distance, quills, shield, pause; question banner/gates; checkpoint card overlay | ✔ |
| Results | knowledge report first (accuracy, per-topic, new mistakes, next reviews), then run score, quills, personal best | ✔ |
| My Reviewers | cards per reviewer: documents, processing status, question counts by status, mastery | ✔ |
| Reviewer detail | tabs: Outline · Questions · Documents · Settings (Assistant post-MVP) | ✔ |
| Import flow | pick file → checks → estimate → start → per-chapter progress → report | ✔ |
| Question list | filters (status, type, chapter, difficulty), bulk select, approve; each row shows a status chip | ✔ |
| Question editor | prompt, choices, answer, explanation, difficulty, type; live preview; "View source" side sheet with the page image and highlighted span | ✔ |
| Practice card | question, input for the type, submit, feedback + explanation + source link, "Report" | ✔ |
| Progress | overall mastery, subject → chapter → topic drill-down with coverage, weak topics, study vs game time, upcoming reviews | ✔ |
| Error notebook | list by topic, retry one or all | ✔ |
| Profile | level, cosmetics, achievements, stats, settings (accessibility, retention target, data & privacy, delete account) | ✔ (basic) |

## 5. Key flows

```mermaid
flowchart LR
  A[Create reviewer] --> B[Import PDF/DOCX]
  B --> C{Estimate OK?}
  C -- yes --> D[Processing per chapter]
  D --> E[Report + review questions]
  E --> F[Bulk approve validated]
  F --> G[Play runner]
  G --> H[Results: knowledge + score]
  H --> I[Error notebook / Progress]
```

## 6. Question card rules

- The prompt is 18–20 px base and scales with the user's text size; up to 3 lines on a gate banner, otherwise the question becomes a checkpoint.
- Choices are labelled A/B/C/D, with colour plus letter; a correct/wrong state always has an icon and text.
- Math: KaTeX inline; long display equations scroll horizontally inside the card instead of shrinking.
- After answering: result line, explanation, a "Source: Ch 3.2 · p. 47" link, and a "Report" button.

## 7. Accessibility

Text size up to 200%, reduced motion, calm mode, colour-blind-safe palette with redundant labels, screen-reader labels on all non-game screens, haptics toggle, left-handed layout. The 3D run is not screen-reader accessible, so practice mode offers every question with no running.
