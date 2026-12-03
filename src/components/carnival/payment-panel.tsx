"use client";

import { useState } from "react";
import { CreditCard, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  errorMessage,
  payForRegistration,
  refreshPayment,
  type PaymentOutcome,
} from "@/lib/carnival/api";
import { money, paymentMessage, paymentOf } from "@/lib/carnival/model";
import type { CarnivalRegistration } from "@/lib/carnival/types";

export function PaymentPanel({
  entry,
  refresh,
}: {
  entry: CarnivalRegistration;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<"pay" | "check" | null>(null);
  const [error, setError] = useState("");
  const info = paymentOf(entry);
  const canCheck =
    Boolean(entry.paymentInfo) && (info.state === "processing" || info.canPay);
  const run = async (
    kind: "pay" | "check",
    task: () => Promise<PaymentOutcome>,
  ) => {
    if (busy) return;
    setBusy(kind);
    setError("");
    try {
      const result = await task();
      if (result.paymentStatus === "paid") toast.success("Payment received.");
      else if (result.paymentStatus === "processing")
        toast.info("Your payment is being confirmed.");
      else if (kind === "check") toast.info("No completed payment was found.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      try {
        await refresh();
      } catch {
        setError(
          "Payment status could not be refreshed. Refresh this entry before paying again.",
        );
      } finally {
        setBusy(null);
      }
    }
  };
  if (info.state === "free")
    return (
      <p className="text-sm text-muted-foreground">
        Free entry. There is nothing to pay.
      </p>
    );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Entry fee</p>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xl font-semibold">
              {entry.fee === 0 ? "Free entry" : money(entry.fee)}
            </p>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {paymentMessage(info, entry)}
          </p>
          {info.reference && (
            <p className="mt-1 break-all text-xs text-muted-foreground">
              Payment reference: {info.reference}
            </p>
          )}
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {canCheck && (
            <Button
              variant="outline"
              disabled={Boolean(busy)}
              onClick={() => run("check", () => refreshPayment(entry.id))}
            >
              {busy === "check" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Check payment
            </Button>
          )}
          {info.canPay && (
            <Button
              disabled={Boolean(busy)}
              onClick={() => run("pay", () => payForRegistration(entry.id))}
            >
              {busy === "pay" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CreditCard className="size-4" />
              )}
              {busy === "pay"
                ? "Opening payment…"
                : info.state === "failed"
                  ? `Try again · ${money(entry.fee)}`
                  : `Pay ${money(entry.fee)}`}
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
