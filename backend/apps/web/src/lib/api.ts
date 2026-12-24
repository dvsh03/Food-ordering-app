import type { ApiErrorPayload } from '@food-platform/shared';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  bearerToken?: string | null;
  deviceToken?: string | null;
  overrideToken?: string | null;
  guestToken?: string | null;
}

/**
 * Shared typed HTTP client for apps/api.
 * Automatically parses { error: { code, message, details } } payloads.
 */
export async function apiRequest<TResponse>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<TResponse> {
  const {
    body,
    bearerToken,
    deviceToken,
    overrideToken,
    guestToken,
    headers: customHeaders,
    ...rest
  } = options;

  const headers = new Headers(customHeaders);
  if (body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (bearerToken) headers.set('Authorization', `Bearer ${bearerToken}`);
  if (deviceToken) headers.set('X-Device-Token', deviceToken);
  if (overrideToken) headers.set('X-Override-Token', overrideToken);
  if (guestToken) headers.set('X-Guest-Token', guestToken);

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...rest,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errPayload = parsed as ApiErrorPayload | null;
    const code = errPayload?.error?.code ?? 'REQUEST_FAILED';
    const message =
      errPayload?.error?.message ??
      `Request failed with status ${response.status}`;
    throw new ApiClientError(
      response.status,
      code,
      message,
      errPayload?.error?.details
    );
  }

  return parsed as TResponse;
}
