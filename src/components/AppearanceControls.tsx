"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccent, type Accent } from "@/hooks/use-accent";
import { tr, type Lang } from "@/lib/i18n";

const accents: Accent[] = [
  "default",
  "violet",
  "blue",
  "green",
  "orange",
  "rose",
];

export function AppearanceControls({ lang = "en" }: { lang?: Lang }) {
  const { theme, setTheme } = useTheme();
  const { accent, setAccent } = useAccent();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
      <Select
        value={accent}
        onValueChange={(value) => setAccent(value as Accent)}
      >
        <SelectTrigger
          aria-label={tr(lang, "topbar.accent.label")}
          className="w-[110px] sm:w-[130px]"
        >
          <SelectValue placeholder={tr(lang, "topbar.accent.label")} />
        </SelectTrigger>
        <SelectContent>
          {accents.map((value) => (
            <SelectItem key={value} value={value}>
              {tr(lang, `topbar.accent.${value}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        aria-label={tr(lang, "topbar.theme.toggle")}
        title={tr(lang, "topbar.theme.toggle")}
      >
        {mounted ? (
          theme === "dark" ? (
            <Sun className="size-5" />
          ) : (
            <Moon className="size-5" />
          )
        ) : (
          <span className="block size-5" />
        )}
      </Button>
    </div>
  );
}
