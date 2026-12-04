/**
 * Client for the local FreeLLMAPI router.
 *
 * The router runs on the developer's machine (the FreeLLMAPI desktop app on
 * http://127.0.0.1:31415 by default) and exposes an OpenAI-compatible API.
 * The Vite dev server proxies `/llm/*` to it and attaches the unified key
 * server-side, so no credential ever reaches the browser.
 *
 * Dev-only by design: the proxy does not exist in a production build, so
 * `isLlmAvailable()` is false in production and the AI Lab route is never
 * registered.
 */

import type { LlmChatMessage, LlmChatResult, LlmModel } from '../../types/llm';

/** Path prefix handled by the Vite dev proxy. */
const LLM_BASE = '/llm';

export const isLlmAvailable = (): boolean => import.meta.env.DEV;

interface ModelListResponse {
  data?: LlmModel[];
}

interface ChatResponse {
  model?: string;
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  _routed_via?: { platform?: string; model?: string };
  error?: { message?: string };
}

/** Reads the router's error body, falling back to the status line. */
async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as ChatResponse;
    const message = body.error?.message;
    if (message) return message;
  } catch {
    // Not JSON — fall through to the status text.
  }
  return `Request failed (${response.status} ${response.statusText})`;
}

/**
 * Every model the router can serve right now. The `execution_status=ready`
 * filter keeps out models whose provider key is missing or whose free quota
 * is exhausted.
 */
export async function listModels(signal?: AbortSignal): Promise<LlmModel[]> {
  const response = await fetch(`${LLM_BASE}/models?execution_status=ready`, { signal });
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as ModelListResponse;
  return body.data ?? [];
}

/** One-shot chat completion. */
export async function chat(params: {
  model: string;
  messages: LlmChatMessage[];
  signal?: AbortSignal;
}): Promise<LlmChatResult> {
  const response = await fetch(`${LLM_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: params.model, messages: params.messages }),
    signal: params.signal,
  });

  if (!response.ok) {
    return {
      content: '',
      routedVia: null,
      model: params.model,
      usage: null,
      error: await readError(response),
    };
  }

  const body = (await response.json()) as ChatResponse;
  const routed = body._routed_via;
  return {
    content: body.choices?.[0]?.message?.content ?? '',
    routedVia: routed
      ? `${routed.platform}/${routed.model}`
      : response.headers.get('X-Routed-Via'),
    model: body.model ?? null,
    usage: body.usage ?? null,
    error: body.error?.message ?? null,
  };
}

/**
 * Streaming chat completion. `onDelta` receives each text fragment as it
 * arrives; the resolved value carries the routing metadata the router sent
 * alongside the stream.
 */
export async function chatStream(params: {
  model: string;
  messages: LlmChatMessage[];
  signal?: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<LlmChatResult> {
  const response = await fetch(`${LLM_BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: params.model, messages: params.messages, stream: true }),
    signal: params.signal,
  });

  if (!response.ok) {
    return {
      content: '',
      routedVia: null,
      model: params.model,
      usage: null,
      error: await readError(response),
    };
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const fallback = await chat(params);
    return fallback;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  // The router reports the serving provider in the `X-Routed-Via` header;
  // non-streaming replies repeat it in the body as `_routed_via`.
  let routedVia = response.headers.get('X-Routed-Via');
  let model: string | null = null;

  const handleChunk = (raw: string) => {
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const chunk = JSON.parse(data) as ChatResponse & {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const routed = chunk._routed_via;
        if (routed && !routedVia) routedVia = `${routed.platform}/${routed.model}`;
        if (chunk.model) model = chunk.model;
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) {
          content += delta;
          params.onDelta(delta);
        }
      } catch {
        // A partial frame — the next chunk completes it.
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) handleChunk(part);
  }
  if (buffer.trim()) handleChunk(buffer);

  return { content, routedVia, model, usage: null, error: null };
}
