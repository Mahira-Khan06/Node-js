import { CircuitOpenError } from './errors.js';

export function createCircuitBreaker({ failureThreshold = 3, resetMs = 10_000, now = Date.now } = {}) {
  let state = 'closed';
  let failures = 0;
  let openedAt = 0;
  let probing = false;

  const trip = () => { state = 'open'; openedAt = now(); failures = 0; };
  const succeed = () => { state = 'closed'; failures = 0; };

  return {
    get state() {
      return state === 'open' && now() - openedAt >= resetMs ? 'half-open' : state;
    },
    /** `isFailure(err)` decides which errors count (a "not enough stock" answer is NOT a sick service). */
    async run(fn, { isFailure = () => true } = {}) {
      if (state === 'open') {
        if (now() - openedAt < resetMs) throw new CircuitOpenError();
        state = 'half-open';
      }
      if (state === 'half-open') {
        if (probing) throw new CircuitOpenError(); // only ONE request may probe the service
        probing = true;
      }

      try {
        const result = await fn();
        succeed();
        return result;
      } catch (err) {
        if (isFailure(err)) {
          failures++;
          if (state === 'half-open' || failures >= failureThreshold) trip();
        } else {
          succeed();
        }
        throw err;
      } finally {
        probing = false;
      }
    },
  };
}
