export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ||
  'http://localhost:4000';

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  guestToken?: string | null;
  headers?: Record<string, string>;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { method = 'GET', body, guestToken, headers = {} } = options;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  if (guestToken) {
    requestHeaders['X-Guest-Token'] = guestToken;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const errObj =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? (parsed as ApiErrorEnvelope).error
        : undefined;
    throw new ApiClientError(
      response.status,
      errObj?.code || `HTTP_${response.status}`,
      errObj?.message || `Request failed with status ${response.status}`,
      errObj?.details
    );
  }

  return parsed as T;
}

/**
 * Extracts a table QR token from either a full restaurant URL (`/t/<token>`)
 * or a raw token string pasted manually.
 */
export function extractQrToken(rawValue: string): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const pathMatch = trimmed.match(/\/t\/([a-zA-Z0-9_-]+)/);
  if (pathMatch?.[1]) {
    return pathMatch[1];
  }

  try {
    const url = new URL(trimmed);
    const paramToken = url.searchParams.get('token');
    if (paramToken && /^[a-zA-Z0-9_-]{4,64}$/.test(paramToken)) {
      return paramToken;
    }
  } catch {
    // Not a URL; inspect raw token below
  }

  if (/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}
