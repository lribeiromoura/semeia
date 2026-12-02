"use client";

import { useCallback, useEffect, useState } from "react";

export type ReaderFontScale = "sm" | "md" | "lg" | "xl";

const STORAGE_KEY = "semeia:reader-font-scale";
const SCALES: readonly ReaderFontScale[] = ["sm", "md", "lg", "xl"];

export const READER_SCALE_CLASSES: Record<ReaderFontScale, string> = {
  sm: "text-base leading-[1.75]",
  md: "text-lg leading-[1.85]",
  lg: "text-xl leading-[1.9]",
  xl: "text-[1.375rem] leading-[1.95]",
};

export function useReaderPreferences() {
  const [fontScale, setFontScaleState] = useState<ReaderFontScale>("md");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as ReaderFontScale | null;
      if (saved && SCALES.includes(saved)) {
        setFontScaleState(saved);
      }
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, []);

  const setFontScale = useCallback((next: ReaderFontScale) => {
    setFontScaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const increaseFont = useCallback(() => {
    const idx = SCALES.indexOf(fontScale);
    if (idx < SCALES.length - 1) {
      setFontScale(SCALES[idx + 1]);
    }
  }, [fontScale, setFontScale]);

  const decreaseFont = useCallback(() => {
    const idx = SCALES.indexOf(fontScale);
    if (idx > 0) {
      setFontScale(SCALES[idx - 1]);
    }
  }, [fontScale, setFontScale]);

  return {
    fontScale,
    fontScaleClass: READER_SCALE_CLASSES[fontScale],
    canIncrease: SCALES.indexOf(fontScale) < SCALES.length - 1,
    canDecrease: SCALES.indexOf(fontScale) > 0,
    increaseFont,
    decreaseFont,
    setFontScale,
  };
}
