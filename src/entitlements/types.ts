import type { ContextualToolId } from '@/contextual/types';

export type EntitlementTier = 'development-free' | 'development-pro';

export type FeatureKey =
  | ContextualToolId
  | 'truecost.compare'
  | 'truecost.save'
  | 'reply.share'
  | 'ask.followup'
  | 'protect'
  | 'forms'
  | 'decision'
  | 'crosscheck'
  | 'verify';

export type EntitlementSnapshot = {
  tier: EntitlementTier;
  fixture: true;
  features: Record<FeatureKey, boolean>;
  notice: string;
};