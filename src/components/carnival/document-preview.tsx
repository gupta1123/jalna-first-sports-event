"use client";

import { useState } from "react";
import { FileText, ImageIcon } from "lucide-react";
import { privateFileUrl } from "@/lib/carnival/api";
import { cn } from "@/lib/utils";

export type FileKind = "photo" | "age_proof" | "guardian_consent";

/**
 * The uploaded file as a picture. Images show as they are. A PDF, or anything that
 * cannot be drawn, shows a file icon instead, so there is never a broken image.
 */
export function FilePreview({
  kind,
  fileKey,
  label,
  className,
  fit = "cover",
}: {
  kind: FileKind;
  fileKey?: string;
  label: string;
  className?: string;
  fit?: "cover" | "contain";
}) {
  const [failedKey, setFailedKey] = useState("");
  const failed = !fileKey || failedKey === fileKey;
  const Icon = kind === "photo" ? ImageIcon : FileText;
  return (
    <div
      className={cn(
        "grid place-items-center overflow-hidden rounded-md border bg-muted/40",
        className,
      )}
    >
      {failed ? (
        <Icon aria-hidden="true" className="size-6 text-muted-foreground" />
      ) : (
        // Private files need the sign-in cookie, so they cannot go through next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={privateFileUrl(kind, fileKey)}
          alt={label}
          loading="lazy"
          onError={() => setFailedKey(fileKey)}
          className={cn(
            "size-full",
            fit === "contain" ? "object-contain" : "object-cover",
          )}
        />
      )}
    </div>
  );
}
