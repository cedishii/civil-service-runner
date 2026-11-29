// Small, dependency-free facts about bundled content (safe to import eagerly).
export const MRPH_ATTRIBUTION =
  "Questions from Mock Reviewer PH by Carlo Dandan (github.com/carlodandan/mrph), MIT License. Unofficial practice questions, not official CSC items.";

/** Mock exam blueprints (counts per area). Item counts are illustrative, not official CSC figures. */
export const CSE_MOCK_BLUEPRINTS = {
  professional: { title: "CSE Professional mock", minutes: 190, areas: { "Verbal Ability": 40, "Numerical Ability": 40, "Analytical Ability": 40, "General Information": 10, "Philippine Constitution": 10, "RA 6713 (Code of Conduct)": 10, "Peace and Human Rights": 10, "Environmental Management": 10 } },
  subprofessional: { title: "CSE Subprofessional mock", minutes: 160, areas: { "Verbal Ability": 40, "Numerical Ability": 40, "Clerical Ability": 40, "General Information": 10, "Philippine Constitution": 10, "RA 6713 (Code of Conduct)": 10, "Peace and Human Rights": 10, "Environmental Management": 10 } },
} as const;
