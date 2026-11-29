# Project Overview

**Working name:** Civil Service Runner (temporary; rebranding planned, see TD-001)
**Category:** AI-powered educational game / universal study platform
**Status:** Phase 0 (research and architecture) complete on 2026-11-29; waiting for approval before implementation.

## Purpose

Turn almost any learning material (a textbook, lecture notes, a reviewer PDF, slides) into a **validated question bank**. Then let people practise it inside a **real 3D endless runner**, plus calmer study modes, while a learning system tracks what they actually know and schedules reviews so they remember it.

## Vision

One platform, any subject, several ways to learn, a real game experience. Users decide what to study. The Philippine Civil Service Examination is only the first demonstration subject.

## Target audience

1. **Exam takers** (first): Civil Service (Professional / Subprofessional), licensure and certification candidates, entrance exams. They have a date, a syllabus and lots of PDFs.
2. **College and senior-high students:** lecture notes and slides that change weekly.
3. **Self-learners:** programming, cybersecurity, networking, languages.

Mobile-first (most target users in the Philippines study on Android phones), with a web version.

## Objectives

- A user goes from "upload a PDF" to "playing questions from it" in one session, with every question traceable to its source page.
- Measurable learning: knowledge tracked per topic, separate from game skill, and spaced reviews that are actually due.
- A game people want to open, which earns its place by being fun, not by decoration.

## Main systems

| Pillar | Responsibility | Lives in |
|---|---|---|
| **Game engine** | movement, world, obstacles, collectibles, encounters, scoring, modes | `packages/game` |
| **Reviewer engine** | import, extraction, OCR, understanding, question generation and validation, question bank | `services/worker`, `packages/questions` |
| **Learning system** | knowledge tracking, mastery, spaced repetition, adaptive selection, plans, analytics | `packages/learning` |

They are independent: the game never knows the subject, the reviewer never depends on a game mode, and the learning system works for every subject and mode.

## Product principles

1. **Universal:** no subject or exam is hardcoded; structure comes from the material.
2. **Grounded:** every generated question cites its source; outside knowledge is labelled.
3. **Validated:** generated answers are checked (source, SymPy, blind verifier) before they reach a learner.
4. **The user stays in control:** approve, edit, regenerate, delete, report.
5. **Learning first:** retrieval practice, spacing, real feedback; readability over speed.
6. **Separate scores:** game skill and knowledge are never mixed.
7. **Fair economy:** money never buys academic advantage.
8. **Private by default:** a user's documents are visible only to them.
9. **Honest:** we never claim support, accuracy or completeness we haven't verified.

## Long-term direction

More game modes on the same question bank (exam simulation, survival, bosses, daily challenges, friend challenges), more import types (EPUB, URLs, YouTube, audio), diagram and handwriting understanding, shared question sets between friends or classes, and an optional AI study companion.

## Non-goals (for now)

- A content marketplace or official exam questions.
- Teacher/classroom management (Kahoot-style live hosting).
- Paid features that affect learning.
