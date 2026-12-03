import type { FeatureKey } from '@/entitlements/types';

export type ToolPatternRule = { id: FeatureKey; pattern: RegExp };

/** Wording patterns reused for contextual tools and intention inference. */
export const TOOL_PATTERN_RULES: ToolPatternRule[] = [
  { id: 'truecost', pattern: /\b(price|cost|fee|fees|bill|subscription|payment|charge|premium|rent)\b/i },
  { id: 'protect', pattern: /\b(clause|cancel|cancellation|renew|renewal|penalty|lease|contract|notice)\b/i },
  { id: 'forms', pattern: /\b(form|fields|application|questionnaire)\b/i },
  { id: 'decision', pattern: /\b(options|compare|choice|offer|versus)\b/i },
  { id: 'reply', pattern: /\b(reply|respond|appeal|letter|request|dispute)\b/i },
  { id: 'ask', pattern: /\b(missing|unclear|unknown|not stated)\b/i },
];

export function matchingFeatureKeys(blob: string): FeatureKey[] {
  return TOOL_PATTERN_RULES.filter((rule) => rule.pattern.test(blob)).map((rule) => rule.id);
}