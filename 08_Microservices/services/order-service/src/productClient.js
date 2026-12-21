import { HttpError, TransientError } from './errors.js';
import { createCircuitBreaker } from './circuitBreaker.js';

export function createProductClient({ baseUrl, internalKey, fetchImpl = fetch, timeoutMs = 2000, retries = 1, breaker = createCircuitBreaker() }) {
  async function post(path, body) {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-internal-key': internalKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs), // never wait forever
      });
    } catch {
      throw new TransientError(); // connection refused, DNS failure, timeout
    }

    const data = await response.json().catch(() => ({}));
    if (response.status === 400 || response.status === 409) {
      throw new HttpError(response.status, data.error?.message ?? 'Request rejected', data.error?.details); // a real answer, not a failure
    }
    if (!response.ok) throw new TransientError('Product service returned an error'); // 5xx, 401 (misconfigured key)
    return data;
  }

  const isTransient = (err) => err instanceof TransientError;

  async function call(path, body) {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await breaker.run(() => post(path, body), { isFailure: isTransient });
      } catch (err) {
        lastError = err;
        if (!isTransient(err)) throw err; // business errors and "circuit open" are not retried
      }
    }
    throw lastError;
  }

  return {
    reserve: (orderId, items) => call('/internal/reserve', { orderId, items }),
    release: (orderId) => call('/internal/release', { orderId }),
    breaker,
  };
}
