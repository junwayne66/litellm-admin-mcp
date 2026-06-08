export class LiteLLMError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) {
    super(message);
    this.name = "LiteLLMError";
  }
}

export class LiteLLMClient {
  constructor(private baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async get(path: string, authorization: string, query?: Record<string, unknown>) {
    const url = new URL(`${this.baseUrl}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
    }
    return this.request(url.toString(), { method: "GET", authorization });
  }

  async post(path: string, authorization: string, body?: Record<string, unknown>) {
    return this.request(`${this.baseUrl}${path}`, {
      method: "POST",
      authorization,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  private async request(url: string, opts: { method: string; authorization: string; body?: string }) {
    const res = await fetch(url, {
      method: opts.method,
      headers: {
        Authorization: opts.authorization,
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        typeof data === "object" && data && "detail" in data
          ? String((data as { detail: unknown }).detail)
          : res.statusText;
      throw new LiteLLMError(res.status, message, data);
    }
    return data;
  }
}
