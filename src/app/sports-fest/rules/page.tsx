import { redirect } from "next/navigation";

// The rules page is hidden. Old links and bookmarks go to the Sports Fest page.
export default function RulesPage() {
  redirect("/sports-fest");
}
