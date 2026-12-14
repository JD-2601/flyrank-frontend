import type { UIDataTypes, UIMessage } from "ai";
import type { PageMetaInput, PageMetaResult } from "./page-meta-types";

/** Typed tool parts: gives `tool-getPageMeta` parts a typed input and output in the UI. */
export type ChatTools = {
  getPageMeta: { input: PageMetaInput; output: PageMetaResult };
};

export type AppMessage = UIMessage<unknown, UIDataTypes, ChatTools>;
