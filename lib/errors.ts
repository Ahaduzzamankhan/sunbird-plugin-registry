/** Errors that are safe to translate into API responses and UI messages. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Record<string, string>;
  readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    headers: Record<string, string> = {},
    details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.headers = headers;
    this.details = details;
  }
}

export function badRequest(message: string, code = "invalid_request"): AppError {
  return new AppError(400, code, message);
}

export function validationFailed(message: string, code = "validation_failed", details?: unknown): AppError {
  return new AppError(422, code, message, {}, details);
}

export function unauthorized(message = "Sign in with GitHub to continue."): AppError {
  return new AppError(401, "unauthenticated", message);
}

export function forbidden(message = "You do not have access to this action."): AppError {
  return new AppError(403, "forbidden", message);
}

export function notFound(message = "Not found."): AppError {
  return new AppError(404, "not_found", message);
}

export function conflict(message: string, code = "conflict"): AppError {
  return new AppError(409, code, message);
}

export function rateLimited(retryAfter: number): AppError {
  return new AppError(429, "rate_limited", "Too many requests. Try again shortly.", {
    "Retry-After": String(retryAfter),
  });
}
