import Image from "next/image";
import { Trophy } from "lucide-react";

/**
 * Decorative right-hand panel for the login card: a photo from the Jalna
 * sports meet. Light mode shows the colour photo (Sports1), dark mode the
 * black-and-white one (Sports2). The theme is a `dark` class on <html>
 * (next-themes), so CSS picks the photo and there is no hydration flash.
 */
export function LoginSportsPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-muted md:block" aria-hidden="true">
      <Image
        src="/Sports1.png"
        alt=""
        fill
        priority
        sizes="(min-width: 768px) 448px, 0px"
        className="object-cover object-[45%_center] dark:hidden"
      />
      <Image
        src="/Sports2.png"
        alt=""
        fill
        priority
        sizes="(min-width: 768px) 448px, 0px"
        className="hidden object-cover object-[45%_center] brightness-75 dark:block"
      />

      {/* Fade at the bottom so the badge stays readable over the photo */}
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />

      <div className="absolute inset-x-0 bottom-6 flex justify-center px-6">
        <div className="flex items-center gap-2 rounded-lg bg-zinc-950/75 px-4 py-2 text-zinc-50 shadow-lg backdrop-blur-sm">
          <Trophy className="h-5 w-5 text-amber-400" />
          <span className="text-lg font-semibold tracking-tight">Jalna First Sports Event</span>
        </div>
      </div>
    </div>
  );
}
