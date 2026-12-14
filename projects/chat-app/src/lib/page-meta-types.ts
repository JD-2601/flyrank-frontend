/**
 * Types for the getPageMeta tool. Types only (no Node imports), so the browser bundle can
 * import them to render results without pulling server code into the client.
 */
export type PageMetaInput = { url: string };

export type PageMetaCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};

export type PageMetaResult = {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  title: string | null;
  description: string | null;
  canonical: string | null;
  lang: string | null;
  og: { title: string | null; description: string | null; image: string | null };
  checks: PageMetaCheck[];
  passed: number;
  total: number;
};
