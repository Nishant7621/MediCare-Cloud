'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { NotificationItem } from '@/hooks/useRealtimeEvents';

interface NotificationBellProps {
  incomingNotification?: NotificationItem | null;
}

export default function NotificationBell({ incomingNotification }: NotificationBellProps) {
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{
        data: { items: NotificationItem[]; unreadCount: number };
      }>('/api/v1/notifications?limit=15');
      setItems(res.data.items);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // Keep UI resilient if notification polling fails
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!incomingNotification) return;
    setItems((prev) => {
      if (prev.some((n) => n.notificationId === incomingNotification.notificationId)) {
        return prev;
      }
      return [incomingNotification, ...prev].slice(0, 20);
    });
    if (!incomingNotification.read) {
      setUnreadCount((count) => count + 1);
    }
  }, [incomingNotification]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  const handleMarkRead = async (sk: string) => {
    try {
      await apiRequest('/api/v1/notifications/read', {
        method: 'PATCH',
        body: JSON.stringify({ sk })
      });
      setItems((prev) =>
        prev.map((item) => (item.SK === sk ? { ...item, read: true } : item))
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch {
      // Ignore transient mark-read errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Notifications (${unreadCount} unread)`}
        onClick={() => setOpen((prev) => !prev)}
        className="relative rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-semibold text-slate-900">Notifications</span>
            <span className="text-xs text-slate-500">{unreadCount} unread</span>
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                No notifications yet.
              </p>
            ) : (
              items.map((item) => (
                <div
                  key={item.SK}
                  className={`flex items-start justify-between gap-2 px-4 py-3 text-xs ${
                    item.read ? 'bg-white' : 'bg-sky-50/60'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 text-slate-600">{item.message}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {item.createdAt.slice(0, 16).replace('T', ' ')}
                    </p>
                  </div>
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(item.SK)}
                      title="Mark as read"
                      aria-label={`Mark "${item.title}" as read`}
                      className="shrink-0 rounded border border-slate-200 bg-white p-1 text-teal-700 hover:bg-teal-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
