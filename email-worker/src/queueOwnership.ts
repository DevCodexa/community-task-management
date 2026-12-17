// General mail must have one authoritative consumer; fail closed by default.
export function generalQueueEnabled(value: string | undefined): boolean {
  return value === 'true';
}
