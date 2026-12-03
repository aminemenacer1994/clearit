/** Synthetic pairs for Group 10C cross-check. No live personal data. */

export const QUOTE_DOC = {
  id: 'fixture-cross-quote',
  title: 'Kitchen quote',
  text: `ROLE: quote
ISSUED: 12 January 2026
ITEM: Kitchen tap | qty 1 | unit £85.00 | line £85.00 | condition: chrome finish
ITEM: Labour | qty 2 | unit £40.00 | line £80.00 | condition: weekday hours
FEE: Call-out | £25.00
DATE: Completion | 20 March 2026
CONDITION: Waste disposal included`,
};

export const INVOICE_DOC = {
  id: 'fixture-cross-invoice',
  title: 'Kitchen invoice',
  text: `ROLE: invoice
ISSUED: 2 February 2026
ITEM: Kitchen tap | qty 2 | unit £85.00 | line £170.00 | condition: chrome finish
ITEM: Labour | qty 2 | unit £45.00 | line £90.00 | condition: weekday hours
DATE: Completion | 20 March 2026
CONDITION: Waste disposal included`,
};

export const CONTRACT_DOC = {
  id: 'fixture-cross-contract',
  title: 'Service contract',
  text: `ROLE: contract
ISSUED: 1 March 2026
ITEM: Annual service | qty 1 | unit £240.00 | line £240.00 | condition: parts included
DATE: Renewal | 1 March 2027
CONDITION: Notice period | 30 days
CONDITION: Parts cover | included`,
};

export const BILL_DOC = {
  id: 'fixture-cross-bill',
  title: 'Service bill',
  text: `ROLE: bill
ISSUED: 1 April 2026
ITEM: Annual service | qty 1 | unit £240.00 | line £240.00 | condition: parts extra
FEE: Late fee | £12.00
DATE: Due | 15 April 2026
CONDITION: Notice period | 14 days`,
};

export const TERMS_OLD_DOC = {
  id: 'fixture-cross-terms-old',
  title: 'Terms January 2025',
  text: `ROLE: terms
ISSUED: 1 January 2025
DATE: Effective | 1 January 2025
CONDITION: Notice period | 14 days
CONDITION: Price hold | for the stated term`,
};

export const TERMS_NEW_DOC = {
  id: 'fixture-cross-terms-new',
  title: 'Terms June 2026',
  text: `ROLE: terms
ISSUED: 1 June 2026
DATE: Effective | 1 June 2026
CONDITION: Notice period | 30 days
CONDITION: Price hold | for the stated term`,
};

export const ESTIMATE_DOC = {
  id: 'fixture-cross-estimate',
  title: 'Roof estimate',
  text: `ROLE: estimate
ISSUED: 4 May 2026
ITEM: Roof repair | qty 8 | unit £50.00 | line £400.00 | condition: tiles to match existing
FEE: Scaffold | £120.00`,
};

export const CHARGE_DOC = {
  id: 'fixture-cross-charge',
  title: 'Roof final charge',
  text: `ROLE: charge
ISSUED: 18 May 2026
ITEM: Roof repair | unit £62.50 | line £500.00 | condition: tiles to match existing
FEE: Scaffold | £120.00`,
};

export const crosscheckFixtures = [
  QUOTE_DOC,
  INVOICE_DOC,
  CONTRACT_DOC,
  BILL_DOC,
  TERMS_OLD_DOC,
  TERMS_NEW_DOC,
  ESTIMATE_DOC,
  CHARGE_DOC,
];

export const crosscheckPresets = {
  'quote-invoice': [QUOTE_DOC.id, INVOICE_DOC.id],
  'contract-bill': [CONTRACT_DOC.id, BILL_DOC.id],
  terms: [TERMS_OLD_DOC.id, TERMS_NEW_DOC.id],
  'estimate-charge': [ESTIMATE_DOC.id, CHARGE_DOC.id],
} as const;

export type CrosscheckPreset = keyof typeof crosscheckPresets;
