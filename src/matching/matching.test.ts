import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { detectChanges } from '@/matching/detectChanges';
import { suggestMatch, suggestMatches } from '@/matching/matchRecords';
import { buildSnapshot } from '@/matching/normalise';
import { opportunities } from '@/matching/opportunities';
import { reviewDeck } from '@/matching/reviewDeck';
import type { RawRecord } from '@/matching/types';

function record(overrides: Partial<RawRecord> & Pick<RawRecord, 'documentId' | 'text'>): ReturnType<typeof buildSnapshot> {
  return buildSnapshot({
    versionId: `${overrides.documentId}-v1`,
    versionNumber: 1,
    title: overrides.title ?? 'Record',
    contentHash: overrides.contentHash ?? overrides.documentId,
    organisationName: overrides.organisationName ?? null,
    documentType: overrides.documentType,
    accountReference: overrides.accountReference,
    billingPeriod: overrides.billingPeriod,
    facts: overrides.facts,
    ...overrides,
  });
}

describe('matching', () => {
  it('does not relate different documents from the same organisation', () => {
    const power = record({
      documentId: 'power',
      title: 'Northwind invoice',
      text: 'Invoice\nAccount NW-100\nBilling period March 2026\nTotal GBP 40.00',
      organisationName: 'Northwind Power',
    });
    const broadband = record({
      documentId: 'broadband',
      title: 'Northwind invoice',
      text: 'Invoice\nAccount NW-200\nBilling period March 2026\nTotal GBP 40.00',
      organisationName: 'Northwind Power',
    });
    assert.equal(suggestMatch(power, broadband), null);
  });

  it('does not match a changed account number', () => {
    const first = record({
      documentId: 'a',
      title: 'Renewal',
      text: 'Renewal\nAccount AB-100\nRenewal date 1 April 2027',
      organisationName: 'Harbour Mutual',
      documentType: 'renewal',
    });
    const second = record({
      documentId: 'b',
      title: 'Renewal',
      text: 'Renewal\nAccount AB-200\nRenewal date 1 April 2027',
      organisationName: 'Harbour Mutual',
      documentType: 'renewal',
    });
    assert.equal(suggestMatch(first, second), null);
  });

  it('identifies exact duplicates by content hash without merging them', () => {
    const original = record({
      documentId: 'original',
      contentHash: 'hash-1',
      text: 'Invoice\nAccount NW-100\nTotal GBP 10.00',
      organisationName: 'Northwind Power',
    });
    const copy = record({
      documentId: 'copy',
      contentHash: 'hash-1',
      title: 'Forwarded invoice',
      text: 'unrelated wrapper',
      organisationName: 'Someone else',
    });
    const suggestion = suggestMatch(original, copy);
    assert.equal(suggestion?.kind, 'exact-duplicate');
    assert.equal(suggestion?.documentId, 'original');
    assert.equal(suggestion?.otherDocumentId, 'copy');
    assert.deepEqual(
      suggestMatches([original, copy]).map((item) => item.kind),
      ['exact-duplicate'],
    );
  });

  it('rejects a false match from a similar title at another organisation', () => {
    const left = record({
      documentId: 'left',
      title: 'March invoice',
      text: 'Invoice\nAccount NW-100\nBilling period March 2026',
      organisationName: 'Northwind Power',
    });
    const right = record({
      documentId: 'right',
      title: 'March invoice',
      text: 'Invoice\nAccount NW-100\nBilling period March 2026',
      organisationName: 'Harbour Mutual',
    });
    assert.equal(suggestMatch(left, right), null);
  });

  it('suggests the same account across billing periods and still asks for confirmation', () => {
    const march = record({
      documentId: 'march',
      text: 'Invoice\nAccount NW-100\nBilling period March 2026\nTotal GBP 40.00',
      organisationName: 'Northwind Power',
    });
    const april = record({
      documentId: 'april',
      text: 'Invoice\nAccount NW-100\nBilling period April 2026\nTotal GBP 55.00',
      organisationName: 'Northwind Power',
    });
    const suggestion = suggestMatch(march, april);
    assert.equal(suggestion?.kind, 'possible-related');
    assert.match(suggestion?.reasons.join(' ') ?? '', /NW-100/);
  });
});

describe('change detection', () => {
  it('treats different currency spellings as the same amount and keeps currencies apart', () => {
    const previous = record({
      documentId: 'bill',
      versionId: 'v1',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Total £1,200.50' }],
    });
    const same = record({
      documentId: 'bill',
      versionId: 'v2',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Total GBP 1200.50' }],
    });
    assert.equal(detectChanges(previous, same).changes.some((change) => change.material), false);

    const dollars = record({
      documentId: 'bill',
      versionId: 'v3',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Total USD 1200.50' }],
    });
    const currency = detectChanges(previous, dollars).changes.find((change) => change.material);
    assert.equal(currency?.role, 'period-total');
    assert.match(currency?.reason ?? '', /currencies/i);
  });

  it('does not treat a different billing period total as a price change', () => {
    const march = record({
      documentId: 'bill',
      versionId: 'march',
      text: 'Invoice\nBilling period March 2026',
      billingPeriod: '2026-03',
      facts: [
        { factType: 'price', valueText: 'Total GBP 40.00' },
        { factType: 'price', valueText: 'Service fee GBP 5.00' },
      ],
    });
    const april = record({
      documentId: 'bill',
      versionId: 'april',
      text: 'Invoice\nBilling period April 2026',
      billingPeriod: '2026-04',
      facts: [
        { factType: 'price', valueText: 'Total GBP 55.00' },
        { factType: 'price', valueText: 'Service fee GBP 8.00' },
      ],
    });
    const report = detectChanges(march, april);
    const total = report.changes.find((change) => change.role === 'period-total');
    const fee = report.changes.find((change) => change.role === 'fee');
    assert.equal(report.period, 'different');
    assert.equal(total?.kind, 'not-compared');
    assert.equal(total?.material, false);
    assert.equal(fee?.material, true);
    assert.equal(fee?.previousText, 'Service fee GBP 5.00');
    assert.equal(fee?.currentText, 'Service fee GBP 8.00');
  });

  it('reports a missing fact without inventing a zero', () => {
    const previous = record({
      documentId: 'bill',
      versionId: 'v1',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Service fee GBP 5.00' }],
    });
    const current = record({
      documentId: 'bill',
      versionId: 'v2',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Total GBP 40.00' }],
    });
    const missing = detectChanges(previous, current).changes.find((change) => change.kind === 'missing');
    assert.ok(missing);
    assert.equal(missing?.currentText, null);
    assert.equal(JSON.stringify(missing).includes('0.00'), false);
  });

  it('uses a user correction as the current value and says so', () => {
    const previous = record({
      documentId: 'bill',
      versionId: 'v1',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Service fee GBP 5.00' }],
    });
    const current = record({
      documentId: 'bill',
      versionId: 'v2',
      billingPeriod: '2026-03',
      text: 'Invoice',
      facts: [{ factType: 'price', valueText: 'Service fee GBP 6.00', userCorrected: true }],
    });
    const change = detectChanges(previous, current).changes.find((item) => item.role === 'fee');
    assert.equal(change?.currentText, 'Service fee GBP 6.00');
    assert.equal(change?.userCorrected, true);
    assert.match(change?.reason ?? '', /correction/i);
  });

  it('does not rewrite an ambiguous numeric date', () => {
    const previous = record({
      documentId: 'renewal',
      versionId: 'v1',
      text: 'Renewal',
      documentType: 'renewal',
      facts: [{ factType: 'date', valueText: 'Renewal date 03/04/2026' }],
    });
    const current = record({
      documentId: 'renewal',
      versionId: 'v2',
      text: 'Renewal',
      documentType: 'renewal',
      facts: [{ factType: 'date', valueText: 'Renewal date 2026-04-03' }],
    });
    const change = detectChanges(previous, current).changes[0];
    assert.equal(change?.kind, 'not-compared');
    assert.equal(change?.material, false);
  });
});

describe('opportunities and review deck', () => {
  it('suggests checks and does not assert a saving, entitlement, or fraud', () => {
    const previous = record({
      documentId: 'old',
      text: 'Invoice\nAccount NW-100\nBilling period March 2026',
      organisationName: 'Northwind Power',
      billingPeriod: '2026-03',
      facts: [
        { factType: 'price', valueText: 'Total GBP 40.00' },
        { factType: 'condition', valueText: 'A late fee applies only if the invoice is unpaid.' },
      ],
    });
    const current = record({
      documentId: 'new',
      text: 'Invoice\nAccount NW-100\nBilling period March 2026\nRenewal date 1 April 2027',
      organisationName: 'Northwind Power',
      billingPeriod: '2026-03',
      facts: [
        { factType: 'price', valueText: 'Total GBP 40.00' },
        { factType: 'date', valueText: 'Renewal date 1 April 2027' },
        { factType: 'condition', valueText: 'A late fee applies only if the invoice is unpaid after 14 days.' },
      ],
    });
    const report = detectChanges(previous, current);
    const actions = opportunities({ kind: 'possible-related', previous, current, report });
    const serialised = JSON.stringify(actions).toLowerCase();
    assert.equal(serialised.includes('saving'), false);
    assert.equal(serialised.includes('entitlement'), false);
    assert.equal(serialised.includes('fraud'), false);
    assert.ok(actions.some((action) => action.id === 'check-duplicate-charge'));
    assert.ok(actions.some((action) => action.id === 'check-renewal'));
    assert.ok(actions.some((action) => action.id === 'compare-terms'));

    const deck = reviewDeck(report, actions);
    assert.ok(deck.length > 0);
    assert.ok(deck.every((card) => card.evidence.length === 2 || card.id === 'change-actions'));
    const material = deck.find((card) => card.heading === 'Terms differ');
    assert.match(material?.evidence[0]?.detail ?? '', /unpaid/);
    assert.match(material?.evidence[1]?.detail ?? '', /14 days/);
  });

  it('withholds a duplicate-charge check when the amount is missing', () => {
    const previous = record({
      documentId: 'old',
      billingPeriod: '2026-03',
      text: 'Invoice\nBilling period March 2026',
      facts: [{ factType: 'obligation', valueText: 'You must pay the invoice.' }],
    });
    const current = record({
      documentId: 'new',
      billingPeriod: '2026-03',
      text: 'Invoice\nBilling period March 2026',
      facts: [{ factType: 'obligation', valueText: 'You must pay the invoice.' }],
    });
    const report = detectChanges(previous, current);
    const actions = opportunities({ kind: 'possible-related', previous, current, report });
    assert.equal(
      actions.some((action) => action.id === 'check-duplicate-charge'),
      false,
    );
  });
});
