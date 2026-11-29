# Research

Phase 0 research for the study game. Research date: **2026-11-29** unless another date is given.

How to read this file:

- **Confirmed** means an official page or a primary paper said it.
- **Reported** means a third-party source said it and we could not check the official page. Prices change often; re-check before any purchase.
- Every section ends with **Design implications**: what we do because of it.

---

## 1. Competitors and adjacent products

### 1.1 Summary table

| Product | What it is | Import | AI questions | Game layer | Spaced repetition | Math | Price (reported) |
|---|---|---|---|---|---|---|---|
| Google NotebookLM | Source-grounded AI notebook | PDFs, docs, URLs, video | Quizzes and flashcards from chosen sources; pick topic, difficulty, count | None | No | Basic | Free tier ~10 quizzes + 10 flashcard sets/day; higher tiers through Google AI plans only |
| StudyFetch | AI study suite + tutor (Spark.E) | PDF, PPT, lecture audio, YouTube, photos | MCQ, T/F, fill-in; quiz capped at 20, no difficulty control | Light | Unclear | Limited | Conflicting: ~$8–20/mo |
| Quizlet | Flashcards + Learn mode | Notes/docs to Study Guides (formerly Magic Notes) | Yes | Small match games | Learn mode (not FSRS) | Weak | Plus ~$7.99/mo or $35.99/yr; Plus Unlimited ~$9.99/mo |
| Anki | Open-source SRS | Manual / add-ons; no native PDF parsing | No (add-ons) | None | **FSRS** built in (FSRS-5/6) | LaTeX/MathJax | Free (iOS paid) |
| Knowt | Quizlet alternative | PDF, video, slides (AI parts on Ultra) | Yes (Ultra) | Light | Yes | Weak | Free core; Ultra ~$24.99/mo or $95.99/yr |
| RemNote | Notes + SRS | PDF annotation (3 PDFs free) | Pro with AI | None | **FSRS** and SM-2 | LaTeX | Pro $8/mo yearly; Pro+AI ~$18/mo |
| Duolingo | Gamified language learning | None | Fixed curriculum | Streaks, leagues, XP | Internal model | n/a | Freemium |
| Kahoot! | Live classroom quiz game | PDF-to-kahoot (paid tiers) | Yes | Live competition | No | Weak | ~$25/mo schools (reported) |
| Wayground (formerly Quizizz) | Classroom quizzes | PDF/text to questions | Yes (plan-dependent) | Power-ups, memes | No | Some | Free Starter; paid school plans |
| Brilliant | Interactive STEM lessons | None (fixed content) | Curated | Interactive puzzles | Practice | **Strong** | ~$25–28/mo or ~$150/yr |
| Mathpix | Math OCR (tool, not competitor) | PDF, images, handwriting | n/a | n/a | n/a | Best-in-class OCR | API $0.005/page (first 1M) |
| Gimkit / Blooket | Classroom game modes | Manual sets | Some | Many game modes | No | Weak | Freemium |
| **Study Surfers** (iOS) | **Endless runner from pasted notes** | Paste text/topic | AI makes **true/false** tracks; terms/definitions mode added | Runner, obstacles, high scores | No | No | Free + in-app purchases |
| Quiz runners (itch.io, App Store) | Runner² , Quick Thinking, Trivia Runner, Run Math Runner, Quiz Runner 3D | None / fixed | No | Lane = answer, 2-answer forks | No | Simple arithmetic | Free / prototypes |

### 1.2 Notes per product

- **NotebookLM.** The best example of *source grounding*: users choose which sources a quiz uses. Weaknesses for us: no long-term retention model, no game, daily caps on the free tier. Google sells it only inside Google AI plans. One July 2026 guide says it was renamed "Gemini Notebook"; Google's support pages still say NotebookLM (unconfirmed).
- **StudyFetch.** Very broad import (audio, YouTube, photos). Reviewers complain about saving bugs, chat history wiping, the 20-question cap and no difficulty control. Pricing is unclear and inconsistent.
- **Quizlet.** Big library, polished. AI features keep moving behind tiers; Learn-mode round limits on Plus are disputed between sources. One source says Q-Chat was discontinued in June 2025, others still list it.
- **Anki.** Gold standard for scheduling. FSRS is built in, and the FSRS benchmark shows it beats SM-2 on log-loss in ~97–99% of collections (see section 2.3). Weaknesses: steep learning curve, no import intelligence, no motivation layer.
- **Knowt.** Free flashcards, but AI PDF features moved behind Ultra; users complained on Trustpilot.
- **RemNote.** Notes + FSRS + PDF annotation. Shows FSRS is becoming the standard outside Anki too.
- **Duolingo.** Streaks and leagues measurably raise retention (company-reported: +1.7% 7-day retention from a streak animation change; allowing "streak slack" raised daily actives). Academic work also documents harm: pressure, gaming the system, and choosing easy lessons to protect a streak.
- **Kahoot! / Wayground / Gimkit / Blooket.** Engagement through competition and power-ups. Criticism: luck and speed can outweigh knowledge.
- **Brilliant.** Proof that well-designed interactive STEM content is something people pay for. Fixed content only.
- **Study Surfers.** The **closest direct competitor**: notes go in, AI makes a runner track out. It is limited to true/false and terms/definitions. It has no source references, no validation, no spaced repetition, no math, no import of files and no analytics.

### 1.3 What we adopt, improve, avoid

| Adopt | Improve | Avoid |
|---|---|---|
| Choosing which sources a quiz uses (NotebookLM) | Source grounding with page/section references on **every** question | Hard daily caps that block studying |
| FSRS scheduling (Anki, RemNote) | Validation before questions go live (no one does this visibly) | Hiding core learning features behind the top tier |
| Streaks with slack, gentle leagues (Duolingo) | Real game, not true/false only (Study Surfers) | Speed/luck beating knowledge (Gimkit/Blooket critique) |
| Broad import (StudyFetch) | Math as a first-class citizen (Brilliant level, for imported content) | Streak pressure that pushes "easy only" studying |
| Lane = answer mechanic (runner prototypes) | Separate game skill from academic mastery | Fixed 20-question caps, no difficulty control |

**Design implications**

- Our gap is the *combination*: real game + any import + grounded, validated questions + FSRS + math. No product found has more than two of these.
- Study Surfers proves the concept is wanted. Our MVP must beat it on question quality and learning, not just on graphics.
- Every question shows its source. That is the trust feature competitors lack.

---

## 2. Learning science

### 2.1 Retrieval practice and spacing (strongest evidence)

- **Dunlosky et al. (2013)**, *Psychological Science in the Public Interest*, rated 10 study techniques. Only two got "high utility": **practice testing** and **distributed practice**. Rereading, highlighting and summarizing got "low". A 2021 meta-analysis of 242 studies (Donoghue & Hattie, *Frontiers in Education*) found the same two leaders. doi:10.1177/1529100612453266, doi:10.3389/feduc.2021.581216
- **Adesope, Trevisan & Sundararajan (2017)**, *Review of Educational Research* 87(3): a practice-testing meta-analysis. Reported g ≈ 0.70 (via Pan et al. 2021, unverified against the paper). Multiple-choice practice is **at least as effective** as free or cued recall for producing the testing effect.
- **Rowland (2014)**: g ≈ 0.50. The testing advantage is larger after delays of more than a day (g ≈ 0.69), the *test-delay interaction*.
- **Roediger & Karpicke (2006)**, *Psychological Science*: foundational retrieval-practice experiments.
- **Cepeda et al. (2006)**, *Psychological Bulletin* 132(3): spacing meta-analysis (839 assessments, 317 experiments). Cepeda et al. (2008) found the best gap grows with the retention interval, roughly 10–20% of it, and an optimal gap improved recall by up to 150%.

### 2.2 Interleaving, feedback, cognitive load, time pressure

- **Interleaving** (Rohrer & Taylor 2007; Rohrer et al. 2014; a 2020 RCT that meets IES WWC standards): for math, mixing problem types beat blocking (72% vs 38%, d = 1.05 in one study). Caveat: an NBER working paper (w31853) found short-term gains (+0.28 SD) but no effect on cumulative end-of-year tests.
- **Feedback** (Wisniewski, Zierer & Hattie 2020, *Frontiers in Psychology*, 435 studies): overall effect ≈ 0.53; the impact depends on how much information the feedback carries. Swart et al. (2019) and Van der Kleij et al. (2015): **elaborated feedback** (an explanation) beats plain right/wrong.
- **Seductive details** (Rey 2012; 2024 and 2026 meta-analyses): interesting but irrelevant material reduces learning, and the effect is stronger under **time limits**. The proposed mechanism is extra cognitive load.
- **Time pressure and math anxiety** (Beilock; Ashcraft; Caviola et al. 2017 review): time pressure hurts most on multi-step problems and for people relying on working memory.

### 2.3 Spaced repetition algorithms

- **SM-2** (1987): fixed-interval rules; it does not predict recall probability.
- **FSRS** (Free Spaced Repetition Scheduler): models difficulty, stability and retrievability per card, and is trained on Anki review data. In the open srs-benchmark, FSRS-6 has lower log-loss than alternatives in ~99.6% of collections (reported), and FSRS-5 beats an "SM-2 trainable" baseline in ~97.4%. SuperMemo disputes log-loss as the metric. Anki and RemNote ship FSRS.
- **Libraries:** `ts-fsrs` (TypeScript, FSRS-6, MIT; open-spaced-repetition org, v5.4.x), `py-fsrs` (Python reference implementation). Adoption of ts-fsrs is modest but it is the official org's package.

### 2.4 Knowledge tracing

- **Bayesian Knowledge Tracing (BKT)**: a hidden Markov model with binary learned/unlearned state per skill.
- **Elo-based models** (Pelánek 2016, *Computers & Education*): cheap, online, and estimate *both* learner skill and item difficulty. Elo item-difficulty estimates correlate highly with joint maximum-likelihood estimates. Known weakness: standard Elo assumes no learning, so it needs variants for long-term use.

### 2.5 Gamification and educational games

- **Sailer & Homner (2020)**, *Educational Psychology Review* 32: gamification has small positive effects on cognitive (g = 0.49), motivational (g = 0.36) and behavioural outcomes. The cognitive effect stays stable in high-rigour studies. Game fiction and social interaction moderate the behavioural effect.
- **Wouters et al. (2013)**, *Journal of Educational Psychology* 105(2), 77 studies: serious games beat conventional instruction for learning (d = 0.29) and retention (d = 0.36). They were **not** more motivating (d = 0.26, n.s.). Games work better **with multiple sessions** and **combined with other instruction**.
- **Duolingo gamification misuse** (arXiv 2203.16175; Utrecht thesis, 23k Reddit comments): streak and league pressure causes gaming of the system and stress.

### 2.6 LLM-generated questions

- Recent studies (arXiv 2505.02850, 2601.14280, 2404.02124, D-GEN 2504.13439) report LLMs produce "seemingly accurate, yet factually inaccurate" keys and distractors. Four hallucination types: reasoning inconsistency, insolvability, factual errors, mathematical errors. Multi-agent verification reportedly cut hallucinations by >90% on STEM questions. Authors recommend expert or human review before real test use.

**Design implications (learning science)**

1. **Retrieval first.** Every game mode is a retrieval-practice vehicle; no "read the summary" mode is part of the core loop.
2. **Spacing is built into the selector**, not optional: FSRS per question.
3. **Multiple choice is fine for learning** (Adesope 2017), so runner gates with 2–3 choices are justified. Recall-type items (identification, numeric) still go to calmer interactions.
4. **Explain after every answer** (elaborated feedback). The explanation screen is never skipped on a wrong answer.
5. **No seductive details during questions.** When a question is on screen the world calms down: slow-motion, dimmed background, no flashy effects on the question card.
6. **No tight timers for complex or math questions.** Timers scale with an estimated complexity; math and multi-step items pause the run.
7. **Interleave topics within a run**, but the end-of-run report groups results by topic.
8. **Streaks with slack** (freeze days); leagues optional and off by default.
9. **Games plus other instruction:** review/flashcard/explanation modes sit next to the runner, and the runner is not the only path.
10. **Never trust generated items automatically:** validation pipeline plus user approval (see AI_SYSTEM.md).

---

## 3. Philippine Civil Service Examination (demo subject)

- **Pass rate:** August 2026 CSE-PPT: 34,719 of 240,934 examinees passed (14.41%); Professional 14.46%, Subprofessional 13.90% (CSC, released 2026-10-06, via news). Passing general rating: **80.00%**.
- **Coverage (reported by third-party review sites; must be confirmed against the CSC's official exam announcement):**
  - Both levels: Verbal Ability, Numerical Ability, General Information (incl. the Philippine Constitution, RA 6713 Code of Conduct, peace and human rights, environment). RA 6713 is commonly listed by reviewers but was **not** confirmed in our search.
  - Professional adds Analytical Ability (word association, analogies, logic, data interpretation).
  - Subprofessional adds Clerical Operations.
- **Next sitting:** March 2027 reported, filing from 2026-11-02 (third-party, unconfirmed).
- **Rule for us:** all Civil Service content is labelled **original practice questions**. We never present questions as official CSC items, and we never scrape or redistribute leaked exam material.

---

## 4. Technology research

### 4.1 Game engine options

| Option | Facts found | For us |
|---|---|---|
| **Unity 6** | Runtime Fee cancelled (Sept 2024). Personal is free up to **$200k** revenue/funding, splash screen optional. Pro/Enterprise +5% from 2026-01-12. Mature mobile 3D, huge runner asset ecosystem. | Best raw mobile 3D maturity. Weak for our heavy app UI (forms, math rendering, editing). Editor-centric workflow. Embedding in Flutter relies on aging community plugins (`flutter_unity_widget`; forks for Unity 6). |
| **Godot 4.5/4.6** | MIT licence, no fees. April 2026 mobile update: ~49% of Godot devs target mobile; Android debug symbols; iOS Metal defaults to A12+. Vulkan mobile renderer historically lagged the OpenGL backend; Arm/W4 optimisations (2025). | Free and code-friendly, but mobile 3D still maturing, and app UI/math are as weak as Unity's. |
| **Unreal Engine 5** | Mobile possible but heavy; Epic's own docs push binary-size reduction, LDR tier for low end, draw-call limits. | Overkill for a stylized runner. Large binaries. Rejected. |
| **Three.js / React Three Fiber** (web) | WebGL in browser; R3F within ~1 fps of vanilla Three.js. Production Three.js runners exist (e.g. "Tiki Dash" PWA). **Risk:** Android WebView WebGL performance varies by device; reports of lower FPS in WebView than in Chrome, and texture failures in Capacitor builds. | Same language and UI stack as the reviewer app; KaTeX/MathLive native; headless testable; instant web demo. Needs a **real-device performance gate**. |
| **Babylon.js** | Full web 3D engine; same WebView caveats. | Viable alternative to Three.js; heavier API surface. |

### 4.2 App shell and mobile packaging

- **Capacitor** wraps the web app in the system WebView with native plugins. Performance depends on the device WebView (Chromium, auto-updated via Play). Minimum supported Chrome on Android per Capacitor team: 60+.
- **React Native / Expo** renders native UI, but its 3D path (expo-gl, or Phaser/Three in a WebView) has the same or worse 3D limits; one author estimates WebView Phaser at 5–10× slower than desktop (anecdotal).
- **Flutter** has excellent UI, but 3D means embedding Unity; maths rendering needs plugins.

### 4.3 Backend

- **Supabase:** Postgres + Auth + Storage + Row Level Security + pgvector + Queues (pgmq) + Edge Functions. Free: 2 projects, 500 MB DB, 1 GB storage, pauses after 1 week idle. **Pro $25/mo**: 8 GB disk, 250 GB egress, 100k MAU, daily backups, spend cap on by default. Extra projects $10/mo. (Queues/pgvector pricing not separately verified; both run inside the Postgres database.)

### 4.4 Document parsing and OCR

| Tool | Facts found | Use |
|---|---|---|
| PyMuPDF | Fast native-text extraction, page images | First pass for born-digital PDFs |
| **Docling** (IBM, open source) | Good on clean tables and general layout; no native cross-page table merge | Default self-hosted layout parser |
| **MinerU** (open source) | Usual pick for **formula-heavy** documents (DocLayout-YOLO + UniMERNet + PaddleOCR, 109 languages); fails on some merged-cell tables | Formula-heavy fallback |
| Marker | Self-reports 76% on olmOCR-bench; mixed independent results | Optional |
| **Mistral OCR** | **$4 / 1,000 pages** (official pricing page); batch reported $2; Markdown output | Hosted OCR for scans |
| **Mathpix Convert API** | **$0.005/page** first 1M, $0.0035 after (official billing docs); Files API bulk $0.0015/page | Best math OCR; for math-heavy or handwritten pages |
| LlamaParse | Credits: $1.25–1.50 per 1,000 credits; 1–25 credits/page by mode; 10k free credits/mo | Alternative hosted parser |
| python-docx, python-pptx | Direct DOCX/PPTX text, tables, images | DOCX/PPTX import |

### 4.5 LLMs and embeddings (prices per 1M tokens, input / output)

- **Anthropic Claude** (pricing as of 2026-11-03): Opus 5.5 **$4 / $20**; Sonnet 5.5 **$2 / $10**; Haiku 5.5 **$0.10 / $0.50** (prompts ≤100k). Batch API **50% off**. Prompt caching (cache reads ~$0.20 for Opus 5.5). 1M context, PDF input with **citations** (page locations), structured outputs, and tool use with `strict` schemas.
- **Google Gemini:** a Flash-class model on Vertex reported at $1.35 / $6.75 (promo through 2026-12-31); Gemini API prices change 2026-12-01 and 2027-01-01 (unverified). Strong native PDF/vision.
- **OpenAI:** text-embedding-3-small **$0.02/1M** (batch $0.01); text-embedding-3-large $0.13. Mini chat model prices conflict between sources.
- Claude has no embeddings endpoint, so embeddings come from another provider (OpenAI, Voyage, or a local open model).

### 4.6 Math rendering and input

- **KaTeX:** fast, ~100 KB gz (reported), **server-side rendering** via `renderToString`; covers less LaTeX than MathJax.
- **MathJax:** fuller LaTeX coverage; better for arbitrary input; heavier.
- **MathLive** (MIT): math input web component with mobile virtual keyboards; outputs LaTeX, MathML, ASCIIMath, MathJSON; its Compute Engine evaluates MathJSON.
- **SymPy** (Python): deterministic symbolic and numeric checking for validation.

### 4.7 AI asset generation

| Tool | Facts found | Verdict |
|---|---|---|
| **Higgsfield** | AI **video and image** platform (Soul ID character consistency). **No 3D export found.** Paid plans include commercial use; free plan does not. ~$15–19 Starter. | Concept art, trailers, store screenshots only. **Not** a game-asset source. |
| **Meshy** | Credit API; text/image-to-3D, texturing, rigging, animation; GLB. Free outputs are **CC BY 4.0** (attribution); paid plans give ownership. | Props and environment pieces; characters need cleanup |
| **Tripo** | Credit API (~$0.01/credit reported); auto-rig ~25 credits, retarget ~10/animation; strongest auto-rigging (reported). | Best candidate for generated characters |
| **Rodin (Hyper3D)** | High-quality quad geometry; API on Business route; rigging left to you. | Hero props if needed |
| **Mixamo** (Adobe) | Free auto-rig + animations; royalty-free commercial use in games; no raw-file redistribution; bipeds only; appears unmaintained. | Rig and animate humanoid characters |
| **Blender** | Free; retopology, decimation, UV, GLB export | Mandatory cleanup step |

- **Copyright:** US Copyright Office report Part 2 (2025-01-29): purely AI-generated material is **not copyrightable**. Human selection, arrangement and modification can be. Prompts alone are not enough.

### 4.8 Platform and legal

- **Google Play AI-Generated Content policy:** generative-AI apps must let users **report or flag offensive content in-app**. August 2026 update reiterates the rules on non-consensual intimate imagery. Our question generation counts, so an in-app "Report this question" control is required.
- **Philippine Data Privacy Act (RA 10173)** and the NPC: consent must be freely given, specific and informed, with separate consent per purpose and the right to withdraw. DPO/system registration is mandatory at 250+ employees (NPC Circular 2022-04), voluntary below. The NPC's child-oriented transparency guidelines (2024-12-17) apply if minors use the app.

**Design implications (technology)** are written up as decisions in [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 4.9 Free reviewer material (searched 2026-11-29 at the owner's request)

| Source | Licence | Used? |
|---|---|---|
| Mock Reviewer PH, github.com/carlodandan/mrph: 680 CSE practice questions in JSON with explanations, 9 areas, some in Filipino | **MIT** | **Yes**, vendored with licence and attribution (TD-023) |
| TeachPinas, TechPilipinas, FilipiKnow, Scribd/SlideShare "complete reviewers" (PDF/DOCX with answer keys) | copyrighted / "free for personal study", no open licence | No (users can import their own copies for personal study) |
| CSC official sample items | none published as a dataset; actual exam items are confidential | No |
| Philippine laws (Constitution, RA 6713) | government works: no copyright (RA 8293 §176); profit use may need agency approval | Possible future source material for generated questions |

Sources: https://github.com/carlodandan/mrph · https://www.teachpinas.com/civil-service-exam-cse-reviewers-with-answer-keys · https://techpilipinas.com/civil-service-exam-reviewer · https://filipiknow.net/civil-service-reviewer/ · https://www.wipo.int/wipolex/en/legislation/details/18399 · https://ndvlaw.com/does-copyright-subsist-in-works-of-the-government/

## 4.10 Free AI APIs (searched 2026-11-29)

| Provider | Free tier (reported) | Data use | Used as |
|---|---|---|---|
| Groq | free plan, no card; e.g. ~30 requests/min and ~1,000/day on gpt-oss-120b (limits per model, shown in the console) | docs: 30-day retention by default, zero data retention available; inputs not used for training | **default free preset** |
| OpenRouter `:free` models | 20 requests/min; 50/day (1,000/day after buying $10 of credits once) | depends on the underlying model provider | preset |
| Google Gemini API | free tier with per-model daily limits (exact numbers only in AI Studio) | free-tier data may be used to improve Google products | preset with a warning |
| Cloudflare Workers AI | 10,000 neurons/day free | n/a | not used (needs a Cloudflare Worker) |

Sources: https://console.groq.com/docs/rate-limits · https://console.groq.com/docs/your-data · https://openrouter.ai/docs/api/reference/limits.md · https://ai.google.dev/gemini-api/docs/rate-limits · https://developers.cloudflare.com/workers-ai/platform/pricing/ · https://aireiter.com/blog/best-free-ai-api

## 5. Sources

Competitors
- NotebookLM: https://support.google.com/notebooklm/answer/16213268 · https://services.google.com/fh/files/misc/gemininotebook_gfe_one_pager.pdf · https://www.tomsguide.com/ai/what-is-notebooklm-heres-what-googles-ai-research-and-note-taking-tool-can-do-for-you · https://www.digitalocean.com/resources/articles/what-is-notebooklm
- StudyFetch: https://tldv.io/blog/studyfetch-review/ · https://apps.apple.com/us/app/6663574866 · https://dupple.com/reviews/study-fetch
- Quizlet: https://www.zemith.com/en/learn/quizlet-pricing · https://brighterly.com/blog/quizlet-cost · https://capterra.com/p/202775/Quizlet/
- Anki / FSRS: https://docs.ankiweb.net/deck-options.html · https://github.com/ankitects/anki/releases/tag/25.02 · https://expertium.github.io/Benchmark.html · https://www.lesswrong.com/posts/G7fpGCi8r7nCKXsQk
- Knowt: https://www.zemith.com/en/learn/knowt-pricing · https://fritz.ai/knowt-ai-review/
- RemNote: https://remnote.com/pricing · https://help.remnote.com/en/articles/6084981-remnote-pro-frequently-asked-questions
- Duolingo: https://blog.duolingo.com/how-duolingo-streak-builds-habit · https://arxiv.org/pdf/2203.16175 · https://studenttheses.uu.nl/handle/20.500.12932/48993
- Kahoot / Wayground: https://kahoot.com/schools/pricing/ · https://www.jotform.com/blog/quizizz-alternatives/
- Brilliant: https://brilliant.org/help/pricing-and-plans/ · https://nibble-app.com/blog/is-brilliant-worth-it
- Mathpix: https://mathpix.com/docs/convert/billing · https://mathpix.com/pricing/api · https://mathpix.com/blog/new-pdf-api-pricing
- Runner games: https://apps.apple.com/us/app/study-surfers/id6752008601 · https://mimodev.itch.io/subwaylearner/devlog/1092551/the-game-is-live-subwaylearner-10 · https://lastra.itch.io/trivia-runner · https://juyo.itch.io/quickthinking · https://apps.apple.com/us/app/quiz-runner-3d/id1557443466
- Gimkit/Blooket: https://jotform.com/blog/blooket-vs-gimkit · https://www.commonsense.org/education/reviews/blooket

Learning science
- Dunlosky et al. 2013: https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html · https://www.doi.org/10.3389/feduc.2021.581216
- Adesope et al. 2017: https://education.wsu.edu/documents/2018/01/rethinking-use-tests.pdf/ · Pan et al. 2021: https://link.springer.com/10.1007/s10648-021-09595-9
- Karpicke 2025 review: https://learninglab.psych.purdue.edu/downloads/2025/2025_Karpicke_Retrieval_Based_Learning_Review.pdf
- Cepeda et al.: https://pubmed.ncbi.nlm.nih.gov/16719566/ · https://home.cs.colorado.edu/~mozer/Research/Selected%20Publications/reprints/Cepedaetal2009.pdf
- Interleaving: https://link.springer.com/article/10.3758/s13423-014-0588-3 · https://ies.ed.gov/ncee/WWC/Study/80702 · https://nber.org/system/files/working_papers/w31853/w31853.pdf
- Feedback: https://pmc.ncbi.nlm.nih.gov/articles/PMC6987456
- Seductive details: https://link.springer.com/article/10.1007/s11251-023-09632-w · https://www.eurekalert.org/news-releases/1127304
- Time pressure: https://www.frontiersin.org/articles/10.3389/fpsyg.2017.01488/pdf
- Knowledge tracing: https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf · https://www.fi.muni.cz/~xpelanek/publications/umuai-adaptive-practice.pdf
- Gamification: https://link.springer.com/article/10.1007/s10648-019-09498-w · Serious games: https://research-portal.uu.nl/en/publications/a-meta-analysis-of-the-cognitive-and-motivational-effects-of-seri/
- LLM questions: https://arxiv.org/html/2504.13439v2 · https://arxiv.org/pdf/2505.02850v2 · https://arxiv.org/pdf/2601.14280 · https://arxiv.org/pdf/2404.02124

Civil Service
- https://newswav.com/article/csc-34-719-out-of-240-934-examiners-pass-aug-2026-test-A2610_gU13ke · https://www.thesummitexpress.com/2026/05/cse-results-over-48000-pass-march-2026-civil-service-exam.html · https://open-exam-prep.com/blog/philippine-civil-service-professional-exam-guide-2026 · https://open-exam-prep.com/blog/cse-subprofessional-2026-official-coverage-review-plan · https://www.moneymax.ph/government-services/articles/civil-service-exam-guide

Technology
- Unity: https://unity.com/blog/unity-is-canceling-the-runtime-fee · https://support.unity.com/hc/en-us/articles/30322080156692 · https://unity.com/runtime-fee
- Godot: https://godotengine.org/article/godot-mobile-update-apr-2026/ · https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/optimizing-3d-scenes-in-godot-on-arm-gpus
- Unreal: https://dev.epicgames.com/documentation/en-us/unreal-engine/performance-guidelines-for-mobile-devices-in-unreal-engine · https://developer.android.com/games/engines/unreal/unreal-reduce-memory
- Flutter + Unity: https://pub.dev/packages/flutter_unity_widget · https://pub.dev/documentation/flutter_unity_widget_2/latest/ · https://pub.dev/packages/flutter_embed_unity
- Three.js / R3F / WebView: https://r3f.docs.pmnd.rs/advanced/scaling-performance · https://discourse.threejs.org/t/tiki-dash-tropical-endless-runner/94620 · https://discourse.threejs.org/t/android-ios-app-that-build-using-three-js-and-already-in-production/58004 · https://forum.babylonjs.com/t/webgl2-perfomance-issue-on-android-embeded-webview-vs-chrome/1319 · https://phaser.discourse.group/t/phaser-3-capacitor-android-apk-white-screens-texture-rendering-failures-and-orientation-issues/15571 · https://dev.to/grzott/the-react-native-game-engine-gap-in-2026-rnge-skia-phaser-in-webview-expo-gl-55hp
- Supabase: https://supabase.com/pricing · https://www.activepieces.com/blog/supabase-pricing-free-tier-limits-pro-costs-egress
- Parsing/OCR: https://harningle.github.io/2025/06/11/pdf-parsers-a-benchmark.html · https://arxiv.org/pdf/2501.17887 · https://scrp.econ.cuhk.edu.hk/blog/analysis/2026/07/31/pdf-processing · https://arxiv.org/pdf/2512.09874v1 · https://mistral.ai/pricing/api/ · https://docs.mistral.ai/models/ocr-3-25-12 · https://developers.llamaindex.ai/llamaparse/general/pricing/
- LLM / embeddings: Claude pricing via Anthropic API reference (cached 2026-11-03) · https://cloud.google.com/vertex-ai/generative-ai/pricing · https://ai.google.dev/gemini-api/docs/pricing · https://developers.openai.com/api/docs/models/text-embedding-3-small
- Math: https://katex.org/ · https://github.com/arnog/mathlive · https://gauravtiwari.org/course/latex-for-students/math-on-the-web/katex-mathjax
- FSRS libs: https://github.com/open-spaced-repetition/ts-fsrs · https://github.com/open-spaced-repetition/awesome-fsrs
- Assets: https://higgsfield.ai/blog/higgsfield-pricing-explained · https://docs.meshy.ai/api/pricing · https://www.3daistudio.com/blog/best-3d-model-generation-apis-2026 · https://www.meshy.ai/compare/meshy-vs-rodin · https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html · https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/m-p/13234775
- Copyright: https://www.copyright.gov/newsnet/2025/1060.html · https://blogs.loc.gov/copyright/2025/02/inside-the-copyright-offices-report-copyright-and-artificial-intelligence-part-2-copyrightability/
- Play policy: https://support.google.com/googleplay/android-developer/answer/14094294 · https://android-developers.googleblog.com/2026/08/ensuring-safety-genai-preventing-non-consensual-intimate-content.html
- Data privacy: https://www.privacy.gov.ph/data-privacy-act/ · https://privacy.gov.ph/wp-content/uploads/2023/06/IRR_RA-10173-as-amended.pdf · https://privacy.gov.ph/wp-content/uploads/2024/12/Advisory-2024.12.17-Guidelines-on-Child-Oriented-Transparency-w-SGD.pdf
