import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';

const MARCH = {
  title: 'Northwind Power invoice March 2026',
  text: 'Invoice\nNorthwind Power\nAccount NW-100\nBilling period March 2026\nTotal GBP 40.00\nService fee GBP 5.00',
  period: '2026-03',
  total: 'Total GBP 40.00',
  fee: 'Service fee GBP 5.00',
};

const APRIL = {
  title: 'Northwind Power invoice April 2026',
  text: 'Invoice\nNorthwind Power\nAccount NW-100\nBilling period April 2026\nTotal GBP 55.00\nService fee GBP 8.00',
  period: '2026-04',
  total: 'Total GBP 55.00',
  fee: 'Service fee GBP 8.00',
};

export async function prepareSampleMatches(knowledge: PersonalKnowledge): Promise<void> {
  await storeSample(knowledge, MARCH);
  await storeSample(knowledge, APRIL);
  await knowledge.matching().sync();
}

async function storeSample(
  knowledge: PersonalKnowledge,
  sample: typeof MARCH,
): Promise<void> {
  const imported = await knowledge.importDocument({
    title: sample.title,
    extractedText: sample.text,
    isSynthetic: true,
    sourceLabel: 'Synthetic matching sample',
    facts: [
      { factType: 'price', valueText: sample.total },
      { factType: 'price', valueText: sample.fee },
    ],
  });
  if (!imported.duplicate) {
    await knowledge.linkOrganisation('Northwind Power', imported.documentId);
  }
  const version = (await knowledge.versionHistory(imported.documentId)).at(-1);
  if (!version) {
    return;
  }
  await knowledge.matching().rememberProfile(version.id, {
    documentType: 'invoice',
    accountReference: 'NW-100',
    billingPeriod: sample.period,
  });
}
