/**
 * Central switches for user-facing monetisation UI. Billing and entitlement
 * checks stay in place; these flags only hide paywalls and subscription prompts.
 */
export const releaseFlags = {
  userFacingPaywalls: false,
  userFacingSubscriptionPrompts: false,
} as const;

export function isUserFacingPaywallEnabled(): boolean {
  return releaseFlags.userFacingPaywalls;
}

export function isUserFacingSubscriptionPromptEnabled(): boolean {
  return releaseFlags.userFacingSubscriptionPrompts;
}