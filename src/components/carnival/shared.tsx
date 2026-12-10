"use client";

import { cn } from "@/lib/utils";
import Link from "next/link";
import {
  Children,
  isValidElement,
  useId,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, Loader2, RefreshCw, CircleCheck, CircleMinus, CircleX, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CarnivalError, errorMessage } from "@/lib/carnival/api";
import { useEventsT } from "./i18n";

export function Field({
  label,
  hint,
  children,
  required,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      <span>
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            {" "}
            *
          </span>
        )}
      </span>
      {children}
      {hint && (
        <span className="text-xs font-normal text-muted-foreground">
          {hint}
        </span>
      )}
    </label>
  );
}

export function NativeSelect({
  label,
  value,
  onChange,
  children,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const emptyValue = "__carnival_empty_option__";
  const options = Children.toArray(children).filter(
    isValidElement<{
      value?: string;
      disabled?: boolean;
      children?: ReactNode;
    }>,
  );
  const optionText = (node: ReactNode): string =>
    Children.toArray(node)
      .map((child): string =>
        typeof child === "string" || typeof child === "number"
          ? String(child)
          : isValidElement<{ children?: ReactNode }>(child)
            ? optionText(child.props.children)
            : "",
      )
      .join("");
  return (
    <Select
      value={value || emptyValue}
      onValueChange={(next) => onChange(next === emptyValue ? "" : next)}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} className={cn("min-w-0", className ?? "w-full")}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => {
          const optionValue =
            option.props.value ?? optionText(option.props.children);
          return (
            <SelectItem
              key={optionValue || emptyValue}
              value={optionValue || emptyValue}
              disabled={option.props.disabled}
            >
              {option.props.children}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

const BADGE_TONES = {
  good: { Icon: CircleCheck, className: "border-status-ok/30 bg-status-ok/10 text-status-ok" },
  waiting: { Icon: Clock, className: "border-status-warn/30 bg-status-warn/10 text-status-warn" },
  bad: { Icon: CircleX, className: "border-destructive/30 bg-destructive/10 text-destructive" },
  neutral: { Icon: CircleMinus, className: "border-border bg-muted text-muted-foreground" },
};

const BADGE_VALUES: Record<string, keyof typeof BADGE_TONES> = {
  approved: "good", accepted: "good", paid: "good", confirmed: "good", confirmed_paid: "good", confirmed_free: "good",
  pending: "waiting", pending_review: "waiting", processing: "waiting", submitted: "waiting", created: "waiting", unpaid: "waiting", rules_pending: "waiting",
  rejected: "bad", withdrawn: "bad", expired: "bad", failed: "bad", cancelled: "bad",
};

export function StateBadge({ value, label }: { value: string; label?: string }) {
  const { status } = useEventsT();
  const { Icon, className } = BADGE_TONES[BADGE_VALUES[value] ?? "neutral"];
  return (
    <Badge variant="outline" className={`gap-1 whitespace-normal ${className}`}>
      <Icon aria-hidden="true" />
      {label ?? status(value)}
    </Badge>
  );
}

export function Busy({ label }: { label?: string }) {
  const { t } = useEventsT();
  return (
    <div
      role="status"
      className="flex min-h-40 items-center justify-center gap-3 text-muted-foreground"
    >
      <Loader2 className="size-5 animate-spin" />
      {label ?? t("common.loading")}
    </div>
  );
}

export function ErrorPanel({
  error,
  retry,
  loginPath,
}: {
  error: unknown;
  retry?: () => void;
  loginPath?: string;
}) {
  const { t } = useEventsT();
  const auth = error instanceof CarnivalError && error.status === 401;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4" role="alert">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
          <p>{errorMessage(error)}</p>
        </div>
        <div className="flex gap-2">
          {auth && (
            <Button asChild>
              <Link
                href={`/login?next=${encodeURIComponent(loginPath ?? "/sports-fest/my-registrations")}`}
              >
                {t("common.signIn")}
              </Link>
            </Button>
          )}
          {retry && (
            <Button variant="outline" onClick={retry}>
              <RefreshCw className="size-4" />
              {t("common.retry")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && (
        <p className="max-w-lg text-sm text-muted-foreground">{description}</p>
      )}
      {children}
    </div>
  );
}

export function ConfirmAction({
  open,
  onClose,
  title,
  description,
  actionLabel,
  reasonRequired = false,
  destructive = false,
  suggestions = [],
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  actionLabel: string;
  reasonRequired?: boolean;
  destructive?: boolean;
  /** Reasons offered as one-tap choices above the box. */
  suggestions?: string[];
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reasonId = useId();
  const { t } = useEventsT();
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !busy) {
          setReason("");
          setError("");
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await onConfirm(reason.trim());
              setReason("");
              onClose();
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
          className="grid gap-4"
        >
          <div className="grid gap-2">
            <label htmlFor={reasonId} className="text-sm font-medium">
              {t(reasonRequired ? "common.reasonRequired" : "common.reasonOptional")}
            </label>
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((text) => (
                  <button key={text} type="button" disabled={busy} aria-pressed={reason === text} onClick={() => setReason(text)} className="rounded-full border px-2.5 py-1 text-left text-xs hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10">
                    {text}
                  </button>
                ))}
              </div>
            )}
            <Textarea
              id={reasonId}
              // Without this the first suggestion takes the focus and looks already chosen.
              autoFocus={suggestions.length > 0}
              required={reasonRequired}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busy}
              maxLength={1000}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={busy || (reasonRequired && !reason.trim())}
              variant={destructive ? "destructive" : "default"}
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
