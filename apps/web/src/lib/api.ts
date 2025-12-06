import { getAuthHeaders } from './auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const api = {
  async get<T>(path: string): Promise<T> {
    const headers = getAuthHeaders();
    const url = `${API_URL}${path}`;
    
    try {
      const response = await fetch(url, {
        headers,
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { message: errorText || response.statusText };
        }
        
        if (response.status === 401) {
          // Handle unauthorized - clear token and redirect
          if (typeof window !== 'undefined') {
            localStorage.removeItem('mosaic_auth_token');
            window.location.href = '/';
          }
        }
        
        throw new Error(errorData.message || errorData.error?.message || `API error: ${response.statusText}`);
      }
      
      return response.json();
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Network error: ${String(error)}`);
    }
  },

  async post<T>(path: string, data?: unknown): Promise<T> {
    // Only include Content-Type header if we're sending a body
    const headers = getAuthHeaders(data !== undefined);
    
    const fetchOptions: RequestInit = {
      method: 'POST',
      headers,
    };
    
    // Only include body if data is provided
    if (data !== undefined) {
      fetchOptions.body = JSON.stringify(data);
    }
    
    const response = await fetch(`${API_URL}${path}`, fetchOptions);
    
    if (!response.ok) {
      const errorText = await response.text();
      let errorData;
      try {
        errorData = JSON.parse(errorText);
      } catch {
        errorData = { message: errorText || response.statusText };
      }
      
      if (response.status === 401) {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('mosaic_auth_token');
          window.location.href = '/';
        }
      }
      
      const errorMessage = errorData.message || errorData.error?.message || errorData.error || `API error: ${response.statusText}`;
      const error = new Error(errorMessage);
      (error as any).status = response.status;
      (error as any).data = errorData;
      throw error;
    }
    
    // Handle empty response
    const text = await response.text();
    if (!text) {
      return {} as T;
    }
    
    try {
      return JSON.parse(text);
    } catch {
      return text as T;
    }
  },

  async delete<T>(path: string): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!response.ok) {
      if (response.status === 401) {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('mosaic_auth_token');
          window.location.href = '/';
        }
      }
      throw new Error(`API error: ${response.statusText}`);
    }
    return response.json();
  },
};

