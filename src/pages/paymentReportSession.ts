/** Tracks report requests so a response cannot restore data after sign-out or expiry. */
export function createPaymentReportSession() {
  let generation = 0;
  return {
    begin() {
      return generation;
    },
    invalidate() {
      generation += 1;
    },
    isCurrent(requestGeneration: number) {
      return requestGeneration === generation;
    },
  };
}
