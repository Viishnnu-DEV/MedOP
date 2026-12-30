import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Role, TokenStatus } from '@medichain/shared';
export type User = {
  totpActive: boolean;
  id: string;
  role: Role;
  displayName: string;
  hospitalId: string | null;
};
export type Hospital = {
  id: string;
  name: string;
  address: string;
  isActive?: boolean;
};
export type Dept = {
  paused: boolean;
  bulletin: string | null;
  closedDays: number[];
  holidays: string[];
  supportEnabled: boolean;
  id: string;
  name: string;
  code: string;
  tokenIssuanceOpen: boolean;
  avgConsultMinutes?: number;
};
export type Token = {
  hospitalNumber?: string;
  arrived?: boolean;
  assistance?: boolean;
  note?: string;
  hold?: string;
  holdUntil?: string;
  receipt?: string;
  rated?: boolean;
  dependent?: string;
  hospital?: string;
  department?: string;
  serving?: string;
  paused?: boolean;
  bulletin?: string;
  id: string;
  sequence: number;
  tokenNumber: string;
  status: TokenStatus;
  departmentId: string;
  serviceDate: string;
  qrImage?: string;
  ahead?: number;
  range?: { min: number; max: number } | null;
  confidence?: string;
};
let refreshing: Promise<boolean> | undefined;
export async function api<T>(
  path: string,
  method = 'GET',
  data?: unknown,
  retry = true,
): Promise<T> {
  const r = await fetch('/api' + path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-MediChain-Request': '1' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (
    r.status === 401 &&
    retry &&
    !['/auth/login', '/auth/register', '/auth/refresh'].includes(path)
  ) {
    refreshing ??= api('/auth/refresh', 'POST', undefined, false)
      .then(
        () => true,
        () => false,
      )
      .finally(() => {
        refreshing = undefined;
      });
    if (await refreshing) return api(path, method, data, false);
  }
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw Error(e?.error?.message ?? 'Request failed. Try again.');
  }
  return r.status === 204 ? (undefined as T) : await r.json();
}
export function useRead<T>(path: string, enabled = true, live = false) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path),
    enabled,
    retry: false,
    refetchInterval: live ? 10000 : false,
  });
}
export function useWrite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      method = 'POST',
      data,
    }: {
      path: string;
      method?: string;
      data?: unknown;
    }) => api(path, method, data),
    onSuccess: () => qc.invalidateQueries(),
  });
}
export function useLive(tokenId?: string, departmentId?: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!tokenId && !departmentId) return;
    let disposed = false;
    let socket: { disconnect(): void } | undefined;
    void import('socket.io-client')
      .then(({ io }) => {
        if (disposed) return;
        // A same-origin polling GET can omit Origin, which the socket guard
        // requires. Start with the WebSocket handshake; REST polling backs it up.
        const s = (socket = io({
          withCredentials: true,
          transports: ['websocket'],
        }));
        s.on('connect', () =>
          s.emit(
            'join',
            tokenId
              ? { tokenId }
              : {
                  departmentId,
                  serviceDate: new Date().toISOString().slice(0, 10),
                },
          ),
        );
        const update = () => {
          void qc.invalidateQueries();
        };
        s.on('queue:update', update).on('token:update', update);
      })
      .catch(() => {
        /* Polling stays active when the transport cannot load. */
      });
    return () => {
      disposed = true;
      socket?.disconnect();
    };
  }, [qc, tokenId, departmentId]);
}
