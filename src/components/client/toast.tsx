"use client";

/**
 * External dependencies
 */
import { useEffect, useState } from "react";

/**
 * Internal dependencies
 */
import { cn } from "@/lib/utils";

type Toast = { id: number; text: string; tone: "error" | "info" };

let listeners: ((t: Toast) => void)[] = [];
let seq = 0;

export function toast(text: string, tone: Toast["tone"] = "info") {
  const t = { id: ++seq, text, tone };
  listeners.forEach((l) => l(t));
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const listener = (t: Toast) => {
      setItems((list) => [...list, t]);
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), 5000);
    };
    listeners.push(listener);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={cn("pointer-events-auto max-w-md rounded-md border px-4 py-2.5 text-sm card-hero", t.tone === "error" ? "border-destructive/40 bg-card text-destructive" : "border-border bg-card")}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
