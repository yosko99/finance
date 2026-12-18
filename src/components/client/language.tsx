"use client";

/**
 * External dependencies
 */
import type { ReactNode } from "react";

/**
 * Internal dependencies
 */
import { type Lang, setLanguageSource } from "@/i18n";

export function LanguageProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  setLanguageSource(() => lang);
  return children;
}
