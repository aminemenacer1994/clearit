import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { crosscheck, hasComparableFields, kindLabel } from '@/crosscheck/compare';
import {
  BILL_DOC,
  CHARGE_DOC,
  CONTRACT_DOC,
  ESTIMATE_DOC,
  INVOICE_DOC,
  QUOTE_DOC,
  TERMS_NEW_DOC,
  TERMS_OLD_DOC,
} from '@/fixtures/crosscheckDocuments';
import type { SelectedRecord } from '@/crosscheck/types';
import { readVerifyTransport } from '@/verify/apiTransport';
import { closedVerifyGate } from '@/verify/gate';
import { redactQuery } from '@/verify/redactQuery';
import { requestVerification } from '@/verify/requestVerification';
import { safePublicHttpsUrl } from '@/verify/safeLink';
import type { VerificationResult, VerifyRequest } from '@/verify/types';

const WRONGDOING = /\b(fraud|wrongdoing|scam|theft|stolen|dishonest|crime)\b/i;

function record(fixture: { id: string; title: string; text: string }): SelectedRecord {
  return { id: fixture.id, title: fixture.title, text: fixture.text };
}

function finding(report: ReturnType<typeof crosscheck>, idPart: string) {
  return report.differences.find((difference) => difference.id.includes(idPart));
}

describe('crosscheck', () => {
  it('compares a quote with an invoice and keeps excerpts from those records', () => {
    const report = crosscheck([record(QUOTE_DOC), record(INVOICE_DOC)]);
    assert.equal(report.pairLabel, 'Quote versus invoice');
    const quantity = finding(report, 'quantity:kitchen tap:contradiction');
    assert.ok(quantity);
    assert.equal(quantity.kind, 'contradiction');
    assert.equal(quantity.material, true);
    assert.deepEqual(
      quantity.values.map((value) => value.display),
      ['1', '2'],
    );
    for (const value of quantity.values) {
      const source = value.recordId === QUOTE_DOC.id ? QUOTE_DOC.text : INVOICE_DOC.text;
      assert.ok(value.excerpt);
      assert.ok(source.includes(value.excerpt));
    }
    const fee = finding(report, 'fee:call out:missing');
    assert.equal(fee?.kind, 'missing');
    assert.equal(kindLabel(fee?.kind ?? 'missing'), 'Missing information');
    assert.equal(
      report.differences.some((difference) => difference.id === 'fee:call out:contradiction'),
      false,
    );
    assert.doesNotMatch(JSON.stringify(report), WRONGDOING);
  });

  it('separates a missing quantity from a price contradiction on an estimate and a final charge', () => {
    const report = crosscheck([record(ESTIMATE_DOC), record(CHARGE_DOC)]);
    assert.equal(report.pairLabel, 'Estimate versus final charge');
    const missingQty = finding(report, 'quantity:roof repair:missing');
    assert.equal(missingQty?.kind, 'missing');
    assert.match(missingQty?.reason ?? '', /missing information/i);
    const price = finding(report, 'price:roof repair:unit:contradiction');
    assert.equal(price?.kind, 'contradiction');
    assert.match(price?.reason ?? '', /estimate and a final charge/i);
    assert.equal(finding(report, 'fee:scaffold:contradiction'), undefined);
    assert.equal(finding(report, 'fee:scaffold:missing'), undefined);
  });

  it('compares a contract with a bill, including conditions and a fee that only one record states', () => {
    const report = crosscheck([record(CONTRACT_DOC), record(BILL_DOC)]);
    assert.equal(report.pairLabel, 'Contract versus bill');
    assert.equal(finding(report, 'condition:notice period:contradiction')?.kind, 'contradiction');
    assert.equal(finding(report, 'condition:parts cover:missing')?.kind, 'missing');
    assert.equal(finding(report, 'fee:late fee:missing')?.kind, 'missing');
    assert.equal(finding(report, 'date:renewal:contradiction'), undefined);
    assert.equal(finding(report, 'date:renewal:missing')?.kind, 'missing');
  });

  it('treats restated terms as old versus new and leaves an unchanged condition unlisted', () => {
    const report = crosscheck([record(TERMS_NEW_DOC), record(TERMS_OLD_DOC)]);
    assert.equal(report.pairLabel, 'Old versus new terms');
    assert.equal(report.records[0]?.title, TERMS_OLD_DOC.title);
    assert.equal(finding(report, 'condition:notice period:contradiction')?.kind, 'contradiction');
    assert.equal(finding(report, 'date:effective:contradiction')?.kind, 'contradiction');
    assert.equal(finding(report, 'condition:price hold'), undefined);
  });

  it('does not call ambiguous dates a contradiction', () => {
    const report = crosscheck([
      { id: 'a', title: 'Left', text: 'ROLE: quote\nDATE: Start | 03/04/2026\n' },
      { id: 'b', title: 'Right', text: 'ROLE: invoice\nDATE: Start | 04/03/2026\n' },
    ]);
    const dated = finding(report, 'date:start');
    assert.equal(dated?.kind, 'not-compared');
    assert.equal(dated?.material, false);
    assert.equal(
      report.differences.some((difference) => difference.kind === 'contradiction'),
      false,
    );
  });

  it('lists no material difference when the selected records match', () => {
    const copy = { ...QUOTE_DOC, id: 'fixture-cross-quote-copy', title: 'Kitchen quote copy' };
    const report = crosscheck([record(QUOTE_DOC), record(copy)]);
    assert.equal(
      report.differences.some((difference) => difference.material),
      false,
    );
  });

  it('does not treat unstructured prose as a match', () => {
    const report = crosscheck([
      { id: 'letter', title: 'Letter', text: 'Please pay £10 by Friday.' },
      { id: 'reply', title: 'Reply', text: 'The balance is £40 and the date has moved.' },
    ]);
    assert.equal(hasComparableFields(report.records), false);
    assert.equal(report.differences.length, 0);
  });

  it('compares three selected records without filling in a missing line', () => {
    const revision = {
      id: 'fixture-cross-revision',
      title: 'Kitchen revision',
      text: `ROLE: quote
ISSUED: 20 February 2026
ITEM: Kitchen tap | qty 2 | unit £85.00 | line £170.00 | condition: chrome finish
ITEM: Labour | qty 2 | unit £45.00 | line £90.00 | condition: weekday hours
ITEM: Disposal | qty 1 | unit £15.00 | line £15.00
FEE: Call-out | £25.00
DATE: Completion | 20 March 2026
CONDITION: Waste disposal included`,
    };
    const report = crosscheck([record(QUOTE_DOC), record(INVOICE_DOC), revision]);
    const disposal = finding(report, 'line-item:disposal:missing');
    assert.equal(disposal?.kind, 'missing');
    assert.equal(disposal?.values.filter((value) => value.display === null).length, 2);
    assert.equal(disposal?.values.find((value) => value.display !== null)?.recordId, revision.id);
  });
});

describe('verify gate', () => {
  const claim = 'United Kingdom standard VAT rate is 20%';
  const openGate = {
    enabled: true,
    providerValidated: true,
    securityValidated: true,
    evidenceQualityValidated: true,
  };

  it('does not build a transport from public environment variables', () => {
    const previousUrl = process.env.EXPO_PUBLIC_CLEARIT_API_URL;
    const previousToken = process.env.EXPO_PUBLIC_CLEARIT_API_TOKEN;
    process.env.EXPO_PUBLIC_CLEARIT_API_URL = 'https://api.example.test';
    process.env.EXPO_PUBLIC_CLEARIT_API_TOKEN = 'cit_compiled_into_the_binary';
    try {
      assert.equal(readVerifyTransport(), undefined);
    } finally {
      if (previousUrl === undefined) {
        delete process.env.EXPO_PUBLIC_CLEARIT_API_URL;
      } else {
        process.env.EXPO_PUBLIC_CLEARIT_API_URL = previousUrl;
      }
      if (previousToken === undefined) {
        delete process.env.EXPO_PUBLIC_CLEARIT_API_TOKEN;
      } else {
        process.env.EXPO_PUBLIC_CLEARIT_API_TOKEN = previousToken;
      }
    }
  });

  it('stays unable to verify while the feature flag is closed and sends nothing', async () => {
    let called = false;
    const result = await requestVerification(
      { claim, consent: true, documentText: 'Account 12345678 secret invoice' },
      {
        gate: closedVerifyGate,
        transport: () => {
          called = true;
          return Promise.reject(new Error('should not send'));
        },
      },
    );
    assert.equal(called, false);
    assert.equal(result.status, 'unable_to_verify');
    assert.equal(result.sources.length, 0);
    assert.equal(result.retryable, false);
    assert.match(result.uncertainty, /stays off/i);
    assert.doesNotMatch(result.uncertainty, /12345678/);
  });

  it('rejects a pasted document and private references before consent can send them', () => {
    assert.equal(redactQuery('Account 12345678\nInvoice total £84.50').ok, false);
    assert.equal(redactQuery('policy number AB12 is public').ok, false);
    assert.equal(redactQuery(claim).ok, true);
  });

  it('sends only the redacted claim after consent', async () => {
    const seen: VerifyRequest[] = [];
    await requestVerification(
      { claim: `  ${claim}  `, consent: true, documentText: QUOTE_DOC.text },
      {
        gate: openGate,
        transport: (payload) => {
          seen.push(payload);
          return Promise.resolve(unableResult());
        },
      },
    );
    assert.equal(seen.length, 1);
    assert.deepEqual(Object.keys(seen[0] ?? {}).sort(), ['claim', 'consent']);
    assert.equal(seen[0]?.claim, claim);
    assert.doesNotMatch(JSON.stringify(seen[0]), /Kitchen tap|ROLE:/);
  });

  it('does not treat an empty or unsafe source list as support', async () => {
    const empty = await requestVerification(
      { claim, consent: true },
      {
        gate: openGate,
        transport: async () => ({ ...unableResult(), status: 'supported', sources: [] }),
      },
    );
    assert.equal(empty.status, 'unable_to_verify');
    assert.equal(empty.sources.length, 0);

    const unsafe = await requestVerification(
      { claim, consent: true },
      {
        gate: openGate,
        transport: async () => ({
          ...unableResult(),
          status: 'supported',
          sources: [
            source('http://127.0.0.1/secret', 'supports'),
            source('https://www.gov.uk/vat-rates', 'supports'),
          ],
        }),
      },
    );
    assert.equal(unsafe.status, 'unable_to_verify');
    assert.doesNotMatch(JSON.stringify(unsafe), /127\.0\.0\.1/);
  });

  it('keeps conflicting, outdated, missing, and failed retrieval results', async () => {
    const conflicting = await requestVerification(
      { claim, consent: true },
      {
        gate: openGate,
        transport: async () => ({
          ...unableResult(),
          status: 'conflicting',
          statusLabel: 'Conflicting evidence',
          retrievedAt: '2026-12-03',
          uncertainty: 'Retrieved sources do not agree.',
          sources: [
            source('https://www.gov.uk/vat-rates', 'supports'),
            source('https://www.oecd.org/tax/vat', 'conflicts'),
          ],
        }),
      },
    );
    assert.equal(conflicting.status, 'conflicting');
    assert.equal(conflicting.sources.length, 2);
    assert.equal(conflicting.sources[0]?.url, 'https://www.gov.uk/vat-rates');

    const outdated = await requestVerification(
      { claim, consent: true },
      {
        gate: openGate,
        transport: async () => ({
          ...unableResult(),
          status: 'insufficient',
          uncertainty: 'The source is outside the evidence window.',
          sources: [{ ...source('https://www.gov.uk/vat-rates', 'insufficient'), outdated: true, publishedAt: '2020-01-01' }],
        }),
      },
    );
    assert.equal(outdated.status, 'insufficient');
    assert.equal(outdated.sources[0]?.outdated, true);
    assert.equal(outdated.sources[0]?.publishedAt, '2020-01-01');

    const missing = await requestVerification(
      { claim, consent: true },
      {
        gate: openGate,
        transport: async () => ({
          ...unableResult(),
          status: 'insufficient',
          uncertainty: 'The retrieved page does not state the figure.',
          sources: [{ ...source('https://www.gov.uk/vat-rates', 'insufficient'), evidence: '' }],
        }),
      },
    );
    assert.equal(missing.status, 'insufficient');

    const failed = await requestVerification(
      { claim, consent: true },
      { gate: openGate, transport: async () => Promise.reject(new Error('timeout')) },
    );
    assert.equal(failed.status, 'unable_to_verify');
    assert.equal(failed.retryable, true);
    assert.equal(failed.sources.length, 0);
  });

  it('refuses private and non-https links', () => {
    assert.equal(safePublicHttpsUrl('https://www.gov.uk/vat-rates'), true);
    assert.equal(safePublicHttpsUrl('http://127.0.0.1/latest'), false);
    assert.equal(safePublicHttpsUrl('https://169.254.169.254/latest'), false);
    assert.equal(safePublicHttpsUrl('https://10.1.1.1/vat'), false);
    assert.equal(safePublicHttpsUrl('javascript:alert(1)'), false);
    assert.equal(safePublicHttpsUrl('https://printer.local/vat'), false);
    assert.equal(safePublicHttpsUrl('https://user:pass@www.gov.uk/vat'), false);
    assert.equal(safePublicHttpsUrl('https://fda.example/vat'), true);
  });
});

function unableResult(): VerificationResult {
  return {
    status: 'unable_to_verify',
    statusLabel: 'Unable to verify',
    claim: 'United Kingdom standard VAT rate is 20%',
    retrievedAt: null,
    retryable: false,
    uncertainty: 'Unable to verify',
    sources: [],
    discarded: 0,
  };
}

function source(url: string, stance: VerificationResult['sources'][number]['stance']): VerificationResult['sources'][number] {
  return {
    url,
    title: 'VAT rates',
    publishedAt: '2026-11-01',
    updatedAt: '2026-11-01',
    retrievedAt: '2026-12-03',
    evidence: 'The standard VAT rate in the United Kingdom is 20%.',
    stance,
    outdated: false,
    note: '',
  };
}
