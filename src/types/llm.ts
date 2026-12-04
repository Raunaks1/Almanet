/**
 * Shapes returned by the local FreeLLMAPI router.
 *
 * The router speaks the OpenAI-compatible wire format, so these mirror the
 * OpenAI schema with the Almanet-specific bits kept separate.
 */

export interface LlmModel {
  /** Model id sent to the router, e.g. `auto`, `gemini-3.5-flash`. */
  id: string;
  /** Human-readable name from the catalog. */
  name: string;
  /** Context window in tokens, when the catalog knows it. */
  context_window?: number;
  /** `ready` models can serve a request right now. */
  execution_status?: string;
}

export interface LlmChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export interface LlmChatResult {
  /** Assistant text. Empty when the request failed. */
  content: string;
  /** `platform/model` of the provider that actually served the request. */
  routedVia: string | null;
  /** Model id the router reports back. */
  model: string | null;
  usage: LlmUsage | null;
  /** Human-readable failure, when the router or a provider rejected the call. */
  error: string | null;
}
