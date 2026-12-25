export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export class TransientError extends HttpError {
  constructor(message = 'Product service is unavailable') {
    super(503, message);
  }
}

export class CircuitOpenError extends HttpError {
  constructor() {
    super(503, 'Product service is temporarily unavailable, please retry shortly');
  }
}
