/** Minimal serverless HTTP types; runtime Vercel/Express obyektlari bilan mos. */
export interface VercelRequest {
  url?: string;
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined>;
  /** Express dinamik route qiymatlari; Vercel runtime'da odatda query ichida bo‘ladi. */
  params?: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
  /** Express tomonidan ishonchli proxy chegarasidan hisoblangan manzil. HTTP sarlavhasi emas. */
  ip?: string;
}

export interface VercelResponse {
  setHeader(name: string, value: string | string[]): void;
  status(code: number): VercelResponse;
  json(body: unknown): unknown;
  /** Ikkilik javob (rasm) uchun — Express'da mavjud. */
  end?(chunk: Buffer): unknown;
}
