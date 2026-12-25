const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export type ApiErrorBody = {
  error?: { message?: string };
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function fallbackMessage(status: number): string {
  if (status === 429) return "Too many requests. Wait a moment and try again.";
  if (status === 404) return "Not found.";
  if (status >= 500) return "The server ran into a problem. Please try again.";
  return "Something went wrong. Please try again.";
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new ApiError(
      "Could not reach the server. Check that the API is running.",
      0,
    );
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message = (data as ApiErrorBody | null)?.error?.message;
    throw new ApiError(
      message?.trim() ? message : fallbackMessage(response.status),
      response.status,
    );
  }

  if (data === null) {
    throw new ApiError("The server returned an unexpected response.", 0);
  }

  return data as T;
}
