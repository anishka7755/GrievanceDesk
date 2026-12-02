/**
 * Structured application error mapped to JSON { error, reason } responses.
 */
export class AppError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} error
   * @param {string} reason
   */
  constructor(statusCode, error, reason) {
    super(reason);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.error = error;
    this.reason = reason;
  }
}
