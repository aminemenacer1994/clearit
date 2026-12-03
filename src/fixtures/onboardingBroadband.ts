import type { DeckCard } from '@/swipe/types';

/** Local-only onboarding example. Never written to the personal library. */
export const onboardingBroadbandCards: DeckCard[] = [
  {
    id: 'broadband-renewal',
    category: 'Broadband',
    heading: 'Contract renewal price',
    explanation:
      'Your provider is renewing the contract at a higher monthly price. The renewal letter lists a previous monthly cost of £24 and a new monthly cost of £29. That is an additional £5 per month, or about £60 over 12 months if the price stays the same.',
    simplifyVariants: [
      'Renewal raises the monthly bill from £24 to £29 — £5 more each month, or roughly £60 extra over a year.',
      '£24 → £29 per month. Extra £5/mo (~£60/year).',
    ],
    facts: [
      'Previous monthly cost: £24',
      'New monthly cost: £29',
      'Additional monthly cost: £5',
      'Additional annual cost: ~£60 (12 months)',
    ],
    evidence: [
      {
        id: 'bb-renewal-pricing',
        label: 'Renewal letter — monthly price',
        detail:
          'From your next bill date, the monthly charge will change from £24.00 to £29.00. This adjustment reflects the renewed contract terms.',
      },
    ],
    warnings: ['The £60 annual figure assumes 12 months at the new price with no further changes.'],
  },
];