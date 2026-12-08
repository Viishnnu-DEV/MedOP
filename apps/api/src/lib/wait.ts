export function wait(ahead: number, samples: number[], fallback: number) {
  const average = samples.length
    ? samples.reduce((s, n) => s + n, 0) / samples.length
    : fallback;
  const round = (factor: number) =>
    5 * Math.round((ahead * average * factor) / 5);
  return {
    ahead,
    range: ahead ? { min: round(0.7), max: round(1.4) } : null,
    confidence: samples.length < 5 ? 'low' : 'medium',
  };
}
