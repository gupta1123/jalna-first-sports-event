"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  carnivalAction,
  errorMessage,
  requestCarnival,
  uploadCarnivalFile,
} from "@/lib/carnival/api";
import {
  athleteChanges,
  editableDetails,
  playerName,
} from "@/lib/carnival/model";
import type { Athlete } from "@/lib/carnival/types";
import { Field } from "./shared";
import { useEventsT } from "./i18n";

export function AthleteEditor({
  athlete,
  registrationId,
  admin,
  onClose,
  onSaved,
}: {
  athlete: Athlete;
  registrationId: string;
  admin: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [initial] = useState(() => editableDetails(athlete));
  const [values, setValues] = useState(initial);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t, status, date } = useEventsT();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {t("editor.title", { name: playerName(athlete) })}
          </SheetTitle>
          <SheetDescription>{t("editor.desc")}</SheetDescription>
        </SheetHeader>
        <form
          className="grid gap-4 p-4 pt-0"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const changes = athleteChanges(initial, values);
            if (!Object.keys(changes).length) {
              setError(t("editor.noChange"));
              return;
            }
            setBusy(true);
            setError("");
            try {
              if (admin)
                await carnivalAction("editRoster", {
                  id: registrationId,
                  athleteId: athlete.athleteId,
                  changes,
                  reason: reason.trim(),
                });
              else
                await requestCarnival(
                  `/athletes/${encodeURIComponent(athlete.athleteId)}`,
                  {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ changes, reason: reason.trim() }),
                  },
                );
              await onSaved();
              toast.success(t("editor.saved"));
              onClose();
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} className="grid gap-4">
            <div className="grid gap-4">
              {(
                [
                  { key: "first", type: "text" },
                  { key: "last", type: "text" },
                  { key: "mobile", type: "tel" },
                  { key: "school", type: "text" },
                  { key: "team", type: "text" },
                ] as const
              ).map((field) => (
                <Field key={field.key} label={t(`field.${field.key}`)}>
                  <Input
                    type={field.type}
                    required={["first", "last", "mobile"].includes(field.key)}
                    value={values[field.key]}
                    onChange={(e) =>
                      setValues({ ...values, [field.key]: e.target.value })
                    }
                  />
                </Field>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {t("editor.fixed", {
                dob: date(athlete.dob.slice(0, 10)),
                gender: status(athlete.gender.toLowerCase()),
              })}
            </p>
            <div className="flex flex-wrap gap-5">
              {(["captain", "substitute"] as const).map((key) => (
                <label className="flex items-center gap-2 text-sm" key={key}>
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-primary"
                    checked={values[key]}
                    onChange={(e) =>
                      setValues({ ...values, [key]: e.target.checked })
                    }
                  />
                  {t(`field.${key}`)}
                </label>
              ))}
            </div>
            <Field label={t("editor.reason")} required>
              <Textarea
                required
                value={reason}
                maxLength={1000}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <SheetFooter className="p-0">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
            <Button disabled={busy || !reason.trim()}>
              {busy ? t("common.saving") : t("editor.save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function ReplaceAthleteFile({
  athlete,
  registrationId,
  kind,
  admin = false,
  onSaved,
}: {
  athlete: Athlete;
  registrationId: string;
  kind: "age-proof" | "guardian-consent" | "photo";
  admin?: boolean;
  onSaved: () => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { t } = useEventsT();
  return (
    <form
      className="grid gap-2 rounded-md border p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!file || busy) return;
        setBusy(true);
        setError("");
        try {
          await uploadCarnivalFile(
            `athletes/${encodeURIComponent(athlete.athleteId)}/${kind}`,
            file,
            { registrationId, ...(admin ? { reason } : {}) },
            "PUT",
          );
          setFile(null);
          await onSaved();
          toast.success(t("replace.done"));
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="text-sm font-medium">{t(`replace.${kind}`)}</p>
      <Input
        type="file"
        aria-label={t("replace.aria", { name: playerName(athlete) })}
        accept={
          kind === "photo"
            ? "image/jpeg,image/png,image/webp"
            : "application/pdf,image/jpeg,image/png"
        }
        required
        disabled={busy}
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
      />
      {admin && (
        <Input
          aria-label={t("replace.reason")}
          placeholder={t("replace.reason")}
          required
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button size="sm" variant="outline" disabled={busy || !file}>
        {busy ? t("common.uploading") : t("replace.upload")}
      </Button>
    </form>
  );
}
