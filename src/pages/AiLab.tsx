/**
 * AI Lab — a dev-only playground for the local FreeLLMAPI router.
 *
 * The router aggregates free model tiers from several providers behind one
 * OpenAI-compatible endpoint on the developer's machine. This page lets you
 * pick any model the router can serve right now, compare several answers side
 * by side, and see which provider actually served each reply.
 *
 * Dev-only: the route is registered behind `import.meta.env.DEV` in App.tsx
 * and the Vite proxy that reaches the router does not exist in a production
 * build.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Sparkles, Square, Play, Cpu, Search, GitCompareArrows } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  FormField,
  GlassCard,
  Input,
  SegmentedControl,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';
import { chatStream, listModels } from '../lib/llm/client';
import { listStagger, riseIn } from '../lib/motion';
import type { LlmModel } from '../types/llm';
import styles from './AiLab.module.css';

/** Router-level entries — not catalog models, but valid `model` values. */
const ROUTER_STRATEGIES = [
  { id: 'auto', name: 'Auto — the router picks the best available model' },
  { id: 'auto:fast', name: 'Auto: fast — favour throughput' },
  { id: 'auto:smart', name: 'Auto: smart — favour intelligence' },
  { id: 'auto:reliable', name: 'Auto: reliable — favour success rate' },
  { id: 'auto:balanced', name: 'Auto: balanced — the default blend' },
  { id: 'fusion', name: 'Fusion — several models answer, a judge synthesises' },
];

const MAX_COMPARE = 4;

interface Run {
  id: string;
  model: string;
  label: string;
  content: string;
  routedVia: string | null;
  error: string | null;
  elapsedMs: number | null;
  status: 'streaming' | 'done' | 'error';
}

const DEFAULT_PROMPT = 'Summarise the fall of Rome in three sentences.';

export const AiLab: React.FC = () => {
  const reduced = useReducedMotion();
  const { show: showToast } = useToast();

  const [models, setModels] = useState<LlmModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'single' | 'compare'>('single');
  const [selected, setSelected] = useState('auto');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);

  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  /* ─── Model catalog ─────────────────────────────────────────────── */

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    listModels(controller.signal)
      .then((list) => {
        if (cancelled) return;
        setModels(list);
        setModelsError(null);
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return;
        setModelsError(
          err instanceof Error
            ? err.message
            : 'Could not reach the router. Is the FreeLLMAPI desktop app running?',
        );
      })
      .finally(() => {
        if (!cancelled) setModelsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  /** Catalog models without the router entries, which are listed separately. */
  const catalogModels = useMemo(
    () => models.filter((model) => !ROUTER_STRATEGIES.some((strategy) => strategy.id === model.id)),
    [models],
  );

  const labelFor = useCallback(
    (id: string) => {
      const strategy = ROUTER_STRATEGIES.find((item) => item.id === id);
      if (strategy) return strategy.name;
      const model = models.find((item) => item.id === id);
      return model?.name ?? id;
    },
    [models],
  );

  const filteredModels = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return catalogModels;
    return catalogModels.filter(
      (model) =>
        model.id.toLowerCase().includes(needle) || model.name.toLowerCase().includes(needle),
    );
  }, [catalogModels, query]);

  /* ─── Running ───────────────────────────────────────────────────── */

  const updateRun = useCallback((id: string, patch: Partial<Run>) => {
    setRuns((current) =>
      current.map((run) => (run.id === id ? { ...run, ...patch } : run)),
    );
  }, []);

  const runOne = useCallback(
    async (modelId: string, runId: string, controller: AbortController) => {
      const startedAt = performance.now();
      try {
        const result = await chatStream({
          model: modelId,
          messages: [{ role: 'user', content: prompt }],
          signal: controller.signal,
          onDelta: (text) => {
            setRuns((current) =>
              current.map((run) =>
                run.id === runId ? { ...run, content: run.content + text } : run,
              ),
            );
          },
        });
        const elapsedMs = Math.round(performance.now() - startedAt);
        updateRun(runId, {
          content: result.content,
          routedVia: result.routedVia,
          error: result.error,
          elapsedMs,
          status: result.error ? 'error' : 'done',
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        const elapsedMs = Math.round(performance.now() - startedAt);
        updateRun(runId, {
          error: err instanceof Error ? err.message : 'Request failed.',
          elapsedMs,
          status: 'error',
        });
      }
    },
    [prompt, updateRun],
  );

  const handleSend = useCallback(async () => {
    const text = prompt.trim();
    if (!text) {
      showToast({ title: 'Prompt is empty', description: 'Type something to send.', variant: 'warning' });
      return;
    }

    const targets =
      mode === 'compare'
        ? compareIds
        : [selected];
    if (targets.length === 0) {
      showToast({
        title: 'Pick a model',
        description: mode === 'compare' ? 'Select at least one model to compare.' : undefined,
        variant: 'warning',
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);

    const stamp = Date.now();
    const nextRuns: Run[] = targets.map((modelId, index) => ({
      id: `${stamp}-${index}`,
      model: modelId,
      label: labelFor(modelId),
      content: '',
      routedVia: null,
      error: null,
      elapsedMs: null,
      status: 'streaming',
    }));
    setRuns(nextRuns);

    try {
      await Promise.all(nextRuns.map((run) => runOne(run.model, run.id, controller)));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }, [compareIds, labelFor, mode, prompt, runOne, selected, showToast]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  }, []);

  const toggleCompare = useCallback((modelId: string) => {
    setCompareIds((current) => {
      if (current.includes(modelId)) return current.filter((id) => id !== modelId);
      if (current.length >= MAX_COMPARE) return current;
      return [...current, modelId];
    });
  }, []);

  /* ─── Render ────────────────────────────────────────────────────── */

  const routerOnline = modelsLoading || !modelsError;

  return (
    <motion.div
      className={styles.page}
      initial="hidden"
      animate="visible"
      variants={reduced ? undefined : riseIn()}
    >
      <header className={styles.header}>
        <div className={styles.headingGroup}>
          <h1 className={styles.title}>AI Lab</h1>
          <p className={styles.subtitle}>
            Free models from the FreeLLMAPI router running on this machine. Nothing leaves your
            laptop.
          </p>
        </div>
        <Badge variant={routerOnline ? 'success' : 'danger'} dot>
          {modelsLoading
            ? 'Connecting'
            : modelsError
              ? 'Router offline'
              : `${models.length} models ready`}
        </Badge>
      </header>

      <div className={styles.layout}>
        {/* ─── Controls ─── */}
        <GlassCard className={styles.controls} padding={0}>
          <div className={styles.controlsInner}>
            <div className={styles.modeRow}>
              <SegmentedControl
                aria-label="Run mode"
                size="sm"
                value={mode}
                onChange={(value) => setMode(value as 'single' | 'compare')}
                options={[
                  { value: 'single', label: 'Single', icon: <Cpu size={14} strokeWidth={1.75} /> },
                  {
                    value: 'compare',
                    label: 'Compare',
                    icon: <GitCompareArrows size={14} strokeWidth={1.75} />,
                  },
                ]}
              />
            </div>

            {mode === 'single' ? (
              <FormField label="Model" hint="Router strategies pick a model for you.">
                <Select value={selected} onChange={(e) => setSelected(e.target.value)}>
                  <optgroup label="Router strategies">
                    {ROUTER_STRATEGIES.map((strategy) => (
                      <option key={strategy.id} value={strategy.id}>
                        {strategy.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Models">
                    {catalogModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}
                      </option>
                    ))}
                  </optgroup>
                </Select>
              </FormField>
            ) : (
              <div className={styles.compareBox}>
                <FormField
                  label={`Compare models (${compareIds.length}/${MAX_COMPARE})`}
                  hint="Runs every selected model in parallel."
                >
                  <div className={styles.searchRow}>
                    <Search size={15} strokeWidth={1.75} aria-hidden="true" />
                    <Input
                      placeholder="Filter models"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      aria-label="Filter models"
                    />
                  </div>
                </FormField>
                <div className={styles.modelList}>
                  {modelsLoading &&
                    Array.from({ length: 5 }).map((_, index) => (
                      <Skeleton key={index} height={36} radius={10} />
                    ))}
                  {!modelsLoading &&
                    filteredModels.map((model) => {
                      const isSelected = compareIds.includes(model.id);
                      const full = compareIds.length >= MAX_COMPARE && !isSelected;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          className={styles.modelRow}
                          aria-pressed={isSelected}
                          disabled={full}
                          onClick={() => toggleCompare(model.id)}
                        >
                          <span className={styles.modelName}>{model.name}</span>
                          <span className={styles.modelId}>{model.id}</span>
                        </button>
                      );
                    })}
                  {!modelsLoading && filteredModels.length === 0 && (
                    <p className={styles.noModels}>No model matches “{query}”.</p>
                  )}
                </div>
              </div>
            )}

            <FormField label="Prompt">
              <Textarea
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask something…"
              />
            </FormField>

            <div className={styles.actions}>
              {busy ? (
                <Button variant="secondary" fullWidth onClick={handleStop} iconLeft={<Square size={14} strokeWidth={1.75} />}>
                  Stop
                </Button>
              ) : (
                <Button
                  variant="primary"
                  fullWidth
                  onClick={handleSend}
                  iconLeft={<Play size={14} strokeWidth={1.75} />}
                >
                  Send
                </Button>
              )}
              <Button
                variant="plain"
                fullWidth
                onClick={() => {
                  setRuns([]);
                  setPrompt(DEFAULT_PROMPT);
                }}
              >
                Clear
              </Button>
            </div>
          </div>
        </GlassCard>

        {/* ─── Results ─── */}
        <section className={styles.results} aria-label="Results" aria-live="polite">
          {modelsError && (
            <GlassCard className={styles.errorCard} variant="elevated" padding={20}>
              <h2 className={styles.errorTitle}>Router unreachable</h2>
              <p className={styles.errorText}>{modelsError}</p>
              <p className={styles.errorHint}>
                Start the FreeLLMAPI desktop app, then reload. The dev server proxies /llm to
                http://127.0.0.1:31415.
              </p>
            </GlassCard>
          )}

          {!modelsError && runs.length === 0 && (
            <GlassCard className={styles.emptyCard} padding={0}>
              <EmptyState
                icon={<Sparkles size={28} strokeWidth={1.75} />}
                title="Nothing sent yet"
                description="Pick a model, write a prompt, and send. Every answer shows which free provider served it."
              />
            </GlassCard>
          )}

          {runs.length > 0 && (
            <motion.div
              className={styles.runGrid}
              variants={listStagger().parent}
              initial="hidden"
              animate="visible"
              key={runs[0]?.id}
            >
              {runs.map((run) => (
                <motion.article key={run.id} className={styles.run} variants={listStagger().child}>
                  <GlassCard className={styles.runCard} variant="elevated" padding={0}>
                    <div className={styles.runHeader}>
                      <div className={styles.runTitleGroup}>
                        <h3 className={styles.runTitle}>{run.label}</h3>
                        <code className={styles.runModel}>{run.model}</code>
                      </div>
                      <div className={styles.runMeta}>
                        {run.routedVia && (
                          <Badge variant="accent" size="sm">
                            {run.routedVia}
                          </Badge>
                        )}
                        {run.elapsedMs != null && (
                          <span className={styles.runElapsed}>{(run.elapsedMs / 1000).toFixed(1)}s</span>
                        )}
                      </div>
                    </div>

                    {run.error ? (
                      <p className={styles.runError} role="alert">
                        {run.error}
                      </p>
                    ) : (
                      <div className={styles.runBody}>
                        {run.content ? (
                          <p className={styles.runText}>{run.content}</p>
                        ) : (
                          <Skeleton height={14} />
                        )}
                      </div>
                    )}
                  </GlassCard>
                </motion.article>
              ))}
            </motion.div>
          )}
        </section>
      </div>
    </motion.div>
  );
};

export default AiLab;
