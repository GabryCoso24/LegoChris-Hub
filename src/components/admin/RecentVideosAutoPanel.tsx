import { useCallback, useEffect, useState } from "react";
import { Youtube, Loader2, Save, CheckCircle2, AlertCircle, Radio } from "lucide-react";
import { API_ENDPOINTS } from "@/lib/api";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLiveUpdates } from "@/hooks/use-live-updates";
import type { Channel } from "@/pages/Channels";

type AutoVideo = { id: string; video_id: string; title: string; thumbnail: string; views: string; date: string };
type Settings = { auto: boolean; youtube_url: string; channel_id: string; exclude_shorts: boolean; count: number; preview: AutoVideo[] };

const inputCls = "w-full p-2.5 rounded-lg border border-border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary text-sm";

/** Pannello "Video Recenti automatici": prende gli ultimi video da un canale YouTube */
export default function RecentVideosAutoPanel({ onModeChange }: { onModeChange?: (auto: boolean) => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState({ auto: false, youtube_url: "", exclude_shorts: true });
  const [channels, setChannels] = useState<Channel[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(API_ENDPOINTS.videosSettings);
      const data: Settings = await res.json();
      setSettings(data);
      onModeChange?.(data.auto);
      return data;
    } catch (e) {
      console.warn("Could not load videos settings", e);
    }
  }, [onModeChange]);

  useEffect(() => {
    load().then((data) => data && setForm({ auto: data.auto, youtube_url: data.youtube_url, exclude_shorts: data.exclude_shorts !== false }));
    // solo i canali YouTube (anche nascosti): sono gli unici da cui prendere i video
    fetch(`${API_ENDPOINTS.channels}?all=1`)
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setChannels(d.filter((c: Channel) => c.platform !== "twitch" && c.youtube_url)))
      .catch(() => {});
  }, [load]);

  // aggiorna l'anteprima quando esce un nuovo video
  useLiveUpdates("videos", load);

  const save = async (patch: Partial<typeof form> = {}) => {
    const body = { ...form, ...patch };
    setForm(body);
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(API_ENDPOINTS.videosSettings, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Salvataggio fallito");
      setSettings(data);
      onModeChange?.(data.auto);
      setMessage({ ok: true, text: data.auto ? "Modalità automatica attiva" : "Impostazioni salvate" });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Errore" });
      if (patch.auto) setForm((f) => ({ ...f, auto: false }));
    } finally {
      setSaving(false);
    }
  };

  const count = settings?.count ?? 3;

  return (
    <div className={`rounded-lg border p-4 md:p-5 transition-colors ${form.auto ? "border-primary/40 bg-primary/5" : "border-border bg-background/50"}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Youtube className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold flex items-center gap-2">
              Video automatici da YouTube
              {form.auto && (
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                  <Radio className="w-3 h-3" /> Live
                </span>
              )}
            </h3>
            <p className="text-xs md:text-sm text-muted-foreground">
              Prende in automatico gli ultimi {count} video del canale (quelli mostrati in home) e li aggiorna appena ne esce uno nuovo.
            </p>
          </div>
        </div>
        <Switch checked={form.auto} disabled={saving} onCheckedChange={(v) => save({ auto: v })} aria-label="Attiva video automatici" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 mt-4 items-end">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-foreground/80">Link canale YouTube</label>
            <input
              className={inputCls}
              value={form.youtube_url}
              onChange={(e) => setForm((f) => ({ ...f, youtube_url: e.target.value }))}
              placeholder="https://www.youtube.com/@nomecanale"
            />
          </div>
          {channels.length > 0 && (
            <div>
              <label className="block text-xs font-medium mb-1.5 text-foreground/80">…oppure scegli uno dei tuoi canali</label>
              <Select
                value={channels.find((c) => c.youtube_url && c.youtube_url === form.youtube_url)?.id.toString() ?? ""}
                onValueChange={(id) => {
                  const ch = channels.find((c) => c.id.toString() === id);
                  if (ch) setForm((f) => ({ ...f, youtube_url: ch.youtube_url }));
                }}
              >
                <SelectTrigger className="h-auto p-2.5 rounded-lg border-border bg-background/50 text-sm focus:ring-primary">
                  <SelectValue placeholder="Seleziona un canale" />
                </SelectTrigger>
                <SelectContent>
                  {channels
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id.toString()}>
                        {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none md:col-span-2">
            <input
              type="checkbox"
              className="w-4 h-4 accent-primary"
              checked={form.exclude_shorts}
              onChange={(e) => setForm((f) => ({ ...f, exclude_shorts: e.target.checked }))}
            />
            Escludi Shorts e live
          </label>
        </div>
        <button
          onClick={() => save()}
          disabled={saving || !form.youtube_url}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-medium transition-colors disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Salva
        </button>
      </div>

      {message && (
        <div className={`mt-3 flex items-center gap-2 text-sm ${message.ok ? "text-emerald-500" : "text-destructive"}`}>
          {message.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {message.text}
        </div>
      )}

      {form.auto && settings?.preview && settings.preview.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-foreground/80 mb-2">Ora in home:</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {settings.preview.map((v) => (
              <a key={v.id} href={`https://www.youtube.com/watch?v=${v.video_id}`} target="_blank" rel="noopener noreferrer" className="group block">
                <img src={v.thumbnail} alt="" className="w-full aspect-video object-cover rounded-md border border-border" />
                <p className="text-xs font-medium mt-1.5 line-clamp-2 group-hover:text-primary transition-colors">{v.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  {v.views && `${v.views} visualizzazioni · `}
                  {v.date && new Date(v.date).toLocaleDateString("it-IT")}
                </p>
              </a>
            ))}
          </div>
        </div>
      )}

      {form.auto && (
        <p className="mt-4 text-xs text-muted-foreground">
          Mentre la modalità automatica è attiva, i video inseriti a mano qui sotto restano salvati ma non vengono mostrati sul sito.
        </p>
      )}
    </div>
  );
}
