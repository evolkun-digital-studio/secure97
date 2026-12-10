// Option lists shared by the AI schemas (server) and the admin forms (browser). No zod here.

export const SEARCH_INTENTS = ["informational", "navigational", "commercial investigation", "transactional"] as const;
export const TONES = ["conversational", "neutral and educational", "friendly expert", "plain and direct"] as const;
export const REWRITE_OPS = ["rewrite", "conversational", "readability", "grammar", "simplify", "expand", "shorten", "regenerate", "originality"] as const;
export type RewriteOp = (typeof REWRITE_OPS)[number];
