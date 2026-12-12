import { useCallback, useEffect, useState } from 'react';
import { fetchCameras, fetchEvents } from './api';
import { registerForPush, showLocalAlert } from './notifications';

/** Polls the backend for camera status (online, zone, person-in-zone, detection boxes). */
export function useCameras(enabled, version, intervalMs = 1000) {
  const [cameras, setCameras] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const load = async () => {
      try {
        const data = await fetchCameras();
        if (alive) {
          setCameras(data);
          setError(null);
        }
      } catch (e) {
        if (alive) setError(e.message);
      }
    };
    load();
    const timer = setInterval(load, intervalMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled, version, intervalMs]);

  const patchCamera = useCallback((id, patch) => {
    setCameras((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  return { cameras, error, patchCamera };
}

/**
 * Registers for push. If remote push isn't available (Expo Go on Android, simulator...),
 * falls back to polling /events and raising local notifications while the app is open.
 */
export function useAlerts(enabled, version) {
  const [status, setStatus] = useState({ mode: 'starting', message: 'Setting up notifications…' });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let timer = null;

    (async () => {
      let res;
      try {
        res = await registerForPush();
      } catch (e) {
        res = { ok: false, denied: false, reason: String(e?.message || e) };
      }
      if (cancelled) return;
      if (res.ok) {
        setStatus({ mode: 'push', message: res.reason });
        return;
      }
      setStatus({ mode: res.denied ? 'denied' : 'local', message: res.reason });
      if (res.denied) return;

      let lastId = null;
      const poll = async () => {
        try {
          const events = await fetchEvents(lastId ?? 0);
          if (lastId === null) {
            // first poll: remember where we are, don't replay old alerts
            lastId = events.reduce((m, e) => Math.max(m, e.id), 0);
            return;
          }
          for (const e of events) {
            lastId = Math.max(lastId, e.id);
            await showLocalAlert(e);
          }
        } catch {
          // server unreachable; the camera screen already shows that
        }
      };
      poll();
      timer = setInterval(poll, 3000);
    })();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [enabled, version]);

  return status;
}
