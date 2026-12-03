const API_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';

export async function api<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `API request failed (${response.status})`);
  }
  return response.json();
}

export const backendUrl = API_URL;
