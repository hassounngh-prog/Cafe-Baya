import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { FieldStatus } from '@astryxdesign/core/FieldStatus';
import { useToast } from '@astryxdesign/core/Toast';

export type Phase = 'idle' | 'loading' | 'success' | 'empty' | 'error';

export const toMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const notEmpty = <T,>(_data: T): boolean => false;

// Keeps stale data on refetch; the page shows a busy indicator instead of flicker.
export function useResource<T>(load: () => Promise<T>, isEmpty: (data: T) => boolean = notEmpty) {
  const [state, setState] = useState<{ phase: Phase; data: T | undefined; error: string; busy: boolean }>({
    phase: 'idle',
    data: undefined,
    error: '',
    busy: false,
  });
  const reload = useCallback(async () => {
    setState((previous) => ({
      ...previous,
      phase: previous.data === undefined ? 'loading' : previous.phase,
      error: '',
      busy: true,
    }));
    try {
      const data = await load();
      setState({ phase: isEmpty(data) ? 'empty' : 'success', data, error: '', busy: false });
    } catch (error) {
      setState((previous) => ({
        ...previous,
        phase: previous.data === undefined ? 'error' : previous.phase,
        error: toMessage(error),
        busy: false,
      }));
    }
  }, [load, isEmpty]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { ...state, reload };
}

export type ActionPhase = 'idle' | 'loading' | 'success' | 'error';

// Mutation phases are explicit; success/failure feedback is a Toast at the point of action.
export function useAction(successMessage: string) {
  const toast = useToast();
  const [phase, setPhase] = useState<ActionPhase>('idle');
  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setPhase('loading');
    try {
      await action();
      setPhase('success');
      toast({ body: successMessage });
      return true;
    } catch (error) {
      setPhase('error');
      toast({ body: toMessage(error), type: 'error', isAutoHide: true, autoHideDuration: 7000 });
      return false;
    }
  };
  return { phase, run };
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Banner
      status="error"
      role="alert"
      title="This page could not load"
      description={message}
      endContent={<Button label="Retry" variant="secondary" onClick={onRetry} />}
    />
  );
}

// Shown beside stale page content when a background refresh fails.
export function InlineLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Banner
      status="error"
      container="section"
      role="alert"
      title="Could not refresh"
      description={message}
      endContent={<Button label="Retry" variant="secondary" onClick={onRetry} />}
    />
  );
}

export function FieldError({ message }: { message?: string }) {
  return message ? <FieldStatus type="error" message={message} variant="detached" /> : null;
}

export function BusyNote({ children }: { children: ReactNode }) {
  return <span aria-busy="true">{children}</span>;
}
