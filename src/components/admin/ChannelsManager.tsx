import { useEffect, useState } from "react";
import {
  Tv, Plus, Save, X, Edit, Trash2, Upload, RefreshCw, ArrowUp, ArrowDown, Search, ExternalLink, Loader2, CheckCircle2, AlertCircle,
  Youtube, Twitch, Eye, EyeOff,
} from "lucide-react";
import { API_ENDPOINTS, API_URL } from "@/lib/api";
import { Switch } from "@/components/ui/switch";
import type { Channel, ChannelPlatform, ChannelVideo } from "@/pages/Channels";
import { useLiveUpdates } from "@/hooks/use-live-updates";

type FormState = {
  name: string;
  description: string;
  platform: ChannelPlatform;
  visible: boolean;
  youtube_url: string;
  twitch_url: string;
  channel_id: string;
  icon: string | null;
  manual_video_url: string;
  manual_video_title: string;
  exclude_shorts: boolean;
};

const emptyForm: FormState = {
  name: "",
  description: "",
  platform: "youtube",
  visible: true,
  youtube_url: "",
  twitch_url: "",
  channel_id: "",
  icon: null,
  manual_video_url: "",
  manual_video_title: "",
  exclude_shorts: true,
};

const inputCls = "w-full p-2.5 md:p-3 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary text-sm md:text-base";
const labelCls = "block text-xs md:text-sm font-medium mb-1.5 text-foreground/80";

const imgSrc = (src: string | null) => (!src ? null : src.startsWith("http") ? src : `${API_URL}${src}`);

function VideoPreview({ video }: { video: ChannelVideo | null }) {
  if (!video) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <AlertCircle className="w-4 h-4 text-amber-500" /> Nessun video trovato
      </div>
    );
  }
  return (
    <a href={`https://www.youtube.com/watch?v=${video.video_id}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 group">
      <img src={video.thumbnail} alt="" className="w-24 aspect-video object-cover rounded-md border border-border shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-medium line-clamp-2 group-hover:text-primary transition-colors">{video.title || video.video_id}</p>
        <span className={`inline-block mt-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${video.source === "manual" ? "bg-amber-500/15 text-amber-500" : "bg-emerald-500/15 text-emerald-500"}`}>
          {video.source === "manual" ? "Manuale" : "Automatico"}
        </span>
        {video.published && (
          <span className="ml-2 text-[11px] text-muted-foreground">{new Date(video.published).toLocaleDateString("it-IT")}</span>
        )}
      </div>
    </a>
  );
}

function TwitchStatus({ channel }: { channel: Channel }) {
  if (!channel.twitch_login) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <AlertCircle className="w-4 h-4 text-amber-500" /> Link Twitch mancante o non valido
      </div>
    );
  }
  if (!channel.live_detection) {
    return <p className="text-xs text-muted-foreground">Stato live non attivo (configura le credenziali Twitch nel server)</p>;
  }
  if (!channel.live) return <p className="text-xs text-muted-foreground">Offline</p>;
  return (
    <div className="min-w-0">
      <span className="inline-block text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-red-600 text-white font-bold">Live</span>
      <p className="text-sm font-medium line-clamp-1 mt-1">{channel.live.title}</p>
      <p className="text-[11px] text-muted-foreground">
        {channel.live.game}
        {channel.live.viewers != null && ` · ${channel.live.viewers.toLocaleString("it-IT")} spettatori`}
      </p>
    </div>
  );
}

export default function ChannelsManager() {
  const [items, setItems] = useState<Channel[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolveResult, setResolveResult] = useState<{ ok: boolean; message: string; video?: ChannelVideo | null } | null>(null);
  const [refreshingId, setRefreshingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      // ?all=1: l'admin vede anche i canali nascosti
      const res = await fetch(`${API_ENDPOINTS.channels}?all=1`);
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      console.warn("Could not load channels", e);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useLiveUpdates("channels", load);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const uploadIcon = async (file: File) => {
    const fd = new FormData();
    fd.append("image", file);
    setUploading(true);
    try {
      const res = await fetch(API_ENDPOINTS.upload, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload fallito");
      set("icon", data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload fallito");
    } finally {
      setUploading(false);
    }
  };

  const resolve = async () => {
    const url = form.youtube_url || form.channel_id;
    if (!url) return;
    setResolving(true);
    setResolveResult(null);
    try {
      const res = await fetch(API_ENDPOINTS.channelsResolve, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, exclude_shorts: form.exclude_shorts }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Canale non trovato");
      set("channel_id", data.channel_id);
      setResolveResult({ ok: true, message: `Canale trovato: ${data.channel_id}`, video: data.video });
    } catch (e) {
      setResolveResult({ ok: false, message: e instanceof Error ? e.message : "Errore" });
    } finally {
      setResolving(false);
    }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setResolveResult(null);
    setError(null);
  };

  const save = async () => {
    const formHasTwitch = form.platform === "twitch" || form.platform === "both";
    const formIsHybrid = form.platform === "both";
    if (!form.name.trim()) {
      setError("Il nome del canale è obbligatorio");
      return;
    }
    if (formHasTwitch && !form.twitch_url.trim()) {
      setError("Inserisci il link del canale Twitch");
      return;
    }
    if (formIsHybrid && !form.youtube_url.trim() && !form.channel_id.trim() && !form.manual_video_url.trim()) {
      setError("Inserisci il link del canale YouTube (o un ID canale / video manuale)");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(editingId ? `${API_ENDPOINTS.channels}/${editingId}` : API_ENDPOINTS.channels, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Salvataggio fallito");
      setItems((s) => (editingId ? s.map((it) => (it.id === editingId ? data : it)) : [...s, data]));
      resetForm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Salvataggio fallito");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (c: Channel) => {
    setEditingId(c.id);
    setResolveResult(null);
    setError(null);
    setForm({
      name: c.name || "",
      description: c.description || "",
      platform: c.platform === "twitch" || c.platform === "both" ? c.platform : "youtube",
      visible: c.visible !== false,
      youtube_url: c.youtube_url || "",
      twitch_url: c.twitch_url || "",
      channel_id: c.channel_id || "",
      icon: c.icon || null,
      manual_video_url: c.manual_video_url || "",
      manual_video_title: c.manual_video_title || "",
      exclude_shorts: c.exclude_shorts !== false,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (c: Channel) => {
    if (!confirm(`Eliminare il canale "${c.name}"?`)) return;
    await fetch(`${API_ENDPOINTS.channels}/${c.id}`, { method: "DELETE" });
    setItems((s) => s.filter((it) => it.id !== c.id));
    if (editingId === c.id) resetForm();
  };

  const refresh = async (c: Channel) => {
    setRefreshingId(c.id);
    try {
      const res = await fetch(`${API_ENDPOINTS.channels}/${c.id}/refresh`, { method: "POST" });
      const data = await res.json();
      if (res.ok) setItems((s) => s.map((it) => (it.id === c.id ? data : it)));
    } finally {
      setRefreshingId(null);
    }
  };

  const toggleVisible = async (c: Channel, visible: boolean) => {
    setTogglingId(c.id);
    setItems((s) => s.map((it) => (it.id === c.id ? { ...it, visible } : it)));
    if (editingId === c.id) set("visible", visible);
    try {
      const res = await fetch(`${API_ENDPOINTS.channels}/${c.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visible }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setItems((s) => s.map((it) => (it.id === c.id ? data : it)));
    } catch {
      setItems((s) => s.map((it) => (it.id === c.id ? { ...it, visible: !visible } : it)));
    } finally {
      setTogglingId(null);
    }
  };

  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    const ordered = next.map((it, i) => ({ ...it, display_order: i + 1 }));
    setItems(ordered);
    await fetch(API_ENDPOINTS.channelsReorder, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: ordered.map(({ id, display_order }) => ({ id, display_order })) }),
    });
  };

  const icon = imgSrc(form.icon);
  const hasYoutube = form.platform !== "twitch";
  const hasTwitch = form.platform === "twitch" || form.platform === "both";
  const isHybrid = form.platform === "both";

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4 md:mb-6">
        <div className="flex items-center gap-2 md:gap-3">
          <div className="p-1.5 md:p-2 bg-primary/10 rounded-lg">
            <Tv className="w-4 h-4 md:w-5 md:h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-xl md:text-2xl font-semibold">Gestione Canali</h2>
            <p className="text-xs md:text-sm text-muted-foreground">
              Canali YouTube, Twitch o ibridi. I contenuti si aggiornano da soli quando esce un nuovo video o parte una diretta.
            </p>
          </div>
        </div>
        <a href="/canali" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors text-xs md:text-sm font-medium">
          <ExternalLink className="w-4 h-4" /> Vedi pagina
        </a>
      </div>

      {/* Form */}
      <div className="bg-background/50 p-3 md:p-6 rounded-lg border border-border mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-semibold">{editingId ? "Modifica canale" : "Nuovo canale"}</h3>
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            {form.visible ? <Eye className="w-4 h-4 text-primary" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
            {form.visible ? "Visibile sul sito" : "Nascosto"}
            <Switch checked={form.visible} onCheckedChange={(v) => set("visible", v)} aria-label="Mostra il canale sul sito" />
          </label>
        </div>

        {/* Piattaforma */}
        <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-muted/60 border border-border mb-5" role="group" aria-label="Piattaforma del canale">
          {([
            { key: "youtube", label: "YouTube" },
            { key: "twitch", label: "Twitch" },
            { key: "both", label: "Ibrido (YT + Twitch)" },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={form.platform === key}
              onClick={() => {
                set("platform", key);
                setResolveResult(null);
                setError(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                form.platform === key ? "bg-primary text-primary-foreground shadow" : "text-foreground/70 hover:text-foreground"
              }`}
            >
              {key === "youtube" && <Youtube className="w-4 h-4" />}
              {key === "twitch" && <Twitch className="w-4 h-4" />}
              {key === "both" && (
                <span className="inline-flex items-center gap-1">
                  <Youtube className="w-4 h-4" />
                  <Twitch className="w-4 h-4" />
                </span>
              )}
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[180px_1fr] gap-5">
          {/* Icona */}
          <div className="flex flex-col items-center gap-3">
            <div className="w-36 h-36 rounded-full overflow-hidden border-2 border-dashed border-border bg-muted/40 flex items-center justify-center">
              {icon ? <img src={icon} alt="Icona" className="w-full h-full object-cover" /> : <Tv className="w-10 h-10 text-muted-foreground/40" />}
            </div>
            <label className="flex items-center gap-2 px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg cursor-pointer text-sm font-medium transition-colors">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {icon ? "Cambia icona" : "Carica icona"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadIcon(e.target.files[0])} />
            </label>
            {icon && (
              <button className="text-xs text-destructive hover:underline" onClick={() => set("icon", null)}>
                Rimuovi icona
              </button>
            )}
            <p className="text-[11px] text-muted-foreground text-center">Immagine quadrata (es. 600×600), verrà mostrata in un cerchio</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            <div className={isHybrid ? "md:col-span-2" : ""}>
              <label className={labelCls}>Nome canale *</label>
              <input className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Nome canale" />
            </div>

            {hasYoutube && (
              <div>
                <label className={labelCls}>{isHybrid ? "Link canale YouTube *" : "Link canale YouTube"}</label>
                <div className="flex gap-2">
                  <input
                    className={inputCls}
                    value={form.youtube_url}
                    onChange={(e) => set("youtube_url", e.target.value)}
                    placeholder="https://www.youtube.com/@nomecanale"
                  />
                  <button
                    type="button"
                    onClick={resolve}
                    disabled={resolving || !(form.youtube_url || form.channel_id)}
                    className="shrink-0 flex items-center gap-1.5 px-3 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-50 text-sm font-medium transition-colors"
                    title="Trova il canale e mostra l'ultimo video"
                  >
                    {resolving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    Verifica
                  </button>
                </div>
              </div>
            )}

            {hasTwitch && (
              <div>
                <label className={labelCls}>Link canale Twitch *</label>
                <input
                  className={inputCls}
                  value={form.twitch_url}
                  onChange={(e) => set("twitch_url", e.target.value)}
                  placeholder="https://www.twitch.tv/nomecanale"
                />
              </div>
            )}

            <div className="md:col-span-2">
              <label className={labelCls}>Descrizione</label>
              <textarea
                className={`${inputCls} min-h-[90px] resize-y custom-scrollbar`}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Breve descrizione del canale"
              />
            </div>

            {hasYoutube && (
              <>
                {resolveResult && (
                  <div className={`md:col-span-2 p-3 rounded-lg border text-sm ${resolveResult.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
                    <div className="flex items-center gap-2 mb-2">
                      {resolveResult.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <AlertCircle className="w-4 h-4" />}
                      {resolveResult.message}
                    </div>
                    {resolveResult.ok && <VideoPreview video={resolveResult.video ?? null} />}
                  </div>
                )}

                <div>
                  <label className={labelCls}>ID canale (UC…), ricavato in automatico</label>
                  <input className={inputCls} value={form.channel_id} onChange={(e) => set("channel_id", e.target.value)} placeholder="UCxxxxxxxxxxxxxxxxxxxxxx" />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none pb-3">
                    <input type="checkbox" className="w-4 h-4 accent-primary" checked={form.exclude_shorts} onChange={(e) => set("exclude_shorts", e.target.checked)} />
                    Escludi Shorts e live dall'ultimo video
                  </label>
                </div>

                <div className="md:col-span-2 border-t border-border pt-4 mt-1">
                  <p className="text-xs text-muted-foreground mb-3">
                    <strong>Video manuale (opzionale):</strong> se compilato, sostituisce l'ultimo video automatico. Lascia vuoto per l'aggiornamento automatico.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                    <div>
                      <label className={labelCls}>Link video</label>
                      <input className={inputCls} value={form.manual_video_url} onChange={(e) => set("manual_video_url", e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
                    </div>
                    <div>
                      <label className={labelCls}>Titolo video</label>
                      <input className={inputCls} value={form.manual_video_title} onChange={(e) => set("manual_video_title", e.target.value)} placeholder="Titolo mostrato sotto il player" />
                    </div>
                  </div>
                </div>
              </>
            )}

            {hasTwitch && (
              <div className="md:col-span-2 p-3 rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground space-y-1">
                <p>
                  {isHybrid
                    ? "Modalità ibrida: sul sito i visitatori possono passare tra l'ultimo video YouTube e il player Twitch (quando sei in diretta Twitch si apre in automatico)."
                    : "Nella pagina viene incorporato il player Twitch del canale: mostra la diretta quando sei live, altrimenti le repliche."}
                </p>
                <p>
                  Per il badge <strong className="text-red-500">LIVE</strong> automatico servono le credenziali di un'app su dev.twitch.tv nel{" "}
                  <code>.env</code> del server: <code>TWITCH_CLIENT_ID</code> e <code>TWITCH_CLIENT_SECRET</code>.
                </p>
              </div>
            )}
          </div>
        </div>

        {error && <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-sm">{error}</div>}

        <div className="flex gap-2 mt-5">
          <button
            onClick={save}
            disabled={saving || uploading}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-medium transition-colors disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {editingId ? "Salva modifiche" : "Aggiungi canale"}
          </button>
          {editingId && (
            <button onClick={resetForm} className="flex items-center gap-2 px-4 py-2.5 bg-muted hover:bg-muted/80 rounded-lg font-medium transition-colors">
              <X className="w-4 h-4" /> Annulla
            </button>
          )}
        </div>
      </div>

      {/* Lista */}
      <div className="space-y-3">
        {items.length === 0 && <p className="text-center text-muted-foreground py-8">Nessun canale. Aggiungine uno qui sopra.</p>}
        {items.map((c, index) => {
          const cIcon = imgSrc(c.icon);
          const cHasYoutube = c.platform !== "twitch";
          const cHasTwitch = c.platform === "twitch" || c.platform === "both";
          const cIsHybrid = c.platform === "both";
          const hidden = c.visible === false;
          return (
            <div
              key={c.id}
              className={`grid grid-cols-1 md:grid-cols-[auto_64px_minmax(0,1fr)_minmax(0,1.2fr)_auto] gap-3 md:gap-4 items-center p-3 md:p-4 rounded-lg border bg-background/40 transition-opacity ${
                editingId === c.id ? "border-primary" : "border-border"
              } ${hidden ? "opacity-60" : ""}`}
            >
              <div className="flex md:flex-col gap-1">
                <button className="p-1 rounded hover:bg-muted disabled:opacity-30" disabled={index === 0} onClick={() => move(index, -1)} title="Sposta su">
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button className="p-1 rounded hover:bg-muted disabled:opacity-30" disabled={index === items.length - 1} onClick={() => move(index, 1)} title="Sposta giù">
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
              <div className="relative w-16 h-16 rounded-full overflow-hidden bg-muted flex items-center justify-center">
                {cIcon ? <img src={cIcon} alt="" className={`w-full h-full object-cover ${hidden ? "grayscale" : ""}`} /> : <Tv className="w-6 h-6 text-muted-foreground/40" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {cHasYoutube && <Youtube className="w-4 h-4 text-primary shrink-0" />}
                  {cHasTwitch && <Twitch className="w-4 h-4 text-primary shrink-0" />}
                  <p className="font-semibold truncate">{c.name}</p>
                  {cIsHybrid && (
                    <span className="shrink-0 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary/15 text-primary font-medium">Ibrido</span>
                  )}
                  {hidden && (
                    <span className="shrink-0 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">Nascosto</span>
                  )}
                </div>
                {cHasYoutube && c.youtube_url && (
                  <a href={c.youtube_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline truncate block">
                    {c.youtube_url}
                  </a>
                )}
                {cHasTwitch && c.twitch_url && (
                  <a href={c.twitch_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline truncate block">
                    {c.twitch_url}
                  </a>
                )}
                {cHasYoutube && (
                  <p className={`text-[11px] mt-1 ${c.channel_id ? "text-muted-foreground" : "text-amber-500"}`}>
                    {c.channel_id ? `ID: ${c.channel_id}` : "ID canale non trovato: l'ultimo video non si aggiorna"}
                  </p>
                )}
              </div>
              {cIsHybrid ? (
                <div className="space-y-2 min-w-0">
                  <VideoPreview video={c.video} />
                  <div className="pt-2 border-t border-border/60">
                    <TwitchStatus channel={c} />
                  </div>
                </div>
              ) : cHasTwitch ? (
                <TwitchStatus channel={c} />
              ) : (
                <VideoPreview video={c.video} />
              )}
              <div className="flex items-center gap-1.5 md:justify-end">
                <div className="flex items-center gap-2 mr-1" title={hidden ? "Nascosto: clicca per mostrarlo" : "Visibile: clicca per nasconderlo"}>
                  <Switch
                    checked={!hidden}
                    disabled={togglingId === c.id}
                    onCheckedChange={(v) => toggleVisible(c, v)}
                    aria-label={hidden ? `Mostra ${c.name}` : `Nascondi ${c.name}`}
                  />
                </div>
                <button
                  className="p-2 rounded-lg bg-muted hover:bg-muted/80 disabled:opacity-50"
                  onClick={() => refresh(c)}
                  disabled={refreshingId === c.id}
                  title={cIsHybrid ? "Aggiorna video e stato Twitch ora" : cHasTwitch ? "Aggiorna stato live Twitch ora" : "Aggiorna ultimo video ora"}
                >
                  <RefreshCw className={`w-4 h-4 ${refreshingId === c.id ? "animate-spin" : ""}`} />
                </button>
                <button className="p-2 rounded-lg bg-primary/10 text-primary hover:bg-primary/20" onClick={() => startEdit(c)} title="Modifica">
                  <Edit className="w-4 h-4" />
                </button>
                <button className="p-2 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20" onClick={() => remove(c)} title="Elimina">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
