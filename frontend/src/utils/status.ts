export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'critical';

export function statusToTone(status: string): BadgeTone {
  const s = (status || '').toUpperCase();
  if (
    [
      'EXCELLENT',
      'NORMAL',
      'PASSED',
      'PASS',
      'GREEN',
      'COMPLIANT',
      'ACTIVE',
      'RESOLVED',
      'FRESH',
      'COMPLETED',
    ].includes(s)
  ) {
    return 'success';
  }
  if (
    [
      'ATTENTION',
      'HIGH LOAD',
      'WARNING',
      'YELLOW',
      'NEEDS ATTENTION',
      'MEDIUM',
      'ACKNOWLEDGED',
      'STALE',
      'BELOW TARGET',
      'BELOW_TARGET',
      'IN PROGRESS',
      'IN_PROGRESS',
      'ASSIGNED',
    ].includes(s)
  ) {
    return 'warning';
  }
  if (
    [
      'CRITICAL',
      'HIGH',
      'VIOLATION',
      'RED',
      'NON-COMPLIANT',
      'FAIL',
      'VETOED',
      'ANOMALY',
      'OPEN',
      'NEW',
    ].includes(s)
  ) {
    return 'critical';
  }
  return 'neutral';
}
