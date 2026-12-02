import { useEffect } from 'react';
import { apiRequest } from '@/lib/api';

export function usePresence(userId?: string | null, enabled = true): void {
  useEffect(() => {
    if (!userId) return;

    const sendPresence = (visible: boolean, keepalive = false) => {
      void apiRequest('/api/presence/heartbeat', {
        method: 'POST',
        body: JSON.stringify({ visible }),
        keepalive,
      }).catch(() => undefined);
    };

    const isVisible = () => enabled && document.visibilityState === 'visible';
    const sendCurrentPresence = () => sendPresence(isVisible());
    const handleVisibilityChange = () => sendCurrentPresence();
    const handlePageHide = () => sendPresence(false, true);
    const handlePageShow = () => sendCurrentPresence();

    sendCurrentPresence();
    const heartbeatTimer = setInterval(() => {
      if (isVisible()) sendPresence(true);
    }, 5_000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      sendPresence(false, true);
    };
  }, [enabled, userId]);
}
