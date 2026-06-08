export type ApiError = {
  status: number;
  message: string;
  detail?: unknown;
};

export function ok<T>(data: T): { success: true; data: T } {
  return { success: true, data };
}

export function fail(status: number, message: string, detail?: unknown) {
  return {
    success: false,
    error: { status, message, detail } satisfies ApiError,
  };
}

export function toMcpText(payload: ReturnType<typeof ok> | ReturnType<typeof fail>) {
  return { content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }] };
}
