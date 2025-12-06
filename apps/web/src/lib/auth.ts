'use client';

const TOKEN_KEY = 'mosaic_auth_token';

export function setAuthToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem(TOKEN_KEY);
  }
  return null;
}

export function removeAuthToken() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getAuthHeaders(includeContentType: boolean = true): HeadersInit {
  const token = getAuthToken();
  const headers: HeadersInit = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  
  // Only include Content-Type if requested (for requests with body)
  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }
  
  return headers;
}

