'use client';

import { useEffect, useRef } from 'react';

export interface NotificationItem {
  notificationId: string;
  SK: string;
  title: string;
  message: string;
  type: string;
  entityId?: string | null;
  read: boolean;
  createdAt: string;
}

export interface RealtimeEventPayload {
  eventType: string;
  notification?: NotificationItem;
  appointmentId?: string;
  status?: string;
  [key: string]: unknown;
}

interface UseRealtimeOptions {
  userId?: string;
  role?: string;
  onEvent: (event: RealtimeEventPayload) => void;
}

export function useRealtimeEvents({ userId, role, onEvent }: UseRealtimeOptions): void {
  const callbackRef = useRef(onEvent);
  callbackRef.current = onEvent;

  useEffect(() => {
    const wsBaseUrl = process.env.NEXT_PUBLIC_WS_URL;
    if (!wsBaseUrl || !userId) {
      return undefined;
    }

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const separator = wsBaseUrl.includes('?') ? '&' : '?';
      const url = `${wsBaseUrl}${separator}userId=${encodeURIComponent(userId)}&role=${encodeURIComponent(role || 'PATIENT')}`;

      try {
        socket = new WebSocket(url);
        socket.onmessage = (msgEvent) => {
          try {
            const parsed = JSON.parse(msgEvent.data) as RealtimeEventPayload;
            callbackRef.current(parsed);
          } catch {
            // Ignore malformed socket frames
          }
        };
        socket.onclose = () => {
          if (!unmounted) {
            reconnectTimer = setTimeout(connect, 5000);
          }
        };
      } catch {
        // Ignore offline WebSocket setup errors gracefully
      }
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && socket.readyState <= WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [userId, role]);
}
