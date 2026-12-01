import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Play, Tv, Youtube, Twitch, ArrowDown, Maximize2, Minimize2, ExternalLink, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import { Layout } from "@/components/layout/Layout";
import { ScrollReveal } from "@/components/effects/ScrollReveal";
import { GlowOrb } from "@/components/effects/GlowOrb";
import { ParticleBackground } from "@/components/effects/ParticleBackground";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { API_ENDPOINTS, API_URL } from "@/lib/api";

export type ChannelVideo = {
  video_id: string;
  title: string;
  published: string | null;
  thumbnail: string;
  source: "auto" | "manual";
};

export type TwitchLive = {
  title: string;
  game: string;
  viewers: number | null;
  started_at: string | null;
  thumbnail: string;
};

export type ChannelPlatform = "youtube" | "twitch" | "both";

export type Channel = {
  id: number;
  name: string;
  description: string;
  platform: ChannelPlatform;
  visible: boolean;
  youtube_url: string;
  twitch_url?: string;
  twitch_login?: string | null;
  /** Twitch / Ibrido: dati della diretta in corso (null = offline o rilevamento non configurato) */
  live?: TwitchLive | null;
  live_detection?: boolean;
  channel_id: string;
  icon: string | null;
  manual_video_url: string;
  manual_video_title: string;
  exclude_shorts: boolean;
  display_order?: number;
  video: ChannelVideo | null;
};

function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "canale"
  );
}

function resolveImage(src: string | null) {
  if (!src) return null;
  return src.startsWith("http") ? src : `${API_URL}${src}`;
}

function ChannelAvatar({ channel, className }: { channel: Channel; className?: string }) {
  const icon = resolveImage(channel.icon);
  return (
    <div className={cn("rounded-full overflow-hidden bg-primary/10 flex items-center justify-center", className)}>
      {icon ? (
        <img src={icon} alt={channel.name} className="w-full h-full object-cover" loading="eager" decoding="async" />
      ) : (
        <Tv className="w-1/3 h-1/3 text-primary opacity-40" />
      )}
    </div>
  );
}

function youtubeEmbedSrc(videoId: string, startSeconds = 0) {
  const params = new URLSearchParams({
    autoplay: "1",
    rel: "0",
    modestbranding: "1",
    enablejsapi: "1",
  });
  if (typeof window !== "undefined" && window.location.origin) {
    params.set("origin", window.location.origin);
  }
  const start = Math.floor(startSeconds);
  if (start > 0) params.set("start", String(start));
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

function useYoutubeTimeSync(
  iframe: HTMLIFrameElement | null,
  onTimeUpdate: (seconds: number) => void,
  onEnded: () => void,
) {
  const onTimeUpdateRef = useRef(onTimeUpdate);
  const onEndedRef = useRef(onEnded);
  onTimeUpdateRef.current = onTimeUpdate;
  onEndedRef.current = onEnded;

  useEffect(() => {
    if (!iframe) return;
    let connected = false;
    let hasStarted = false;
    let lastState: number | undefined;
    const playerId = Math.floor(Math.random() * 1_000_000);

    const sendListening = () => {
      try {
        iframe.contentWindow?.postMessage(
          JSON.stringify({ event: "listening", id: playerId, channel: "widget" }),
          "*",
        );
      } catch {
        // ignore cross-origin/unmounted errors
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      if (event.origin !== "https://www.youtube-nocookie.com" && event.origin !== "https://www.youtube.com") return;
      let data: { event?: string; info?: { currentTime?: number; playerState?: number } };
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (!data || typeof data !== "object") return;
      if (data.event === "onReady" || data.event === "initialDelivery" || data.event === "infoDelivery") {
        connected = true;
        if (typeof data.info?.playerState === "number") {
          lastState = data.info.playerState;
          if (lastState === 1) hasStarted = true;
        }
        if (typeof data.info?.currentTime === "number" && Number.isFinite(data.info.currentTime)) {
          const t = data.info.currentTime;
          if (t > 0) hasStarted = true;
          // Evita che uno 0 iniziale durante il buffering/seek sovrascriva il secondo salvato
          if (t > 0 || (hasStarted && (lastState === 1 || lastState === 2))) {
            onTimeUpdateRef.current(t);
          }
        }
        if (lastState === 0) {
          onEndedRef.current();
        }
      }
    };

    window.addEventListener("message", handleMessage);
    iframe.addEventListener("load", sendListening);
    sendListening();
    const timer = window.setInterval(() => {
      if (connected) {
        window.clearInterval(timer);
        return;
      }
      sendListening();
    }, 250);

    return () => {
      window.clearInterval(timer);
      iframe.removeEventListener("load", sendListening);
      window.removeEventListener("message", handleMessage);
    };
  }, [iframe]);
}

function useEscapeKey(active: boolean, onEscape: () => void) {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onEscapeRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);
}

function useFlipExpand(expanded: boolean) {
  const shellRef = useRef<HTMLDivElement>(null);
  const firstRectRef = useRef<DOMRect | null>(null);
  const animRef = useRef<Animation | null>(null);
  const [shrinking, setShrinking] = useState(false);

  const captureRect = useCallback(() => {
    if (shellRef.current) {
      firstRectRef.current = shellRef.current.getBoundingClientRect();
    }
  }, []);

  useLayoutEffect(() => {
    const el = shellRef.current;
    const first = firstRectRef.current;
    firstRectRef.current = null;
    if (!el || !first) {
      if (!expanded) setShrinking(false);
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (!expanded) setShrinking(false);
      return;
    }

    animRef.current?.cancel();
    const last = el.getBoundingClientRect();
    if (!last.width || !first.width) {
      if (!expanded) setShrinking(false);
      return;
    }

    const dx = first.left + first.width / 2 - (last.left + last.width / 2);
    const dy = first.top + first.height / 2 - (last.top + last.height / 2);
    const s = first.width / last.width;

    const keyframes: Keyframe[] = expanded
      ? [
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${s})` },
          { transform: "translate(-50%, -50%) scale(1)" },
        ]
      : [
          { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
          { transform: "translate(0px, 0px) scale(1)" },
        ];

    const anim = el.animate(keyframes, {
      duration: expanded ? 320 : 280,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
    animRef.current = anim;

    if (!expanded) {
      const done = () => {
        if (animRef.current === anim) setShrinking(false);
      };
      anim.onfinish = done;
      anim.oncancel = done;
    }

    return () => {
      anim.cancel();
    };
  }, [expanded]);

  return { shellRef, shrinking, setShrinking, captureRect };
}

function VideoPlayer({ video, channelName }: { video: ChannelVideo | null; channelName: string }) {
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [startAt, setStartAt] = useState(0);
  const [iframeEl, setIframeEl] = useState<HTMLIFrameElement | null>(null);
  const currentTimeRef = useRef(0);
  const { shellRef, shrinking, setShrinking, captureRect } = useFlipExpand(expanded);

  useEffect(() => {
    setPlaying(false);
    setExpanded(false);
    setShrinking(false);
    setStartAt(0);
    currentTimeRef.current = 0;
  }, [video?.video_id, setShrinking]);

  const handleTimeUpdate = useCallback((seconds: number) => {
    currentTimeRef.current = seconds;
  }, []);

  const handleEnded = useCallback(() => {
    currentTimeRef.current = 0;
  }, []);

  const isIframeMounted = Boolean(video && (playing || expanded));
  useYoutubeTimeSync(isIframeMounted ? iframeEl : null, handleTimeUpdate, handleEnded);

  const startInline = () => {
    if (!playing && !expanded) {
      setStartAt(Math.floor(currentTimeRef.current));
    }
    setPlaying(true);
  };

  // Lo stesso iframe resta montato e si anima da inline a modal (FLIP): zero nero e zero ricaricamento
  const expand = () => {
    captureRect();
    setShrinking(false);
    if (!playing && !expanded) {
      setStartAt(Math.floor(currentTimeRef.current));
    }
    setExpanded(true);
  };

  // Rimpicciolisce nel riquadro mantenendo lo stesso iframe attivo senza ricaricarlo
  const shrink = () => {
    captureRect();
    setShrinking(true);
    setPlaying(true);
    setExpanded(false);
  };

  const stopAndClose = () => {
    captureRect();
    setShrinking(true);
    setPlaying(false);
    setExpanded(false);
  };

  // Clic fuori / Esc: se era già avviato nel riquadro rimpicciolisce senza ricaricare, altrimenti chiude
  const dismiss = () => {
    captureRect();
    setShrinking(true);
    setExpanded(false);
  };

  useEscapeKey(expanded, dismiss);

  const videoId = video?.video_id ?? null;
  const embedSrc = useMemo(() => (videoId ? youtubeEmbedSrc(videoId, startAt) : null), [videoId, startAt]);
  const externalUrl = video ? `https://www.youtube.com/watch?v=${video.video_id}` : null;
  const inMotion = expanded || shrinking;

  return (
    <div className={cn("rounded-2xl", !inMotion && "glass-card overflow-hidden hover-lift")}>
      {/* Mantiene lo spazio del player nella pagina mentre il modal è aperto */}
      {expanded && <div className="aspect-video rounded-t-2xl bg-muted/40 border border-b-0 border-border/40" aria-hidden="true" />}

      {inMotion && (
        <div
          className={cn(
            "fixed inset-0 z-[100] bg-background/85 backdrop-blur-md",
            expanded
              ? "animate-in fade-in-0 duration-300"
              : "animate-out fade-out-0 duration-200 fill-mode-forwards pointer-events-none",
          )}
          onClick={expanded ? dismiss : undefined}
          aria-hidden="true"
        />
      )}

      <div
        ref={shellRef}
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded ? true : undefined}
        aria-label={expanded ? video?.title || "Video" : undefined}
        className={
          expanded
            ? "fixed left-1/2 top-1/2 z-[101] w-[min(94vw,calc((100svh-9rem)*16/9),1600px)] -translate-x-1/2 -translate-y-1/2 glass-card rounded-2xl overflow-hidden shadow-2xl glow-orange"
            : shrinking
              ? "relative z-[101] rounded-t-2xl overflow-hidden shadow-2xl"
              : undefined
        }
      >
        {expanded && (
          <div key="modal-header" className="flex items-center justify-between gap-4 px-4 md:px-5 py-3 border-b border-border/50 animate-in fade-in-0 duration-200">
            <div className="min-w-0">
              <span className="text-primary font-medium text-xs uppercase tracking-wider">{channelName}</span>
              <h3 className="font-display font-semibold text-base md:text-lg line-clamp-1">{video?.title || "Video"}</h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {externalUrl && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                  title="Apri su YouTube"
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              )}
              <button
                type="button"
                onClick={shrink}
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Rimpicciolisci"
                aria-label="Rimpicciolisci"
              >
                <Minimize2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={stopAndClose}
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Chiudi"
                aria-label="Chiudi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        <div key="player-stage" className={cn("group/player relative aspect-video overflow-hidden", expanded ? "bg-black" : "bg-muted")}>
          {!expanded && video && (
            <button
              type="button"
              onClick={expand}
              className="absolute top-3 right-3 z-10 p-2 rounded-lg bg-background/70 backdrop-blur-sm text-foreground/80 hover:text-primary hover:bg-background/90 transition-all opacity-100 md:opacity-0 md:group-hover/player:opacity-100 focus-visible:opacity-100"
              title="Ingrandisci"
              aria-label="Guarda in grande"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
          {isIframeMounted && embedSrc ? (
            <iframe
              ref={setIframeEl}
              src={embedSrc}
              title={video?.title || `Ultimo video di ${channelName}`}
              className="absolute inset-0 w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : video ? (
            <button
              type="button"
              onClick={startInline}
              className="group absolute inset-0 w-full h-full"
              aria-label={`Riproduci: ${video.title || "ultimo video"}`}
            >
              <img
                src={video.thumbnail}
                alt={video.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                loading="lazy"
                decoding="async"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-primary flex items-center justify-center glow-orange group-hover:scale-110 transition-transform">
                  <Play className="h-7 w-7 md:h-8 md:w-8 text-primary-foreground ml-1" />
                </div>
              </div>
            </button>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-primary/5">
              <Play className="w-14 h-14 text-primary opacity-20" />
              <p className="text-sm text-muted-foreground">Nessun video disponibile</p>
            </div>
          )}
        </div>
      </div>

      <div className={cn("p-4 flex items-center justify-between gap-4", inMotion && "glass-card rounded-b-2xl")}>
        <div className="min-w-0">
          <span className="text-primary font-medium text-xs uppercase tracking-wider">Ultimo video</span>
          <h3 className="font-display font-semibold text-base md:text-lg line-clamp-1 mt-0.5" title={video?.title}>
            {video?.title || "In arrivo"}
          </h3>
        </div>
        {video && (
          <div className="flex gap-2 shrink-0">
            {!playing && (
              <Button variant="outline" size="sm" className="hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={startInline}>
                <Play className="h-4 w-4" />
                Guarda
              </Button>
            )}
            <Button variant="outline" size="sm" className="hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={expand} title="Guarda in grande">
              <Maximize2 className="h-4 w-4" />
              <span className="hidden sm:inline">Ingrandisci</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function twitchEmbedSrc(login: string) {
  // Twitch richiede il dominio che incorpora il player nel parametro "parent"
  const parent = typeof window !== "undefined" ? window.location.hostname : "localhost";
  return `https://player.twitch.tv/?channel=${encodeURIComponent(login)}&parent=${encodeURIComponent(parent)}&autoplay=true`;
}

function LiveBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-lg", className)}>
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
      </span>
      Live
    </span>
  );
}

function TwitchPlayer({ channel }: { channel: Channel }) {
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { shellRef, shrinking, setShrinking, captureRect } = useFlipExpand(expanded);
  const login = channel.twitch_login;
  const live = channel.live;
  const isIframeMounted = Boolean(login && (playing || expanded));
  const embedSrc = useMemo(() => (login ? twitchEmbedSrc(login) : null), [login]);
  const externalUrl = channel.twitch_url || (login ? `https://www.twitch.tv/${login}` : null);
  const inMotion = expanded || shrinking;

  const expand = () => {
    captureRect();
    setShrinking(false);
    setExpanded(true);
  };
  const shrink = () => {
    captureRect();
    setShrinking(true);
    setPlaying(true);
    setExpanded(false);
  };
  const stopAndClose = () => {
    captureRect();
    setShrinking(true);
    setPlaying(false);
    setExpanded(false);
  };
  const dismiss = () => {
    captureRect();
    setShrinking(true);
    setExpanded(false);
  };

  useEscapeKey(expanded, dismiss);

  return (
    <div className={cn("rounded-2xl", !inMotion && "glass-card overflow-hidden hover-lift")}>
      {expanded && <div className="aspect-video rounded-t-2xl bg-muted/40 border border-b-0 border-border/40" aria-hidden="true" />}

      {inMotion && (
        <div
          className={cn(
            "fixed inset-0 z-[100] bg-background/85 backdrop-blur-md",
            expanded
              ? "animate-in fade-in-0 duration-300"
              : "animate-out fade-out-0 duration-200 fill-mode-forwards pointer-events-none",
          )}
          onClick={expanded ? dismiss : undefined}
          aria-hidden="true"
        />
      )}

      <div
        ref={shellRef}
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded ? true : undefined}
        aria-label={expanded ? live?.title || channel.name : undefined}
        className={
          expanded
            ? "fixed left-1/2 top-1/2 z-[101] w-[min(94vw,calc((100svh-9rem)*16/9),1600px)] -translate-x-1/2 -translate-y-1/2 glass-card rounded-2xl overflow-hidden shadow-2xl glow-orange"
            : shrinking
              ? "relative z-[101] rounded-t-2xl overflow-hidden shadow-2xl"
              : undefined
        }
      >
        {expanded && (
          <div key="modal-header" className="flex items-center justify-between gap-4 px-4 md:px-5 py-3 border-b border-border/50 animate-in fade-in-0 duration-200">
            <div className="min-w-0">
              <span className="text-primary font-medium text-xs uppercase tracking-wider">{live ? "In diretta su Twitch" : channel.name}</span>
              <h3 className="font-display font-semibold text-base md:text-lg line-clamp-1">{live?.title || channel.name}</h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {externalUrl && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                  title="Apri su Twitch"
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              )}
              <button
                type="button"
                onClick={shrink}
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Rimpicciolisci"
                aria-label="Rimpicciolisci"
              >
                <Minimize2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={stopAndClose}
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Chiudi"
                aria-label="Chiudi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        <div key="player-stage" className={cn("group/player relative aspect-video overflow-hidden", expanded ? "bg-black" : "bg-muted")}>
          {!expanded && login && (
            <button
              type="button"
              onClick={expand}
              className="absolute top-3 right-3 z-10 p-2 rounded-lg bg-background/70 backdrop-blur-sm text-foreground/80 hover:text-primary hover:bg-background/90 transition-all opacity-100 md:opacity-0 md:group-hover/player:opacity-100 focus-visible:opacity-100"
              title="Ingrandisci"
              aria-label="Guarda in grande"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
          {isIframeMounted && embedSrc ? (
            <iframe
              src={embedSrc}
              title={`${channel.name} su Twitch`}
              className="absolute inset-0 w-full h-full"
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
            />
          ) : login ? (
            <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 w-full h-full" aria-label={`Guarda ${channel.name} su Twitch`}>
              {live?.thumbnail ? (
                <img src={live.thumbnail} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" decoding="async" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/10 via-background to-primary/5">
                  <Twitch className="w-24 h-24 text-primary opacity-15" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
              {live && <LiveBadge className="absolute top-3 left-3" />}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-primary flex items-center justify-center glow-orange group-hover:scale-110 transition-transform">
                  <Play className="h-7 w-7 md:h-8 md:w-8 text-primary-foreground ml-1" />
                </div>
              </div>
            </button>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-primary/5">
              <Twitch className="w-14 h-14 text-primary opacity-20" />
              <p className="text-sm text-muted-foreground">Canale Twitch non configurato</p>
            </div>
          )}
        </div>
      </div>

      <div className={cn("p-4 flex items-center justify-between gap-4", inMotion && "glass-card rounded-b-2xl")}>
        <div className="min-w-0">
          <span className={cn("font-medium text-xs uppercase tracking-wider", live ? "text-red-500" : "text-primary")}>
            {live ? `In diretta${live.game ? ` · ${live.game}` : ""}` : "Canale Twitch"}
          </span>
          <h3 className="font-display font-semibold text-base md:text-lg line-clamp-1 mt-0.5" title={live?.title}>
            {live?.title || (channel.live_detection ? "Offline: guarda le ultime dirette" : "Guarda la diretta o le repliche")}
          </h3>
        </div>
        {login && (
          <div className="flex gap-2 shrink-0">
            {!playing && (
              <Button variant="outline" size="sm" className="hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={() => setPlaying(true)}>
                <Play className="h-4 w-4" />
                Guarda
              </Button>
            )}
            <Button variant="outline" size="sm" className="hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={expand} title="Guarda in grande">
              <Maximize2 className="h-4 w-4" />
              <span className="hidden sm:inline">Ingrandisci</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function HybridPlayer({ channel }: { channel: Channel }) {
  const isLive = Boolean(channel.live);
  const [tab, setTab] = useState<"youtube" | "twitch">(isLive ? "twitch" : "youtube");
  const userPickedRef = useRef(false);

  // Se il canale va live mentre la pagina è aperta e l'utente non ha scelto un tab, passa in automatico a Twitch
  useEffect(() => {
    if (!userPickedRef.current) {
      setTab(isLive ? "twitch" : "youtube");
    }
  }, [isLive]);

  const handleTabChange = (value: string) => {
    if (value === "youtube" || value === "twitch") {
      userPickedRef.current = true;
      setTab(value);
    }
  };

  return (
    <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
      <div className="flex justify-center lg:justify-start mb-3">
        <TabsList className="glass-card h-auto p-1 rounded-xl border border-border/60 bg-background/60">
          <TabsTrigger
            value="youtube"
            className="gap-2 rounded-lg px-4 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow"
          >
            <Youtube className="w-4 h-4" />
            YouTube
          </TabsTrigger>
          <TabsTrigger
            value="twitch"
            className="gap-2 rounded-lg px-4 py-2 text-sm font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow"
          >
            <Twitch className="w-4 h-4" />
            Twitch
            {isLive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                Live
              </span>
            )}
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="youtube" className="mt-0">
        <VideoPlayer video={channel.video} channelName={channel.name} />
      </TabsContent>
      <TabsContent value="twitch" className="mt-0">
        <TwitchPlayer channel={channel} />
      </TabsContent>
    </Tabs>
  );
}

function ChannelSection({ channel, slug, index }: { channel: Channel; slug: string; index: number }) {
  const reversed = index % 2 === 1;
  const hasYoutube = channel.platform !== "twitch";
  const hasTwitch = channel.platform === "twitch" || channel.platform === "both";
  const isHybrid = channel.platform === "both";
  const youtubeUrl = hasYoutube ? channel.youtube_url : "";
  const twitchUrl = hasTwitch ? channel.twitch_url || (channel.twitch_login ? `https://www.twitch.tv/${channel.twitch_login}` : "") : "";
  return (
    <section id={slug} className="relative scroll-mt-24 py-16 md:py-24">
      <GlowOrb size="lg" className={cn("top-1/2 -translate-y-1/2 opacity-60", reversed ? "-left-48" : "-right-48")} />
      <div className="container mx-auto px-4 relative">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <ScrollReveal className={cn(reversed && "lg:order-2")}>
            <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
              <div className="flex items-center gap-4 mb-4">
                <ChannelAvatar channel={channel} className="w-14 h-14 md:w-16 md:h-16 border-2 border-primary/40" />
                <span className="text-primary font-medium text-sm uppercase tracking-wider">
                  Canale {String(index + 1).padStart(2, "0")}
                </span>
                {hasTwitch && channel.live && <LiveBadge />}
              </div>
              <h2 className="font-display text-4xl md:text-6xl font-bold mb-4">{channel.name}</h2>
              {channel.description && (
                <p className="text-muted-foreground text-lg max-w-xl whitespace-pre-line mb-8">{channel.description}</p>
              )}
              {(youtubeUrl || twitchUrl) && (
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                  {youtubeUrl && (
                    <Button
                      asChild
                      size="lg"
                      className="bg-primary text-primary-foreground border border-transparent hover:bg-background hover:border-input hover:text-foreground glow-orange text-lg px-8 h-14 group transform-gpu transition-all"
                    >
                      <a href={youtubeUrl} target="_blank" rel="noopener noreferrer">
                        <Youtube className="!size-5" />
                        Canale YouTube
                      </a>
                    </Button>
                  )}
                  {twitchUrl && (
                    <Button
                      asChild
                      size="lg"
                      variant={youtubeUrl ? "outline" : "default"}
                      className={cn(
                        "text-lg px-8 h-14 group transform-gpu transition-all",
                        youtubeUrl
                          ? "border-primary/40 bg-background/50 hover:border-primary hover:bg-primary/10 hover:text-primary"
                          : "bg-primary text-primary-foreground border border-transparent hover:bg-background hover:border-input hover:text-foreground glow-orange"
                      )}
                    >
                      <a href={twitchUrl} target="_blank" rel="noopener noreferrer">
                        <Twitch className="!size-5" />
                        Canale Twitch
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </div>
          </ScrollReveal>

          <ScrollReveal delay={120} className={cn(reversed && "lg:order-1")}>
            {isHybrid ? (
              <HybridPlayer channel={channel} />
            ) : hasTwitch ? (
              <TwitchPlayer channel={channel} />
            ) : (
              <VideoPlayer video={channel.video} channelName={channel.name} />
            )}
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}

export default function Channels() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  const loadChannels = useCallback(() => {
    fetch(API_ENDPOINTS.channels)
      .then((r) => r.json())
      .then((data) => Array.isArray(data) && setChannels(data))
      .catch((e) => console.warn("Could not load channels", e))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  // Nuovo video su YouTube o modifiche dall'admin: la pagina si aggiorna da sola
  useLiveUpdates("channels", loadChannels);

  const withSlugs = useMemo(() => {
    const used = new Set<string>();
    return channels.map((channel) => {
      let slug = slugify(channel.name);
      if (used.has(slug)) slug = `${slug}-${channel.id}`;
      used.add(slug);
      return { channel, slug };
    });
  }, [channels]);

  const scrollTo = (slug: string) => {
    document.getElementById(slug)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${slug}`);
  };

  // Link diretti tipo /canali#nome-canale
  useEffect(() => {
    if (!withSlugs.length || !location.hash) return;
    const slug = decodeURIComponent(location.hash.slice(1));
    const t = setTimeout(() => document.getElementById(slug)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    return () => clearTimeout(t);
  }, [withSlugs, location.hash]);

  return (
    <Layout>
      <ParticleBackground />

      <section className="relative min-h-[100svh] flex flex-col justify-center pt-28 pb-24">
        <GlowOrb size="xl" className="top-10 right-0 translate-x-1/2" />
        <GlowOrb size="lg" color="amber" className="bottom-0 left-0 -translate-x-1/2" />

        <div className="container mx-auto px-4 relative">
          <div className="text-center mb-12 md:mb-20">
            <span className="inline-block text-primary font-medium text-sm uppercase tracking-wider opacity-0 animate-fade-in motion-reduce:opacity-100 motion-reduce:animate-none">
              Canali
            </span>
            <h1 className="font-display text-5xl md:text-7xl lg:text-8xl font-bold mt-2 mb-4 uppercase">
              <span className="inline-block opacity-0 animate-fade-in-up [animation-delay:120ms] motion-reduce:opacity-100 motion-reduce:animate-none">
                I miei
              </span>{" "}
              <span className="inline-block gradient-text opacity-0 animate-fade-in-up [animation-delay:280ms] motion-reduce:opacity-100 motion-reduce:animate-none">
                canali
              </span>
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto opacity-0 animate-fade-in [animation-delay:450ms] motion-reduce:opacity-100 motion-reduce:animate-none">
              Scegli un canale per scoprirlo e guardare l'ultimo video.
            </p>
          </div>

          <div className="grid grid-cols-2 justify-items-center gap-x-6 gap-y-8 max-w-sm mx-auto md:max-w-none md:flex md:flex-wrap md:justify-center md:gap-12">
            {withSlugs.map(({ channel, slug }, index) => {
              const isOddLast = withSlugs.length % 2 === 1 && index === withSlugs.length - 1;
              return (
                <div
                  key={channel.id}
                  className={cn("channel-pop", isOddLast && "col-span-2")}
                  style={{ animationDelay: `${550 + index * 130}ms` }}
                >
                  <div className="channel-float" style={{ animationDelay: `${-index * 1.3}s` }}>
                    <button
                      type="button"
                      onClick={() => scrollTo(slug)}
                      aria-label={`Vai al canale ${channel.name}`}
                      className="group flex flex-col items-center text-center gap-3 md:gap-4 focus-visible:outline-none"
                    >
                      <div className="relative transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:-rotate-3 group-active:scale-95">
                        {/* Onda che si espande */}
                        <span className="absolute inset-0 rounded-full border-2 border-primary/60 opacity-0 group-hover:opacity-100 group-hover:channel-ripple pointer-events-none" />
                        {/* Anello rotante */}
                        <span className="absolute -inset-2 rounded-full channel-ring opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300 pointer-events-none" />
                        <ChannelAvatar
                          channel={channel}
                          className={cn(
                            "w-28 h-28 md:w-40 md:h-40 lg:w-48 lg:h-48 border-2 group-hover:border-transparent group-hover:glow-orange transition-all duration-300",
                            channel.live ? "border-red-600" : "border-border"
                          )}
                        />
                        {channel.live && <LiveBadge className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-10" />}
                      </div>
                      <span className="relative font-display font-semibold text-base md:text-xl group-hover:text-primary transition-colors">
                        {channel.name}
                        <span className="absolute left-1/2 -bottom-1 h-0.5 w-0 -translate-x-1/2 bg-primary rounded-full transition-all duration-300 group-hover:w-full" />
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!loading && withSlugs.length === 0 && (
            <div className="text-center py-12">
              <Tv className="w-12 h-12 mx-auto mb-3 text-muted-foreground opacity-20" />
              <p className="text-muted-foreground text-lg">Nessun canale ancora configurato.</p>
            </div>
          )}
        </div>

        {withSlugs.length > 0 && (
          <div className="absolute bottom-6 inset-x-0 flex justify-center">
          <button
            type="button"
            onClick={() => scrollTo(withSlugs[0].slug)}
            aria-label="Scorri ai canali"
            className="flex flex-col items-center gap-1 text-primary/70 hover:text-primary transition-colors opacity-0 animate-fade-in [animation-delay:1.2s] motion-reduce:opacity-100 motion-reduce:animate-none"
          >
            <span className="text-xs uppercase tracking-wider">Scopri</span>
            <ArrowDown className="w-6 h-6 animate-bounce" />
          </button>
          </div>
        )}
      </section>

      {withSlugs.map(({ channel, slug }, index) => (
        <ChannelSection key={channel.id} channel={channel} slug={slug} index={index} />
      ))}
    </Layout>
  );
}
