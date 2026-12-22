/** An expected problem. Its message is safe to show to the user; keep it under 200 characters. */
export class AppError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AppError';
  }
}
