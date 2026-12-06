'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';

interface AuditLogItem {
  logId: string;
  timestamp: string;
  actorId: string;
  actorRole: string;
  actorEmail?: string;
  action: string;
  targetEntityType?: string;
  entityId: string;
}

export default function AuditLogTable({ refreshTrigger = 0 }: { refreshTrigger?: number }) {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(
    async (cursor: string | null = null) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: '15' });
        if (dateFilter) params.set('date', dateFilter);
        if (actorFilter.trim()) params.set('actorId', actorFilter.trim());
        if (cursor) params.set('cursor', cursor);

        const res = await apiRequest<{
          data: { items: AuditLogItem[]; nextCursor: string | null };
        }>(`/api/v1/admin/audit-logs?${params.toString()}`);

        setItems(res.data.items);
        setNextCursor(res.data.nextCursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load audit logs');
      } finally {
        setLoading(false);
      }
    },
    [dateFilter, actorFilter]
  );

  useEffect(() => {
    fetchLogs(null);
  }, [fetchLogs, refreshTrigger]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <ShieldAlert className="h-5 w-5 text-indigo-700" /> Immutable DynamoDB Audit Logs
        </h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="date"
            aria-label="Filter audit logs by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
          />
          <input
            type="text"
            aria-label="Filter audit logs by actor ID"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            placeholder="Filter by actorId..."
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-600 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Entity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-500">
                  Loading audit logs...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-500">
                  No audit trail entries match your filter.
                </td>
              </tr>
            ) : (
              items.map((log) => (
                <tr key={log.logId}>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {log.timestamp.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800">
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-700">
                    {log.actorRole} • {log.actorEmail || log.actorId}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {log.targetEntityType || 'ENTITY'} • {log.entityId}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => fetchLogs(null)}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          Reset to Latest
        </button>
        {nextCursor && (
          <button
            type="button"
            onClick={() => fetchLogs(nextCursor)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Next Page <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </section>
  );
}
