import { useEffect, useRef } from "react";
import { API_ENDPOINTS } from "@/lib/api";

type LiveEvent = "channels" | "videos";
type Listener = () => void;

// Una sola connessione SSE condivisa da tutti i componenti della pagina
const listeners = new Map<LiveEvent, Set<Listener>>();
let source: EventSource | null = null;
let hadError = false;

function emit(event: LiveEvent) {
  listeners.get(event)?.forEach((fn) => fn());
}

function emitAll() {
  listeners.forEach((set) => set.forEach((fn) => fn()));
}

function connect() {
  if (source || typeof window === "undefined" || !("EventSource" in window)) return;
  source = new EventSource(API_ENDPOINTS.liveStream);
  source.addEventListener("channels", () => emit("channels"));
  source.addEventListener("videos", () => emit("videos"));
  // Dopo una riconnessione ricarico tutto: potrei aver perso degli eventi
  source.addEventListener("ready", () => {
    if (hadError) emitAll();
    hadError = false;
  });
  source.onerror = () => {
    hadError = true;
  };
}

// Rete di sicurezza: ricontrollo periodico (la richiesta legge la cache del server, non YouTube),
// più frequente se lo stream non è connesso
const SAFETY_REFRESH_MS = 60_000;
const OFFLINE_REFRESH_MS = 20_000;
let safetyTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSafetyRefresh() {
  if (safetyTimer) return;
  const connected = source?.readyState === EventSource.OPEN;
  safetyTimer = setTimeout(() => {
    safetyTimer = null;
    if (document.visibilityState === "visible") emitAll();
    if (listeners.size && [...listeners.values()].some((s) => s.size)) scheduleSafetyRefresh();
  }, connected ? SAFETY_REFRESH_MS : OFFLINE_REFRESH_MS);
}

function disconnectIfIdle() {
  const total = [...listeners.values()].reduce((n, s) => n + s.size, 0);
  if (total === 0) {
    source?.close();
    source = null;
    if (safetyTimer) clearTimeout(safetyTimer);
    safetyTimer = null;
  }
}

/**
 * Richiama `onUpdate` quando il server segnala nuovi contenuti (es. un nuovo video su YouTube)
 * e quando la scheda torna visibile.
 */
export function useLiveUpdates(event: LiveEvent, onUpdate: Listener) {
  const cb = useRef(onUpdate);
  cb.current = onUpdate;

  useEffect(() => {
    const listener = () => cb.current();
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(listener);
    connect();
    scheduleSafetyRefresh();

    const onVisible = () => {
      if (document.visibilityState === "visible") listener();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      listeners.get(event)?.delete(listener);
      document.removeEventListener("visibilitychange", onVisible);
      disconnectIfIdle();
    };
  }, [event]);
}
