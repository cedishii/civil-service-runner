import type { Question, QuestionType } from "@app/contracts";

// Original questions written for this app. Each numeric key was computed by hand and is
// re-checked by tests/math-starter.test.ts.

const NOW = "2026-11-29T00:00:00.000Z";
type Seed = {
  id: string;
  topic: string;
  type: QuestionType;
  d: 1 | 2 | 3 | 4 | 5;
  prompt: string;
  value?: number;
  decimals?: number;
  latex?: string;
  choices?: string[];
  key?: number; // index into choices
  accepted?: string[];
  order?: string[];
  explanation: string;
  steps?: string[];
};

const S: Seed[] = [
  { id: "frac-add", topic: "Fractions", type: "numeric", d: 2, prompt: "Compute $\\frac{1}{3} + \\frac{1}{4}$. Give a fraction or decimal.", value: 7 / 12, latex: "\\frac{7}{12}", explanation: "Common denominator 12: $\\frac{4}{12} + \\frac{3}{12} = \\frac{7}{12}$.", steps: ["LCD of 3 and 4 is 12", "$\\frac{1}{3}=\\frac{4}{12}$, $\\frac{1}{4}=\\frac{3}{12}$", "Sum $=\\frac{7}{12}$"] },
  { id: "frac-mul", topic: "Fractions", type: "numeric", d: 2, prompt: "Compute $\\frac{2}{5} \\times \\frac{15}{8}$.", value: 0.75, latex: "\\frac{3}{4}", explanation: "$\\frac{2 \\cdot 15}{5 \\cdot 8} = \\frac{30}{40} = \\frac{3}{4}$." },
  { id: "frac-div", topic: "Fractions", type: "numeric", d: 2, prompt: "Compute $\\frac{3}{4} \\div \\frac{3}{8}$.", value: 2, explanation: "Dividing by a fraction multiplies by its reciprocal: $\\frac{3}{4} \\times \\frac{8}{3} = 2$." },
  { id: "frac-mixed", topic: "Fractions", type: "numeric", d: 3, prompt: "Compute $2\\tfrac{1}{2} - 1\\tfrac{2}{3}$.", value: 5 / 6, latex: "\\frac{5}{6}", explanation: "$\\frac{5}{2} - \\frac{5}{3} = \\frac{15-10}{6} = \\frac{5}{6}$." },
  { id: "frac-compare", topic: "Fractions", type: "mcq_single", d: 2, prompt: "Which fraction is the largest?", choices: ["$\\frac{3}{5}$", "$\\frac{5}{8}$", "$\\frac{2}{3}$", "$\\frac{7}{12}$"], key: 2, explanation: "As decimals: 0.6, 0.625, 0.667, 0.583. $\\frac{2}{3}$ is largest." },
  { id: "pct-of", topic: "Percent", type: "numeric", d: 1, prompt: "What is 15% of 240?", value: 36, explanation: "$0.15 \\times 240 = 36$." },
  { id: "pct-what", topic: "Percent", type: "numeric", d: 2, prompt: "18 is what percent of 72? (Type the number, e.g. 25 for 25%.)", value: 25, explanation: "$\\frac{18}{72} = 0.25 = 25\\%$." },
  { id: "pct-discount", topic: "Percent", type: "numeric", d: 2, prompt: "A ₱1,250 bag is sold at 20% off. What is the sale price in pesos?", value: 1000, explanation: "20% of 1,250 is 250, so the price is $1250 - 250 = 1000$." },
  { id: "pct-increase", topic: "Percent", type: "numeric", d: 3, prompt: "A salary rises from ₱20,000 to ₱23,000. What is the percent increase? (Type the number.)", value: 15, explanation: "Increase 3,000 on a base of 20,000: $\\frac{3000}{20000} = 15\\%$." },
  { id: "pct-successive", topic: "Percent", type: "mcq_single", d: 4, prompt: "A price is cut by 10% and then by another 10%. What is the total discount?", choices: ["19%", "20%", "18%", "21%"], key: 0, explanation: "$0.9 \\times 0.9 = 0.81$ of the price remains, a 19% discount, not 20%." },
  { id: "ratio-share", topic: "Ratio and Proportion", type: "numeric", d: 2, prompt: "₱900 is shared between Ana and Ben in the ratio 2 : 3. How much does Ben get?", value: 540, explanation: "5 parts; one part is 180; Ben gets $3 \\times 180 = 540$." },
  { id: "ratio-prop", topic: "Ratio and Proportion", type: "numeric", d: 2, prompt: "If 4 notebooks cost ₱120, how much do 10 notebooks cost?", value: 300, explanation: "Each costs 30, so 10 cost 300." },
  { id: "ratio-inverse", topic: "Ratio and Proportion", type: "numeric", d: 3, prompt: "6 workers finish a job in 10 days. How many days would 15 workers take at the same rate?", value: 4, explanation: "Work = 60 worker-days; $60 / 15 = 4$ days (inverse proportion)." },
  { id: "eq-linear", topic: "Equations", type: "numeric", d: 2, prompt: "Solve for $x$: $3x - 7 = 11$.", value: 6, explanation: "$3x = 18$, so $x = 6$." },
  { id: "eq-both", topic: "Equations", type: "numeric", d: 3, prompt: "Solve for $x$: $5x + 3 = 2x + 18$.", value: 5, explanation: "$3x = 15$, so $x = 5$." },
  { id: "eq-frac", topic: "Equations", type: "numeric", d: 3, prompt: "Solve for $x$: $\\frac{x}{4} + 2 = 5$.", value: 12, explanation: "$\\frac{x}{4} = 3$, so $x = 12$." },
  { id: "eq-quad", topic: "Equations", type: "mcq_single", d: 4, prompt: "What are the roots of $x^2 - 5x + 6 = 0$?", choices: ["2 and 3", "−2 and −3", "1 and 6", "−1 and 6"], key: 0, explanation: "$x^2 - 5x + 6 = (x-2)(x-3)$, so $x = 2$ or $x = 3$." },
  { id: "eq-quad-formula", topic: "Equations", type: "numeric", d: 4, prompt: "The positive root of $x^2 + 2x - 15 = 0$ is?", value: 3, explanation: "$(x+5)(x-3) = 0$, so the positive root is 3." },
  { id: "exp-rules", topic: "Exponents", type: "numeric", d: 2, prompt: "Compute $2^3 \\cdot 2^4$.", value: 128, explanation: "Add exponents: $2^{7} = 128$." },
  { id: "exp-neg", topic: "Exponents", type: "numeric", d: 3, prompt: "Compute $4^{-1/2}$.", value: 0.5, latex: "\\frac{1}{2}", explanation: "$4^{1/2} = 2$, and the negative exponent gives $\\frac{1}{2}$." },
  { id: "exp-sci", topic: "Exponents", type: "mcq_single", d: 2, prompt: "Which equals $3.2 \\times 10^{-3}$?", choices: ["0.0032", "0.032", "3200", "0.00032"], key: 0, explanation: "Move the decimal point 3 places left: 0.0032." },
  { id: "avg-mean", topic: "Statistics", type: "numeric", d: 1, prompt: "Find the mean of 4, 8, 15, 16, 23, 42.", value: 18, explanation: "Sum 108 divided by 6 is 18." },
  { id: "avg-median", topic: "Statistics", type: "numeric", d: 2, prompt: "Find the median of 7, 3, 9, 1, 5, 11.", value: 6, explanation: "Sorted: 1, 3, 5, 7, 9, 11. The median is $\\frac{5+7}{2} = 6$." },
  { id: "avg-missing", topic: "Statistics", type: "numeric", d: 3, prompt: "The average of five numbers is 20. Four of them are 18, 22, 25 and 15. What is the fifth?", value: 20, explanation: "Total must be 100; $100 - 80 = 20$." },
  { id: "prob-dice", topic: "Probability", type: "numeric", d: 3, prompt: "Two fair dice are rolled. What is the probability that the sum is 7? (Fraction or decimal.)", value: 1 / 6, latex: "\\frac{1}{6}", explanation: "6 of the 36 outcomes sum to 7: $\\frac{6}{36} = \\frac{1}{6}$." },
  { id: "prob-cards", topic: "Probability", type: "mcq_single", d: 3, prompt: "A card is drawn from a standard 52-card deck. What is the probability it is a heart or a king?", choices: ["$\\frac{4}{13}$", "$\\frac{17}{52}$", "$\\frac{1}{4}$", "$\\frac{1}{13}$"], key: 0, explanation: "13 hearts + 4 kings − 1 king of hearts = 16 cards; $\\frac{16}{52} = \\frac{4}{13}$." },
  { id: "prob-coins", topic: "Probability", type: "numeric", d: 3, prompt: "Three fair coins are tossed. What is the probability of exactly two heads?", value: 3 / 8, latex: "\\frac{3}{8}", explanation: "HHT, HTH, THH: 3 of 8 outcomes." },
  { id: "word-speed", topic: "Word Problems", type: "numeric", d: 2, prompt: "A jeepney travels 45 km in 1.5 hours. What is its average speed in km/h?", value: 30, explanation: "$45 / 1.5 = 30$ km/h." },
  { id: "word-work", topic: "Word Problems", type: "numeric", d: 4, prompt: "Pipe A fills a tank in 6 hours and pipe B in 3 hours. Working together, how many hours do they take?", value: 2, explanation: "Rates add: $\\frac{1}{6} + \\frac{1}{3} = \\frac{1}{2}$ tank per hour, so 2 hours." },
  { id: "word-age", topic: "Word Problems", type: "numeric", d: 3, prompt: "Maria is 3 times as old as her son. In 12 years she will be twice as old as him. How old is Maria now?", value: 36, explanation: "$3s + 12 = 2(s + 12)$ gives $s = 12$, so Maria is 36." },
  { id: "word-interest", topic: "Word Problems", type: "numeric", d: 3, prompt: "₱10,000 earns 5% simple interest per year. How much interest in 3 years?", value: 1500, explanation: "$I = Prt = 10000 \\times 0.05 \\times 3 = 1500$." },
  { id: "geo-area", topic: "Geometry", type: "numeric", d: 2, prompt: "A rectangle is 12 m by 7.5 m. What is its area in m²?", value: 90, explanation: "$12 \\times 7.5 = 90$." },
  { id: "geo-circle", topic: "Geometry", type: "numeric", d: 3, prompt: "Find the area of a circle with radius 5 cm, to 2 decimal places (use $\\pi \\approx 3.1416$).", value: 78.54, decimals: 2, explanation: "$\\pi r^2 = 3.1416 \\times 25 = 78.54$ cm²." },
  { id: "geo-pythag", topic: "Geometry", type: "numeric", d: 2, prompt: "A right triangle has legs 9 and 12. How long is the hypotenuse?", value: 15, explanation: "$\\sqrt{81 + 144} = \\sqrt{225} = 15$." },
  { id: "geo-angles", topic: "Geometry", type: "mcq_single", d: 1, prompt: "The angles of a triangle add up to:", choices: ["180°", "360°", "90°", "270°"], key: 0, explanation: "The interior angles of any triangle sum to 180°." },
  { id: "ops-order", topic: "Order of Operations", type: "numeric", d: 2, prompt: "Compute $8 + 4 \\times 3^2 - 6 \\div 2$.", value: 41, explanation: "Exponent: 9; then $4 \\times 9 = 36$ and $6 \\div 2 = 3$; $8 + 36 - 3 = 41$." },
  { id: "ops-sequence", topic: "Order of Operations", type: "ordering", d: 2, prompt: "Put the steps of evaluating an expression in the correct order (PEMDAS).", order: ["Parentheses", "Exponents", "Multiplication and division (left to right)", "Addition and subtraction (left to right)"], explanation: "Grouping first, then powers, then × ÷, then + −." },
  { id: "terms-prime", topic: "Number Sense", type: "identification", d: 1, prompt: "What is the name for a whole number greater than 1 whose only divisors are 1 and itself?", accepted: ["prime", "prime number", "prime numbers"], explanation: "That is a prime number, e.g. 2, 3, 5, 7, 11." },
  { id: "terms-gcf", topic: "Number Sense", type: "numeric", d: 2, prompt: "What is the greatest common factor of 48 and 36?", value: 12, explanation: "$48 = 2^4 \\cdot 3$, $36 = 2^2 \\cdot 3^2$; GCF $= 2^2 \\cdot 3 = 12$." },
  { id: "terms-lcm", topic: "Number Sense", type: "numeric", d: 2, prompt: "What is the least common multiple of 6 and 8?", value: 24, explanation: "Multiples of 8: 8, 16, 24…; 24 is the first that 6 divides." },
  { id: "tf-zero", topic: "Number Sense", type: "true_false", d: 1, prompt: "True or false: zero is an even number.", choices: ["True", "False"], key: 0, explanation: "Zero is divisible by 2 with no remainder, so it is even." },
];

export const MATH_STARTER: Question[] = S.map((s) => {
  const choices = s.order ? s.order.map((t, i) => ({ id: `o${i}`, text: t })) : s.choices?.map((t, i) => ({ id: `c${i}`, text: t }));
  return {
    id: `math-${s.id}`,
    reviewerId: "bundled-math",
    topicId: `math-${s.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    topicPath: ["Math Starter", s.topic],
    type: s.type,
    difficulty: s.d,
    prompt: s.prompt,
    choices,
    answer: s.order
      ? { order: s.order.map((_, i) => `o${i}`) }
      : s.value !== undefined
        ? { numeric: { value: s.value, decimals: s.decimals }, latex: s.latex }
        : s.accepted
          ? { textAccepted: s.accepted }
          : { choiceIds: [`c${s.key ?? 0}`] },
    explanation: s.explanation,
    solutionSteps: s.steps,
    origin: "bundled",
    originLabel: "Math Starter (original)",
    sources: [{ section: s.topic }],
    validationStatus: "validated",
    approvalStatus: "approved",
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
  } satisfies Question;
});
