import { useEffect, useRef, useState } from "react";
import {
  Plus, Trash2, Upload, Calendar as CalendarIcon, Edit, Save, X, GripVertical, ArrowUpDown, Clock,
  Bold, Italic, Heading2, List, Link as LinkIcon, Quote, Eye, Pencil,
} from "lucide-react";
import { API_ENDPOINTS, API_URL } from "@/lib/api";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { MarkdownContent } from "@/components/ui/MarkdownContent";
import { formatEventDateRange, parseEventDate, toLocalDateTimeValue } from "@/lib/eventDate";
import { format, startOfDay } from "date-fns";
import { it } from "date-fns/locale";

type Event = {
  id?: number;
  title: string;
  description: string | null;
  date: string;
  end_date?: string | null;
  location: string | null;
  link: string | null;
  image?: string | null;
  display_order?: number;
};

const emptyForm: Omit<Event, "id"> = {
  title: "",
  description: null,
  date: "",
  end_date: null,
  location: null,
  link: null,
  image: null,
};

function buildDateTimeString(date: Date | undefined, hour: string, minute: string): string {
  if (!date) return "";
  const dateTime = new Date(date);
  dateTime.setHours(parseInt(hour, 10), parseInt(minute, 10), 0, 0);
  return toLocalDateTimeValue(dateTime);
}

type DateTimeFieldProps = {
  label?: string;
  date: Date | undefined;
  hour: string;
  minute: string;
  minDate?: Date;
  placeholder?: string;
  onDateChange: (date: Date | undefined) => void;
  onHourChange: (hour: string) => void;
  onMinuteChange: (minute: string) => void;
};

function DateTimeField({
  label,
  date,
  hour,
  minute,
  minDate,
  placeholder = "Seleziona data",
  onDateChange,
  onHourChange,
  onMinuteChange,
}: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-1.5">
      {label && <span className="block text-xs font-medium text-muted-foreground">{label}</span>}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start text-left font-normal h-auto px-3.5 py-2.5 bg-background hover:bg-background hover:text-foreground hover:border-primary/50"
            >
              <CalendarIcon className="mr-2 h-4 w-4 shrink-0 text-primary" />
              {date ? (
                <span className="truncate">{format(date, "d MMMM yyyy", { locale: it })}</span>
              ) : (
                <span className="text-muted-foreground">{placeholder}</span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              locale={it}
              selected={date}
              disabled={minDate ? { before: startOfDay(minDate) } : undefined}
              onSelect={(picked) => {
                onDateChange(picked);
                setOpen(false);
              }}
              initialFocus
            />
          </PopoverContent>
        </Popover>

        <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background">
          <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
          <Select value={hour} onValueChange={onHourChange}>
            <SelectTrigger className="border-0 h-auto p-0 w-10 focus:ring-0">
              <SelectValue placeholder="Ora" />
            </SelectTrigger>
            <SelectContent className="max-h-60 custom-scrollbar">
              {Array.from({ length: 24 }, (_, i) => {
                const val = i.toString().padStart(2, "0");
                return (
                  <SelectItem key={val} value={val}>
                    {val}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">:</span>
          <Select value={minute} onValueChange={onMinuteChange}>
            <SelectTrigger className="border-0 h-auto p-0 w-10 focus:ring-0">
              <SelectValue placeholder="Min" />
            </SelectTrigger>
            <SelectContent className="max-h-60 custom-scrollbar">
              {Array.from({ length: 60 }, (_, i) => {
                const val = i.toString().padStart(2, "0");
                return (
                  <SelectItem key={val} value={val}>
                    {val}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

export default function EventsManager() {
  const [items, setItems] = useState<Event[]>([]);
  const [form, setForm] = useState<Omit<Event, "id">>(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [tempItems, setTempItems] = useState<Event[]>([]);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [dropPosition, setDropPosition] = useState<"before" | "after">("before");

  const [isRangeMode, setIsRangeMode] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [selectedHour, setSelectedHour] = useState<string>("12");
  const [selectedMinute, setSelectedMinute] = useState<string>("00");

  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [endHour, setEndHour] = useState<string>("14");
  const [endMinute, setEndMinute] = useState<string>("00");

  const [descTab, setDescTab] = useState<"write" | "preview">("write");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const resetDateState = () => {
    setIsRangeMode(false);
    setSelectedDate(undefined);
    setSelectedHour("12");
    setSelectedMinute("00");
    setEndDate(undefined);
    setEndHour("14");
    setEndMinute("00");
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setDescTab("write");
    resetDateState();
  };

  const handleRangeToggle = (checked: boolean) => {
    setIsRangeMode(checked);
    if (!checked) {
      setEndDate(undefined);
      setForm((f) => ({ ...f, end_date: null }));
      return;
    }

    if (selectedDate && !endDate) {
      const nextDate = new Date(selectedDate);
      const startH = parseInt(selectedHour, 10);
      const nextH = Math.min(23, startH + 2).toString().padStart(2, "0");
      const nextM = selectedMinute;
      setEndDate(nextDate);
      setEndHour(nextH);
      setEndMinute(nextM);
      setForm((f) => ({ ...f, end_date: buildDateTimeString(nextDate, nextH, nextM) }));
    }
  };

  const updateStartDateTime = (nextDate: Date | undefined, nextHour: string, nextMinute: string) => {
    setSelectedDate(nextDate);
    setSelectedHour(nextHour);
    setSelectedMinute(nextMinute);
    const startStr = buildDateTimeString(nextDate, nextHour, nextMinute);

    setForm((f) => ({
      ...f,
      date: startStr,
    }));
  };

  const updateEndDateTime = (nextDate: Date | undefined, nextHour: string, nextMinute: string) => {
    setEndDate(nextDate);
    setEndHour(nextHour);
    setEndMinute(nextMinute);
    const endStr = buildDateTimeString(nextDate, nextHour, nextMinute);
    setForm((f) => ({
      ...f,
      end_date: endStr || null,
    }));
  };

  const isInvalidRange = Boolean(
    isRangeMode &&
      form.date &&
      form.end_date &&
      new Date(form.end_date).getTime() < new Date(form.date).getTime(),
  );

  const isFormInvalid =
    uploading ||
    !form.title.trim() ||
    !form.date ||
    (isRangeMode && !form.end_date) ||
    isInvalidRange;

  const insertMarkdown = (before: string, after = "", placeholder = "testo") => {
    const el = textareaRef.current;
    const current = form.description || "";
    if (!el) {
      setForm((f) => ({ ...f, description: `${current}${before}${placeholder}${after}` }));
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const nextValue = `${current.slice(0, start)}${before}${selected}${after}${current.slice(end)}`;
    setForm((f) => ({ ...f, description: nextValue }));

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const uploadImage = async (file: File) => {
    const formData = new FormData();
    formData.append("image", file);
    setUploading(true);
    try {
      const res = await fetch(API_ENDPOINTS.upload, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setForm((f) => ({ ...f, image: data.url }));
    } catch (e) {
      console.error("Upload failed", e);
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(API_ENDPOINTS.events);
        const data = await res.json();
        setItems(data || []);
      } catch (e) {
        console.warn("Could not load events", e);
      }
    };
    load();
  }, []);

  const add = async () => {
    if (isFormInvalid) return;
    const payload = {
      ...form,
      end_date: isRangeMode ? form.end_date || null : null,
    };

    try {
      const res = await fetch(API_ENDPOINTS.events, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setItems((s) => [...s, data]);
      resetForm();
    } catch (e) {
      setItems((s) => [...s, { ...payload, id: Date.now() }]);
      resetForm();
    }
  };

  const remove = async (id?: number) => {
    if (!id) return;
    try {
      await fetch(`${API_URL}/api/events/${id}`, { method: "DELETE" });
      setItems((s) => s.filter((it) => it.id !== id));
    } catch (e) {
      setItems((s) => s.filter((it) => it.id !== id));
    }
    if (editingId === id) resetForm();
  };

  const update = async (id: number, updatedData: Event) => {
    try {
      const res = await fetch(`${API_URL}/api/events/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData),
      });
      const data = await res.json();
      setItems((s) => s.map((it) => (it.id === id ? data : it)));
      resetForm();
    } catch (e) {
      console.error("Update failed", e);
    }
  };

  const startEdit = (item: Event) => {
    setEditingId(item.id || null);
    setDescTab("write");

    const parsedStart = parseEventDate(item.date);
    const parsedEnd = parseEventDate(item.end_date);

    setForm({
      ...item,
      end_date: parsedEnd ? toLocalDateTimeValue(parsedEnd) : null,
    });

    if (parsedStart) {
      setSelectedDate(parsedStart);
      setSelectedHour(parsedStart.getHours().toString().padStart(2, "0"));
      setSelectedMinute(parsedStart.getMinutes().toString().padStart(2, "0"));
    } else {
      setSelectedDate(undefined);
      setSelectedHour("12");
      setSelectedMinute("00");
    }

    if (parsedEnd) {
      setIsRangeMode(true);
      setEndDate(parsedEnd);
      setEndHour(parsedEnd.getHours().toString().padStart(2, "0"));
      setEndMinute(parsedEnd.getMinutes().toString().padStart(2, "0"));
    } else {
      setIsRangeMode(false);
      setEndDate(undefined);
      setEndHour("14");
      setEndMinute("00");
    }
  };

  const cancelEdit = () => {
    resetForm();
  };

  const saveEdit = () => {
    if (editingId && !isFormInvalid) {
      update(editingId, {
        ...(form as Event),
        end_date: isRangeMode ? form.end_date || null : null,
      });
    }
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const isUpperHalf = e.clientY < rect.top + rect.height * 0.35;
    const currentItems = isReordering ? tempItems : items;
    let insertIndex = index + (isUpperHalf ? 0 : 1);
    if (insertIndex > draggedIndex) {
      insertIndex -= 1;
    }

    if (insertIndex === draggedIndex) {
      setDropTargetIndex(null);
      return;
    }

    const lastIndex = currentItems.length - 1;
    if (insertIndex >= lastIndex) {
      setDropTargetIndex(lastIndex);
      setDropPosition("after");
      return;
    }

    setDropTargetIndex(insertIndex);
    setDropPosition("before");
  };

  const handleDrop = async () => {
    if (draggedIndex === null || dropTargetIndex === null) {
      setDraggedIndex(null);
      setDropTargetIndex(null);
      return;
    }

    let insertIndex = dropTargetIndex + (dropPosition === "after" ? 1 : 0);
    if (insertIndex > draggedIndex) {
      insertIndex -= 1;
    }

    if (insertIndex === draggedIndex) {
      setDraggedIndex(null);
      setDropTargetIndex(null);
      return;
    }

    const currentItems = isReordering ? tempItems : items;
    const newItems = [...currentItems];
    const [draggedItem] = newItems.splice(draggedIndex, 1);
    newItems.splice(insertIndex, 0, draggedItem);

    if (isReordering) {
      setTempItems(newItems);
    } else {
      setItems(newItems);
    }
    setDraggedIndex(null);
    setDropTargetIndex(null);
  };

  const startReordering = () => {
    setTempItems([...items]);
    setIsReordering(true);
  };

  const cancelReordering = () => {
    setTempItems([]);
    setIsReordering(false);
    setDraggedIndex(null);
    setDropTargetIndex(null);
  };

  const saveReordering = async () => {
    const updatedItems = tempItems.map((item, idx) => ({
      ...item,
      display_order: idx + 1,
    }));

    const reorderedItems = updatedItems.map((item) => ({
      id: item.id!,
      display_order: item.display_order!,
    }));

    try {
      await fetch(`${API_URL}/api/events/reorder`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: reorderedItems }),
      });
      setItems(updatedItems);
      setIsReordering(false);
      setTempItems([]);
      setDropTargetIndex(null);
    } catch (e) {
      console.error("Reorder failed", e);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <CalendarIcon className="w-5 h-5 text-primary" />
          </div>
          <h2 className="text-2xl font-semibold">Gestione Eventi</h2>
        </div>
        {!isReordering && items.length > 0 && (
          <button
            className="flex items-center gap-2 px-4 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors"
            onClick={startReordering}
          >
            <ArrowUpDown className="w-4 h-4" />
            <span className="text-sm font-medium">Riordina</span>
          </button>
        )}
      </div>

      {isReordering && (
        <div className="bg-primary/10 border border-primary/20 rounded-lg p-4 mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GripVertical className="w-5 h-5 text-primary" />
            <span className="text-sm font-medium text-primary">Modalità Riordina: Trascina gli elementi per cambiar ordine</span>
          </div>
          <div className="flex gap-2">
            <button
              className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-colors"
              onClick={saveReordering}
            >
              <Save className="w-4 h-4" />
              <span className="text-sm font-medium">Salva Ordine</span>
            </button>
            <button
              className="flex items-center gap-2 px-4 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors"
              onClick={cancelReordering}
            >
              <X className="w-4 h-4" />
              <span className="text-sm font-medium">Annulla</span>
            </button>
          </div>
        </div>
      )}

      {!isReordering && (
        <div className="bg-background/50 p-4 md:p-6 rounded-lg border border-border mb-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              className="px-4 py-3 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Titolo Evento *"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
            <input
              className="px-4 py-3 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Località (opzionale)"
              value={form.location || ""}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
            />
          </div>

          {/* Selezione Data: switch Data singola / Inizio - Fine */}
          <div className="p-3.5 md:p-4 rounded-lg border border-border bg-background/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium text-foreground/90 flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-primary" />
                Periodo evento *
              </span>
              <div className="flex items-center gap-2.5 text-xs md:text-sm select-none">
                <button
                  type="button"
                  onClick={() => handleRangeToggle(false)}
                  className={`transition-colors ${!isRangeMode ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Data singola
                </button>
                <Switch
                  checked={isRangeMode}
                  onCheckedChange={handleRangeToggle}
                  aria-label="Seleziona tra data singola e intervallo inizio-fine"
                />
                <button
                  type="button"
                  onClick={() => handleRangeToggle(true)}
                  className={`transition-colors ${isRangeMode ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Inizio – Fine
                </button>
              </div>
            </div>

            <div className={`grid grid-cols-1 ${isRangeMode ? "lg:grid-cols-2" : ""} gap-3`}>
              <DateTimeField
                label={isRangeMode ? "Inizio" : "Data e ora"}
                date={selectedDate}
                hour={selectedHour}
                minute={selectedMinute}
                placeholder={isRangeMode ? "Data di inizio" : "Seleziona data"}
                onDateChange={(d) => updateStartDateTime(d, selectedHour, selectedMinute)}
                onHourChange={(h) => updateStartDateTime(selectedDate, h, selectedMinute)}
                onMinuteChange={(m) => updateStartDateTime(selectedDate, selectedHour, m)}
              />

              {isRangeMode && (
                <DateTimeField
                  label="Fine"
                  date={endDate}
                  hour={endHour}
                  minute={endMinute}
                  minDate={selectedDate}
                  placeholder="Data di fine"
                  onDateChange={(d) => updateEndDateTime(d, endHour, endMinute)}
                  onHourChange={(h) => updateEndDateTime(endDate, h, endMinute)}
                  onMinuteChange={(m) => updateEndDateTime(endDate, endHour, m)}
                />
              )}
            </div>

            {isInvalidRange && (
              <p className="text-xs text-destructive">
                La data e l'ora di fine devono essere successive o uguali a quelle di inizio.
              </p>
            )}
          </div>

          <input
            className="w-full px-4 py-3 rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="Link (opzionale)"
            value={form.link || ""}
            onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))}
          />

          {/* Descrizione con supporto Markdown e custom-scrollbar */}
          <div className="rounded-lg border border-border bg-background overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-muted/30">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDescTab("write")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    descTab === "write" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Scrivi
                </button>
                <button
                  type="button"
                  onClick={() => setDescTab("preview")}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    descTab === "preview" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Anteprima
                </button>
              </div>

              {descTab === "write" && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => insertMarkdown("**", "**", "grassetto")}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Grassetto (**testo**)"
                    aria-label="Grassetto"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("*", "*", "corsivo")}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Corsivo (*testo*)"
                    aria-label="Corsivo"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("## ", "", "Titolo")}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Titolo (## Titolo)"
                    aria-label="Titolo"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("- ", "", "Elemento elenco")}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Elenco (- elemento)"
                    aria-label="Elenco puntato"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("[", "](https://)", "testo link")}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Link ([testo](url))"
                    aria-label="Inserisci link"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertMarkdown("> ", "", "citazione")}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Citazione (> testo)"
                    aria-label="Citazione"
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {descTab === "write" ? (
              <textarea
                ref={textareaRef}
                className="w-full min-h-[120px] max-h-72 px-4 py-3 bg-background focus:outline-none resize-y overflow-y-auto custom-scrollbar text-sm"
                placeholder="Descrizione evento (supporta Markdown: **grassetto**, *corsivo*, # titolo, - lista, [link](https://...))"
                rows={4}
                value={form.description || ""}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            ) : (
              <div className="min-h-[120px] max-h-72 px-4 py-3 overflow-y-auto custom-scrollbar">
                {form.description?.trim() ? (
                  <MarkdownContent content={form.description} />
                ) : (
                  <p className="text-sm text-muted-foreground italic">Nessuna descrizione da visualizzare.</p>
                )}
              </div>
            )}

            <div className="px-3 py-1.5 border-t border-border/60 bg-muted/20 text-[11px] text-muted-foreground">
              Markdown supportato: <code>**grassetto**</code> · <code>*corsivo*</code> · <code>## titolo</code> · <code>- lista</code> · <code>[link](https://...)</code>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 px-4 py-2 bg-muted hover:bg-muted/80 rounded-lg cursor-pointer transition-colors border border-border">
              <Upload className="w-4 h-4" />
              <span className="text-sm font-medium">
                {uploading ? "Caricamento..." : "Carica Immagine"}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0])}
                className="hidden"
                disabled={uploading}
              />
            </label>
            {form.image && (
              <div className="flex items-center gap-2 px-3 py-2 bg-primary/10 rounded-lg border border-primary/20">
                <OptimizedImage src={form.image} alt="Preview" className="w-8 h-8 rounded object-cover" loading="eager" decoding="async" fetchPriority="low" width={32} height={32} />
                <span className="text-xs text-primary font-medium">Immagine caricata</span>
              </div>
            )}
            {editingId ? (
              <>
                <button
                  className="flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ml-auto"
                  onClick={saveEdit}
                  disabled={isFormInvalid}
                >
                  <Save className="w-4 h-4" />
                  Salva Modifiche
                </button>
                <button
                  className="flex items-center gap-2 px-6 py-3 bg-muted hover:bg-muted/80 rounded-lg font-medium transition-colors"
                  onClick={cancelEdit}
                >
                  <X className="w-4 h-4" />
                  Annulla
                </button>
              </>
            ) : (
              <button
                className="flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ml-auto"
                onClick={add}
                disabled={isFormInvalid}
              >
                <Plus className="w-4 h-4" />
                Aggiungi Evento
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-3">
        {items.length === 0 ? (
          <div className="text-center py-12 text-foreground/50">
            <CalendarIcon className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>Nessun evento ancora. Aggiungine uno!</p>
          </div>
        ) : (
          (isReordering ? tempItems : items).map((it, index) => (
            <div key={it.id}>
              {isReordering && dropTargetIndex === index && dropPosition === "before" && draggedIndex !== index && (
                <div className="reorder-placeholder" />
              )}
              <div
                draggable={isReordering}
                onDragStart={() => isReordering && handleDragStart(index)}
                onDragOver={(e) => isReordering && handleDragOver(e, index)}
                onDrop={() => isReordering && handleDrop()}
                onDragEnd={() => {
                  setDraggedIndex(null);
                  setDropTargetIndex(null);
                }}
                className={`reorder-item flex items-center justify-between bg-background/50 hover:bg-background/80 p-4 rounded-lg border border-border transition-colors group ${
                  draggedIndex === index && dropTargetIndex !== null ? "reorder-item-ghost" : ""
                } ${isReordering ? "cursor-move" : ""}`}
              >
              <div className="flex items-center gap-4 flex-1 min-w-0">
                {isReordering && (
                  <div className="cursor-move">
                    <GripVertical className="w-5 h-5 text-muted-foreground" />
                  </div>
                )}
                {!isReordering && (
                  <div className="cursor-move opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    <GripVertical className="w-5 h-5 text-muted-foreground" />
                  </div>
                )}
                {it.image ? (
                  <OptimizedImage src={it.image} alt={it.title} className="w-20 h-20 rounded-lg object-cover border-2 border-primary/20 shrink-0" loading="lazy" decoding="async" fetchPriority="low" width={80} height={80} />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-muted flex items-center justify-center shrink-0">
                    <CalendarIcon className="w-8 h-8 text-muted-foreground" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-lg">{it.title}</div>
                  <div className="text-sm text-foreground/60 mt-1">
                    {formatEventDateRange(it.date, it.end_date)}
                  </div>
                  {it.location && (
                    <div className="text-xs text-foreground/50 mt-1">📍 {it.location}</div>
                  )}
                  {it.description && (
                    <div className="mt-2 max-h-24 overflow-y-auto custom-scrollbar pr-1.5">
                      <MarkdownContent content={it.description} className="text-xs text-foreground/75" />
                    </div>
                  )}
                </div>
              </div>
              {!isReordering && (
                <div className="flex items-center gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
                  <button
                    className="flex items-center gap-2 px-3 py-2 md:px-4 text-primary hover:bg-primary/10 rounded-lg transition-colors"
                    onClick={() => startEdit(it)}
                  >
                    <Edit className="w-4 h-4" />
                    <span className="text-sm font-medium hidden sm:inline">Modifica</span>
                  </button>
                  <button
                    className="flex items-center gap-2 px-3 py-2 md:px-4 text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                    onClick={() => remove(it.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="text-sm font-medium hidden sm:inline">Rimuovi</span>
                  </button>
                </div>
              )}
              </div>
              {isReordering && dropTargetIndex === index && dropPosition === "after" && draggedIndex !== index && (
                <div className="reorder-placeholder" />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
