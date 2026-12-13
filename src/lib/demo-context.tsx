import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BiltInfo, Campaign, PublicMember } from '../../shared/types';
import { ApiClientError, getCampaigns } from './api';

export interface DemoContextValue {
  campaigns: Campaign[];
  mine: Campaign[];
  member: PublicMember | null;
  bilt: BiltInfo | null;
  loading: boolean;
  error: string | null;
  refresh(): Promise<void>;
}

const DemoContext = createContext<DemoContextValue | null>(null);

function messageOf(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}

/** Loads api.getCampaigns() on mount; refresh() reloads. */
export function DemoProvider(props: { children: ReactNode }): JSX.Element {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [mine, setMine] = useState<Campaign[]>([]);
  const [member, setMember] = useState<PublicMember | null>(null);
  const [bilt, setBilt] = useState<BiltInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const data = await getCampaigns();
      if (id !== seq.current) return;
      setCampaigns(data.campaigns ?? []);
      setMine(data.mine ?? []);
      setMember(data.member ?? null);
      setBilt(data.bilt ?? null);
      setError(null);
    } catch (err) {
      if (id !== seq.current) return;
      setError(messageOf(err));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<DemoContextValue>(
    () => ({ campaigns, mine, member, bilt, loading, error, refresh }),
    [campaigns, mine, member, bilt, loading, error, refresh],
  );

  return <DemoContext.Provider value={value}>{props.children}</DemoContext.Provider>;
}

export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error('useDemo must be used inside <DemoProvider>');
  return ctx;
}
