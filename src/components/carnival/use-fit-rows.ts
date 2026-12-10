"use client";

import { useEffect, useState } from "react";

/**
 * How many rows of a list fit on this screen without scrolling, between 5 and 100.
 * Heights are in pixels: `row` is one row, `other` is everything else on the page.
 * Returns 0 until the screen has been measured.
 */
export function useFitRows({ row, other, phoneRow, phoneOther }: { row: number; other: number; phoneRow: number; phoneOther: number }) {
  const [rows, setRows] = useState(0);
  useEffect(() => {
    const measure = () => {
      const phone = window.innerWidth < 768;
      const fit = Math.floor((window.innerHeight - (phone ? phoneOther : other)) / (phone ? phoneRow : row));
      setRows(Math.min(100, Math.max(5, fit)));
    };
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 250);
    };
    measure();
    window.addEventListener("resize", later);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", later);
    };
  }, [row, other, phoneRow, phoneOther]);
  return rows;
}
