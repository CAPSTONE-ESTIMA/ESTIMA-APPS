"use client";

import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface PunchNoteDialogAction {
  id: string;
  label: string;
  variant?: "default" | "outline";
  /** Minimum note length for this action (0 = optional). */
  minLength: number;
  onSubmit: (notes: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}

interface PunchNoteDialogProps {
  title: string;
  subtitle: string;
  label: string;
  placeholder: string;
  context?: React.ReactNode;
  actions: PunchNoteDialogAction[];
  onClose: () => void;
}

/** Small modal with one notes field and one or more outcome buttons (rework / verification). */
export function PunchNoteDialog({ title, subtitle, label, placeholder, context, actions, onClose }: PunchNoteDialogProps) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function run(action: PunchNoteDialogAction) {
    const text = notes.trim();
    if (text.length < action.minLength) {
      setError(`Catatan minimal ${action.minLength} karakter untuk "${action.label}".`);
      return;
    }
    setBusy(action.id);
    setError(null);
    const res = await action.onSubmit(text);
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="punch-note-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-md border border-border bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{subtitle}</p>
            <h2 id="punch-note-title" className="text-base font-semibold text-foreground">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            aria-label="Tutup"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-3 px-5 py-4">
          {context}
          <div>
            <label htmlFor="punch-note" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-700">
              {label}
            </label>
            <textarea
              id="punch-note"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={placeholder}
              maxLength={1000}
              className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={Boolean(busy)}>
            Batal
          </Button>
          {actions.map((action) => (
            <Button
              key={action.id}
              type="button"
              size="sm"
              variant={action.variant ?? "default"}
              disabled={Boolean(busy)}
              onClick={() => run(action)}
              data-testid={`punch-note-${action.id}`}
            >
              {busy === action.id && <Loader2 className="size-3.5 animate-spin" />}
              {action.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
