"use client";

import Cookies from "js-cookie";

export async function signOut() {
  try {
    await fetch("/logout", { method: "POST" });
  } catch {
    // Clear the browser session even when the logout request cannot complete.
  } finally {
    Cookies.remove("ss_token", { path: "/" });
    window.location.href = "/sports-fest";
  }
}
