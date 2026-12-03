import type { DeckCard } from '@/swipe/types';

/** Pre-generated sample deck. No AI at swipe time. */
export const sampleDeckCards: DeckCard[] = [
  {
    id: 'lease-1',
    category: 'Housing',
    heading: 'When notice applies',
    explanation:
      'Your lease says the landlord must give you 60 days’ written notice before a rent increase takes effect. Email counts only if the lease explicitly allows it.',
    simplifyVariants: [
      'You need 60 days’ written notice before a rent hike. Email only works if your lease says it does.',
      '60-day written notice required. Email only if allowed in the lease.',
    ],
    facts: [
      'Notice period: 60 days',
      'Form: written',
      'Email: only if lease permits',
    ],
    evidence: [
      {
        id: 'lease-clause-14',
        label: 'Lease §14 — Rent adjustments',
        detail: 'Landlord shall provide at least sixty (60) days’ prior written notice of any rent increase.',
      },
      {
        id: 'lease-clause-2',
        label: 'Lease §2 — Notices',
        detail: 'Formal notices must be hand-delivered or sent by certified mail unless email is listed in §2.',
      },
    ],
    warnings: ['Do not assume email notice is valid without checking §2.'],
  },
  {
    id: 'insurance-1',
    category: 'Insurance',
    heading: 'Out-of-network visit',
    explanation:
      'The letter denies full reimbursement because the clinic is out-of-network. You may still appeal within 30 days with itemised receipts.',
    simplifyVariants: [
      'Claim denied partly because the clinic is out-of-network. You can appeal within 30 days with receipts.',
      'Out-of-network clinic → partial denial. Appeal in 30 days with receipts.',
    ],
    facts: ['Network status: out-of-network', 'Appeal window: 30 days', 'Needs: itemised receipts'],
    evidence: [
      {
        id: 'eob-2026-01',
        label: 'Explanation of benefits (Jan)',
        detail: 'Benefit reduced: provider not in network as of date of service.',
      },
    ],
    warnings: ['Missing receipts can delay or weaken an appeal.'],
  },
  {
    id: 'utility-1',
    category: 'Utilities',
    heading: 'Estimated meter read',
    explanation:
      'This bill uses an estimated read because the meter was not accessed. The next cycle may reconcile the difference—watch for a large catch-up charge.',
    simplifyVariants: [
      'Bill is estimated because the meter wasn’t read. Next bill might correct it with a bigger charge.',
      'Estimated bill → possible catch-up charge next cycle.',
    ],
    facts: ['Read type: estimated', 'Risk: reconciliation on next bill'],
    evidence: [],
    warnings: ['A sudden jump on the next bill may be reconciliation, not a rate change.'],
  },
  {
    id: 'tax-1',
    category: 'Tax',
    heading: 'Estimated payment voucher',
    explanation:
      'Form 1040-ES is a worksheet for quarterly estimates. Paying less than the worksheet suggests may lead to underpayment penalties unless you qualify for safe harbour.',
    simplifyVariants: [
      '1040-ES helps you pay tax quarterly. Paying too little can trigger penalties unless safe harbour rules apply.',
      'Quarterly tax worksheet. Underpaying can mean penalties.',
    ],
    facts: ['Form: 1040-ES', 'Topic: quarterly estimates', 'Risk: underpayment penalty'],
    evidence: [
      {
        id: 'irs-1040es',
        label: 'IRS Form 1040-ES instructions',
        detail: 'Use this package to figure and pay estimated tax for the current year.',
      },
    ],
    warnings: ['Safe harbour rules depend on prior-year tax; verify before paying less.'],
  },
];

export const emptyDeck: DeckCard[] = [];