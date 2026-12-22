/** Simulated network latency for mock mode, so loading states are visible. */
export function delay(ms = 450) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
