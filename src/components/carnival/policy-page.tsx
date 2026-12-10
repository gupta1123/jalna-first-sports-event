"use client";

import { useState, type ReactNode } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { carnivalSWRConfig, errorMessage, getRegistrationPolicy, uploadCarnivalFile } from "@/lib/carnival/api";
import { useEventsT } from "./i18n";
import { Busy, ErrorPanel, Field } from "./shared";
import styles from "./policy-page.module.css";

function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

/** The three things that happen to the document, in order. */
const STEPS = [
  {
    key: "policy.step1",
    art: (
      <>
        <path data-fill d="M11 6h18l8 8v28H11z" />
        <path d="M29 6v8h8M24 34V22M18 27l6-6 6 6" />
      </>
    ),
  },
  {
    key: "policy.step2",
    art: (
      <>
        <rect x="13" y="5" width="22" height="38" rx="4" />
        <path d="M19 13h10M19 19h10" />
        <rect data-fill x="18" y="26" width="12" height="11" rx="2" />
        <path d="M21 31l2.5 2.5L28 29" />
      </>
    ),
  },
  {
    key: "policy.step3",
    art: (
      <>
        <rect x="5" y="11" width="38" height="27" rx="4" />
        <path d="M11 20h13M11 26h9" />
        <circle data-fill cx="33" cy="27" r="7" />
        <path d="M30 27l2 2 4-4" />
      </>
    ),
  },
];

export function PolicyView() {
  const policy = useSWR("carnival-policy", getRegistrationPolicy, carnivalSWRConfig);
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const [dragging, setDragging] = useState(false);
  const { t } = useEventsT();
  if (policy.error) return <ErrorPanel error={policy.error} retry={() => policy.mutate()} />;
  if (!policy.data) return <Busy />;
  const document = policy.data.policyDocument;

  const choose = (next: File | null) => {
    setError(next && (next.size > 8 * 1024 * 1024 || next.type !== "application/pdf") ? t("policy.errFile") : "");
    setFile(next);
  };
  const valid = Boolean(file) && file!.type === "application/pdf" && file!.size <= 8 * 1024 * 1024;

  async function publish() {
    if (!file || !valid || busy) return;
    setBusy(true);
    setError("");
    try {
      await uploadCarnivalFile("registration-policy", file, { version: version.trim(), reason: reason.trim() }, "PUT");
      await policy.mutate();
      setFile(null);
      setVersion("");
      setReason("");
      setInputKey((key) => key + 1);
      toast.success(t("policy.activated"));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <section className={styles.intro} aria-labelledby="policy-what">
        <h2 id="policy-what" className="font-semibold">{t("policy.what")}</h2>
        <p className="text-sm text-muted-foreground">{t("policy.whatText")}</p>
        <ol className={styles.steps}>
          {STEPS.map((step) => (
            <li key={step.key}>
              <Art>{step.art}</Art>
              <span>{t(step.key)}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="policy-current">
          <h2 id="policy-current" className="font-semibold">{t("policy.current")}</h2>
          <div className={styles.sheet} data-empty={!document || undefined}>
            <span className={styles.badge}>{document ? "PDF" : "—"}</span>
            <p className="font-semibold break-all">{document ? document.fileName : t("policy.none")}</p>
            {document && <p className="text-xs text-muted-foreground">{Math.ceil(document.size / 1024)} KB</p>}
          </div>
          <dl className="text-sm">
            <dt className="text-muted-foreground">{t("policy.version")}</dt>
            <dd className="font-medium break-all">{policy.data.consentPolicyVersion}</dd>
          </dl>
          {document && (
            <Button asChild variant="outline">
              <a target="_blank" rel="noopener noreferrer" href="/api/carnival/v1/registration-policy/document">
                {t("policy.read")}
              </a>
            </Button>
          )}
        </section>

        <form
          className={styles.card}
          aria-labelledby="policy-new"
          onSubmit={(event) => {
            event.preventDefault();
            void publish();
          }}
        >
          <h2 id="policy-new" className="font-semibold">{t("policy.upload")}</h2>
          <label
            className={styles.drop}
            data-active={dragging || undefined}
            data-chosen={file ? true : undefined}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (!busy) choose(event.dataTransfer.files[0] ?? null);
            }}
          >
            <input key={inputKey} type="file" accept="application/pdf" className="sr-only" disabled={busy} onChange={(event) => choose(event.target.files?.[0] ?? null)} />
            <span className="text-sm font-semibold break-all">{file ? file.name : t("policy.drop")}</span>
            <span className="text-xs text-muted-foreground">{t("policy.pdfHint")}</span>
          </label>
          <Field label={t("policy.version")} required>
            <Input maxLength={100} required value={version} onChange={(e) => setVersion(e.target.value)} disabled={busy} placeholder={t("policy.versionPlaceholder")} />
          </Field>
          <Field label={t("policy.reason")} required>
            <Textarea required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} disabled={busy} />
          </Field>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button className="self-start" disabled={busy || !valid || !reason.trim() || !version.trim()}>
            {busy ? t("common.uploading") : t("policy.activate")}
          </Button>
        </form>
      </div>
    </div>
  );
}
