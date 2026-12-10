// Editorial style rules shared by the AI prompts (server) and the live checklist (browser).

export type StyleWarning = { phrase: string; count: number };

/** Phrases the style guide bans. Also used to warn about them in generated output. */
export const BANNED_PHRASES = [
  "in today's digital landscape",
  "in today's fast-paced",
  "let's dive in",
  "dive into",
  "delve into",
  "game-changer",
  "game changer",
  "in the ever-evolving",
  "ever-evolving world",
  "it is important to note",
  "it's important to note",
  "unlock the potential",
  "unlock the power",
  "a comprehensive journey",
  "comprehensive guide",
  "in conclusion",
  "in summary",
  "navigate the complexities",
  "embark on",
  "tapestry",
  "seamless",
  "elevate your",
  "look no further",
  "whether you're a seasoned",
] as const;

export function findStyleIssues(text: string): StyleWarning[] {
  const t = text.toLowerCase().replace(/[’‘]/g, "'");
  const out: StyleWarning[] = [];
  for (const p of BANNED_PHRASES) {
    const n = t.split(p).length - 1;
    if (n) out.push({ phrase: p, count: n });
  }
  const dashes = (text.match(/—/g) ?? []).length;
  if (dashes) out.push({ phrase: "em dash (—)", count: dashes });
  return out;
}
