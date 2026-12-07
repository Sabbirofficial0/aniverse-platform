export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 500, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: Record<string, unknown>) =>
  new ApiError("BAD_REQUEST", message, 400, details);

export const notFound = (message = "Resource not found") =>
  new ApiError("NOT_FOUND", message, 404);

export const upstream = (provider: string, message: string) =>
  new ApiError("UPSTREAM_ERROR", `${provider}: ${message}`, 502, { provider });

export const unauthorizedSource = (host: string) =>
  new ApiError("SOURCE_NOT_AUTHORIZED", `Source host "${host}" is not an authorized provider`, 422, { host });

export interface Envelope<T> {
  data: T | null;
  meta: Record<string, unknown>;
  error: { code: string; message: string; details?: Record<string, unknown> } | null;
}

export function success<T>(data: T, requestId: string, meta: Record<string, unknown> = {}): Envelope<T> {
  return { data, meta: { requestId, ...meta }, error: null };
}

export function failure(
  error: ApiError,
  requestId: string,
): Envelope<never> {
  return {
    data: null,
    meta: { requestId },
    error: { code: error.code, message: error.message, details: error.details },
  };
}
