/** Synthetic document bodies for contextual tools and Group 10A reading aids. */

export const SUBSCRIPTION_DOC = {
  id: 'fixture-stream-plan',
  title: 'Stream plan confirmation',
  text: `STREAM PLAN CONFIRMATION
Account ref: ST-88421

Your Stream Plus membership renews monthly.
Introductory price: £7.99 per month for the first 3 billing cycles.
Thereafter the standard price is £12.99 per month.
A one-off activation fee of £15.00 applies to new accounts.
Cancellation requires 14 days' notice before the next billing date.
The term ends on 31 March 2027 unless you renew.

Contact: billing@stream.example — response times are not stated in this letter.`,
};

export const LEASE_COST_DOC = {
  id: 'fixture-lease-costs',
  title: 'Tenancy schedule of charges',
  text: `SCHEDULE OF CHARGES — Flat 4B
Monthly rent: £1,450.00 due on the 1st.
Service charge: estimated at £85.00 per month (final amount confirmed annually).
Administration fee (one-off): £120.00 on signing.
First month rent may be apportioned if the tenancy starts mid-month (per landlord discretion — amount not shown here).
Deposit: £1,450.00 (not included in monthly committed cost).
Rent review clause references "market rate" without a figure.`,
};

export const CONFLICTING_UTILITY_DOC = {
  id: 'fixture-utility-mixed',
  title: 'Dual fuel statement (estimated)',
  text: `ENERGY STATEMENT — Estimated read
Standing charge: 45.2p per day (30 days in period).
Unit rate tier A: 24.8p per kWh for first 500 kWh.
Unit rate tier B: variable — see website for current cap (not printed here).
Gas usage this period: 312 kWh.
Electricity usage: not available on this copy.
Total charges shown: £84.50 GBP.
A footnote mentions $0.12/kWh legacy conversion — ignore unless your contract is USD-denominated (your contract header states GBP only).
Contract end date: 14 June 2026.`,
};

export const PARTIAL_MONTH_DOC = {
  id: 'fixture-partial-month',
  title: 'Pro-rata first invoice',
  text: `FIRST INVOICE
Service: Cloud workspace
Billing period: 18 January 2026 to 31 January 2026 (14 days).
Monthly plan price: €29.00 per calendar month.
Amount due this period: €13.10 (pro-rated).
Renewal: €29.00 monthly from 1 February 2026.
No setup fee.`,
};

export const INCOMPLETE_CONTRACT_DOC = {
  id: 'fixture-incomplete-contract',
  title: 'Service agreement (incomplete copy)',
  text: `SERVICE AGREEMENT — incomplete copy
Parties: to be confirmed.
Term: 12 months.
Renewal: automatic renewal clause not attached.
The remainder of the clauses is not included in this copy.
Payment amount: not stated.`,
};

export const CONTRADICTORY_CONTRACT_DOC = {
  id: 'fixture-contradictory-terms',
  title: 'Membership terms with conflicting notices',
  text: `MEMBERSHIP TERMS
The membership auto-renews for another 12 months at £24.00 per month.
You may cancel with 14 days' notice.
A later section states: cancellation requires 30 days' notice.
Early termination fee: £40.00.
Another clause says there is no penalty for leaving.
We may share your personal data with partner companies for marketing.
Cancellation is non-cancellable during the minimum term, and you may cancel at any time.
Payment is by direct debit.
Disputes are resolved by binding arbitration at the company's sole discretion.`,
};

export const FORM_DOC = {
  id: 'fixture-confusing-form',
  title: 'Account opening form',
  text: `ACCOUNT OPENING FORM
Instructions: complete every required field. Do not send this form through ClearIt.
Full name (required): ________
Email (optional): ________
National Insurance number (required): ________
Date of birth (required): ________
Bank account number (required): ________
Sort code: ________
Marketing opt-in (optional): [ ]
Signature (required): ________
Mother's maiden name (required): ________
A note says National Insurance number is optional if you already have an account, and also says the National Insurance number is required.
Do not provide your passport number.
Passport number (required): ________`,
};

export const EQUAL_OPTIONS_DOC = {
  id: 'fixture-equal-options',
  title: 'Two identical broadband offers',
  text: `OPTION A — Home Basic
Cost: £30 per month
Commitment: 18 months
Convenience: manage in the same app
Constraints: router must be returned

OPTION B — Home Basic Plus
Cost: £30 per month
Commitment: 18 months
Convenience: manage in the same app
Constraints: router must be returned

Assumption: both prices are monthly and already include VAT.`,
};

export const UNKNOWN_COST_DOC = {
  id: 'fixture-unknown-cost',
  title: 'Two support plans with a missing price',
  text: `OPTION A — Standard support
Cost: £8 per month
Commitment: monthly
Convenience: email only
Constraints: response time not guaranteed

OPTION B — Priority support
Cost: unknown
Commitment: 12 months
Convenience: phone and email
Constraints: cancellation fee applies, amount not stated

Prices are not estimated by ClearIt.`,
};

export const contextualDocumentFixtures = [
  SUBSCRIPTION_DOC,
  LEASE_COST_DOC,
  CONFLICTING_UTILITY_DOC,
  PARTIAL_MONTH_DOC,
  INCOMPLETE_CONTRACT_DOC,
  CONTRADICTORY_CONTRACT_DOC,
  FORM_DOC,
  EQUAL_OPTIONS_DOC,
  UNKNOWN_COST_DOC,
] as const;

export type ContextualFixtureId = (typeof contextualDocumentFixtures)[number]['id'];