import type { Question } from "@app/contracts";
import { validateStructure } from "@app/questions";
import analytical from "../vendor/mrph/analytical-ability.json";
import clerical from "../vendor/mrph/clerical-ability.json";
import environmental from "../vendor/mrph/environmental-management.json";
import generalInfo from "../vendor/mrph/general-information.json";
import numerical from "../vendor/mrph/numerical-ability.json";
import peace from "../vendor/mrph/peace-human-rights.json";
import constitution from "../vendor/mrph/philippine-constitution.json";
import ra6713 from "../vendor/mrph/ra-6713.json";
import verbal from "../vendor/mrph/verbal-ability.json";
import { MATH_STARTER } from "./math-starter";

export interface BundledReviewer {
  id: string;
  title: string;
  description: string;
  attribution: string;
  questions: Question[];
}

interface MrphItem {
  id: string;
  text: string;
  options: { id: string; text: string }[];
  correctAnswer: string;
  explanation?: string;
  category?: string;
  difficulty?: string;
  language?: string;
}

const NOW = "2026-11-29T00:00:00.000Z";
export const MRPH_ATTRIBUTION =
  "Questions from Mock Reviewer PH by Carlo Dandan (github.com/carlodandan/mrph), MIT License. Unofficial practice questions, not official CSC items.";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function fromMrph(items: MrphItem[], area: string, level: "both" | "professional" | "subprofessional"): Question[] {
  return items.map((it) => {
    const tf = it.options.length === 2 && it.options.every((o) => /^(true|false|tama|mali)$/i.test(o.text.trim()));
    const q: Question = {
      id: `cse-${it.id}`,
      reviewerId: "bundled-cse",
      topicId: `cse-${slug(area)}`,
      topicPath: ["Civil Service Exam", area],
      type: tf ? "true_false" : "mcq_single",
      difficulty: it.difficulty === "hard" ? 4 : it.difficulty === "moderate" || it.difficulty === "medium" ? 3 : 2,
      prompt: it.text.trim(),
      choices: it.options.map((o) => ({ id: o.id, text: o.text.trim() })),
      answer: { choiceIds: [it.correctAnswer] },
      explanation: (it.explanation ?? "").trim(),
      tags: [`level:${level}`, `lang:${it.language === "filipino" ? "fil" : "en"}`],
      origin: "bundled",
      originLabel: "Mock Reviewer PH (MIT)",
      sources: [{ section: area }],
      validationStatus: "validated",
      approvalStatus: "approved",
      version: 1,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const report = validateStructure(q);
    q.validationStatus = report.status;
    q.validationNotes = [...report.errors, ...report.warnings];
    // community items with only style warnings stay usable; the user can still report or reject them
    if (report.status === "needs_review") q.approvalStatus = "approved";
    if (report.status === "failed_validation") q.approvalStatus = "rejected";
    return q;
  });
}

export function civilServiceReviewer(): BundledReviewer {
  const questions = [
    ...fromMrph(verbal as MrphItem[], "Verbal Ability", "both"),
    ...fromMrph(numerical as MrphItem[], "Numerical Ability", "both"),
    ...fromMrph(analytical as MrphItem[], "Analytical Ability", "professional"),
    ...fromMrph(clerical as MrphItem[], "Clerical Ability", "subprofessional"),
    ...fromMrph(generalInfo as MrphItem[], "General Information", "both"),
    ...fromMrph(constitution as MrphItem[], "Philippine Constitution", "both"),
    ...fromMrph(ra6713 as MrphItem[], "RA 6713 (Code of Conduct)", "both"),
    ...fromMrph(peace as MrphItem[], "Peace and Human Rights", "both"),
    ...fromMrph(environmental as MrphItem[], "Environmental Management", "both"),
  ];
  return {
    id: "bundled-cse",
    title: "Civil Service Exam (community set)",
    description: "Professional and Subprofessional coverage: verbal, numerical, analytical, clerical and general information.",
    attribution: MRPH_ATTRIBUTION,
    questions,
  };
}

export function mathStarterReviewer(): BundledReviewer {
  return {
    id: "bundled-math",
    title: "Math Starter (original)",
    description: "Fractions, percents, ratios, equations and word problems with typed numeric answers.",
    attribution: "Original questions written for this app.",
    questions: MATH_STARTER.map((q) => {
      const report = validateStructure(q);
      return { ...q, validationStatus: report.status, validationNotes: [...report.errors, ...report.warnings] };
    }),
  };
}

export function bundledReviewers(): BundledReviewer[] {
  return [civilServiceReviewer(), mathStarterReviewer()];
}

/** Mock exam blueprints (counts per area). Item counts are illustrative, not official CSC figures. */
export const CSE_MOCK_BLUEPRINTS = {
  professional: { title: "CSE Professional mock", minutes: 190, areas: { "Verbal Ability": 40, "Numerical Ability": 40, "Analytical Ability": 40, "General Information": 10, "Philippine Constitution": 10, "RA 6713 (Code of Conduct)": 10, "Peace and Human Rights": 10, "Environmental Management": 10 } },
  subprofessional: { title: "CSE Subprofessional mock", minutes: 160, areas: { "Verbal Ability": 40, "Numerical Ability": 40, "Clerical Ability": 40, "General Information": 10, "Philippine Constitution": 10, "RA 6713 (Code of Conduct)": 10, "Peace and Human Rights": 10, "Environmental Management": 10 } },
} as const;
