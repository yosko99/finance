"use client";

/**
 * External dependencies
 */
import { Loader2 } from "lucide-react";
import { type ReactNode, useState, useTransition } from "react";

/**
 * Internal dependencies
 */
import type { ActionResult } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTrigger } from "@/components/ui/dialog";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { toast } from "./toast";

export function FormDialog({ trigger, title, description, action, submitLabel, children, className, done, open: openProp, onOpenChange }: {
  trigger?: ReactNode;
  title: string;
  description?: string;
  action: (fd: FormData) => Promise<ActionResult>;
  submitLabel?: string;
  children: ReactNode;
  className?: string;
  done?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setError(null);
      }}
    >
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className={className}>
        <DialogHeader title={title} description={description} />
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(async () => {
              const res = await action(fd);
              if ("error" in res) {
                setError(res.error);
              } else {
                setOpen(false);
                setError(null);
                if (res.message || done) {
                  toast(res.message ?? done ?? "");
                }
              }
            });
          }}
        >
          {children}
          {error ? (
            <p role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              {submitLabel ?? t("Save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ActionButton({ action, children, confirm, done, variant = "outline", size = "sm", className, title }: {
  action: () => Promise<ActionResult>;
  children: ReactNode;
  confirm?: string;
  done?: string;
  variant?: "default" | "secondary" | "outline" | "ghost" | "destructive" | "link";
  size?: "default" | "sm" | "icon" | "icon-sm";
  className?: string;
  title?: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn(className)}
      disabled={pending}
      title={title}
      aria-label={title}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) {
          return;
        }
        startTransition(async () => {
          const res = await action();
          if ("error" in res) {
            toast(res.error, "error");
          } else if (res.message || done) {
            toast(res.message ?? done ?? "");
          }
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : children}
    </Button>
  );
}
