import type { Ref } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X, ExternalLink } from "lucide-react";

type VideoModalProps = {
  /** URL del player da incorporare (YouTube, Twitch...) */
  embedSrc: string | null;
  /** Link "Apri sulla piattaforma" */
  externalUrl?: string | null;
  externalLabel?: string;
  title?: string;
  subtitle?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  iframeRef?: Ref<HTMLIFrameElement>;
};

/** Player "semi fullscreen" (YouTube o Twitch): video grande in un modal sopra la pagina */
export function VideoModal({ embedSrc, externalUrl, externalLabel = "Apri su YouTube", title, subtitle, open, onOpenChange, iframeRef }: VideoModalProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-background/85 backdrop-blur-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-[100] w-[min(94vw,calc((100svh-9rem)*16/9),1600px)] -translate-x-1/2 -translate-y-1/2 glass-card rounded-2xl overflow-hidden shadow-2xl glow-orange focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-300"
        >
          <div className="flex items-center justify-between gap-4 px-4 md:px-5 py-3 border-b border-border/50">
            <div className="min-w-0">
              {subtitle && <span className="text-primary font-medium text-xs uppercase tracking-wider">{subtitle}</span>}
              <DialogPrimitive.Title className="font-display font-semibold text-base md:text-lg line-clamp-1">
                {title || "Video"}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">Riproduzione del video in formato grande</DialogPrimitive.Description>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {externalUrl && (
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                  title={externalLabel}
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              )}
              <DialogPrimitive.Close
                className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Chiudi"
              >
                <X className="w-5 h-5" />
                <span className="sr-only">Chiudi</span>
              </DialogPrimitive.Close>
            </div>
          </div>
          <div className="relative aspect-video bg-black">
            {open && embedSrc && (
              <iframe
                ref={iframeRef}
                src={embedSrc}
                title={title || "Video"}
                className="absolute inset-0 w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
