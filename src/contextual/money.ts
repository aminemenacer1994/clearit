/** Decimal-safe money arithmetic (scale 4 internal, display trim). */

const SCALE = 4;

function normalizeAmount(raw: string): string {
  const cleaned = raw.replace(/,/g, '').replace(/[^\d.-]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.') {
    return '0';
  }
  const negative = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/^-/, '');
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const padded = `${fraction}0000`.slice(0, SCALE);
  const sign = negative && whole !== '0' ? '-' : '';
  return `${sign}${whole}.${padded}`;
}

function toScaled(raw: string): bigint {
  const norm = normalizeAmount(raw);
  const negative = norm.startsWith('-');
  const [whole, fraction] = norm.replace(/^-/, '').split('.');
  const scaled = BigInt(whole ?? '0') * BigInt(10 ** SCALE) + BigInt(fraction ?? '0');
  return negative ? -scaled : scaled;
}

function fromScaled(scaled: bigint): string {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const whole = abs / BigInt(10 ** SCALE);
  const fraction = (abs % BigInt(10 ** SCALE)).toString().padStart(SCALE, '0');
  const trimmed = fraction.replace(/0+$/, '');
  const body = trimmed.length ? `${whole}.${trimmed}` : `${whole}`;
  return negative && whole !== 0n ? `-${body}` : body;
}

export function moneyAdd(a: string, b: string): string {
  return fromScaled(toScaled(a) + toScaled(b));
}

export function moneyMul(a: string, b: string): string {
  const product = toScaled(a) * toScaled(b);
  return fromScaled(product / BigInt(10 ** SCALE));
}

export function moneyMulScalar(amount: string, count: number): string {
  if (!Number.isFinite(count) || count < 0) {
    return '0';
  }
  let total = '0';
  for (let index = 0; index < count; index += 1) {
    total = moneyAdd(total, amount);
  }
  return total;
}

export function prorateMonth(amount: string, daysInPeriod: number, daysInMonth: number): string {
  if (daysInMonth <= 0) {
    return '0';
  }
  const daily = moneyMul(amount, (1 / daysInMonth).toFixed(SCALE + 2));
  return moneyMulScalar(daily, daysInPeriod);
}

export function compareMoney(a: string, b: string): number {
  const diff = toScaled(a) - toScaled(b);
  if (diff > 0n) {
    return 1;
  }
  if (diff < 0n) {
    return -1;
  }
  return 0;
}