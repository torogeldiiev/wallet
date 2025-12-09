export function getRandomShortHexId(): string {
  return Math.random().toString(36).substring(2, 9);
}

export function nanoToSec(nano: bigint): number {
  return Number(nano) / 1_000_000_000;
}
