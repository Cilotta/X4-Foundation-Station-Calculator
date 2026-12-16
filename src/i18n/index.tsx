import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type {
  HabitatProfile,
  ProductionRecipe,
  StorageModuleSpec,
  TransportType,
  Ware,
} from '../types/x4';
import zhCNBundle from './locales/zh-CN.json';
import enBundle from './locales/en.json';

export type UiDictionary = typeof zhCNBundle.ui;
export type MessageKey = keyof UiDictionary;

export interface LocaleBundle {
  meta: {
    code: string;
    label: string;
    nextButtonLabel?: string;
    switchTip?: string;
  };
  ui: Record<MessageKey, string>;
  methods: Record<string, string>;
  transports: Record<TransportType, string>;
  presets: Record<string, { name: string; desc: string }>;
  entities: {
    wares: Record<string, string>;
    recipes: Record<string, string>;
    habitats: Record<string, string>;
    storage: Record<string, string>;
  };
}

// Auto-discover all locale JSON files dropped into src/i18n/locales/*.json!
const discoveredModules = import.meta.glob('./locales/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, LocaleBundle>;

export const LOCALE_BUNDLES: Record<string, LocaleBundle> = {};
for (const mod of Object.values(discoveredModules)) {
  if (mod?.meta?.code) {
    LOCALE_BUNDLES[mod.meta.code] = mod;
  }
}

// Fallback guarantee for Vitest / Node environments if glob isn't transformed
if (!LOCALE_BUNDLES['zh-CN']) {
  LOCALE_BUNDLES['zh-CN'] = zhCNBundle as unknown as LocaleBundle;
}
if (!LOCALE_BUNDLES['en']) {
  LOCALE_BUNDLES['en'] = enBundle as unknown as LocaleBundle;
}

export const AVAILABLE_LOCALES = Object.values(LOCALE_BUNDLES).map((b) => b.meta);

export type Locale = string;

const LANG_STORAGE_KEY = 'x4_calc_lang_v2';

export function getLocaleBundle(lang: Locale): LocaleBundle {
  return LOCALE_BUNDLES[lang] ?? LOCALE_BUNDLES['en'] ?? LOCALE_BUNDLES['zh-CN'];
}

interface I18nContextValue {
  lang: Locale;
  bundle: LocaleBundle;
  availableLocales: LocaleBundle['meta'][];
  setLang: (lang: Locale) => void;
  cycleLang: () => void;
  t: (key: MessageKey) => string;
  wareName: (ware: Ware) => string;
  wareSubName: (ware: Ware) => string;
  wareMatchesQuery: (ware: Ware, query: string) => boolean;
  recipeName: (rec: ProductionRecipe) => string;
  recipeMatchesQuery: (rec: ProductionRecipe, query: string) => boolean;
  habitatName: (hab: HabitatProfile) => string;
  storageName: (spec: StorageModuleSpec) => string;
  transportName: (tr: TransportType) => string;
  methodName: (method: string) => string;
  presetText: (presetId: string) => { name: string; desc: string };
}

const I18nContext = createContext<I18nContextValue | null>(null);

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && LOCALE_BUNDLES[saved]) return saved;
    if (saved === 'zh' && LOCALE_BUNDLES['zh-CN']) return 'zh-CN';
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    const nav = navigator.language;
    if (LOCALE_BUNDLES[nav]) return nav;
    if (nav.toLowerCase().startsWith('zh') && LOCALE_BUNDLES['zh-CN']) return 'zh-CN';
    const prefix = nav.split('-')[0];
    if (LOCALE_BUNDLES[prefix]) return prefix;
  }
  return LOCALE_BUNDLES['zh-CN'] ? 'zh-CN' : Object.keys(LOCALE_BUNDLES)[0];
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Locale>(detectInitialLocale);

  const bundle = getLocaleBundle(lang);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
    document.documentElement.lang = lang;
    document.title = bundle.ui.pageTitle;
  }, [lang, bundle]);

  const setLang = (next: Locale) => {
    if (LOCALE_BUNDLES[next]) setLangState(next);
  };

  const value = useMemo<I18nContextValue>(() => {
    const codes = Object.keys(LOCALE_BUNDLES);
    const enDict = LOCALE_BUNDLES['en'];

    const resolveWareName = (ware: Ware): string =>
      ware.customNames?.[lang] ||
      bundle.entities.wares[ware.id] ||
      ware.fallbackName ||
      ware.id;

    const resolveWareSubName = (ware: Ware): string => {
      if (lang === 'en') return ware.id;
      return (
        ware.customNames?.['en'] ||
        enDict?.entities.wares[ware.id] ||
        ware.fallbackName ||
        ware.id
      );
    };

    const resolveRecipeName = (rec: ProductionRecipe): string =>
      rec.customNames?.[lang] ||
      bundle.entities.recipes[rec.id] ||
      rec.fallbackName ||
      rec.id;

    return {
      lang,
      bundle,
      availableLocales: AVAILABLE_LOCALES,
      setLang,
      cycleLang: () => {
        const idx = codes.indexOf(lang);
        const nextCode = codes[(idx + 1) % codes.length];
        setLangState(nextCode);
      },
      t: (key: MessageKey) => bundle.ui[key] ?? enDict?.ui[key] ?? key,
      wareName: resolveWareName,
      wareSubName: resolveWareSubName,
      wareMatchesQuery: (ware: Ware, query: string) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        if (ware.id.toLowerCase().includes(q)) return true;
        if (ware.fallbackName.toLowerCase().includes(q)) return true;
        if (resolveWareName(ware).toLowerCase().includes(q)) return true;
        for (const b of Object.values(LOCALE_BUNDLES)) {
          const translated = ware.customNames?.[b.meta.code] || b.entities.wares[ware.id];
          if (translated && translated.toLowerCase().includes(q)) return true;
        }
        return false;
      },
      recipeName: resolveRecipeName,
      recipeMatchesQuery: (rec: ProductionRecipe, query: string) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        if (rec.id.toLowerCase().includes(q)) return true;
        if (rec.method.toLowerCase().includes(q)) return true;
        if (rec.outputWareId.toLowerCase().includes(q)) return true;
        if (rec.fallbackName.toLowerCase().includes(q)) return true;
        if (resolveRecipeName(rec).toLowerCase().includes(q)) return true;
        return false;
      },
      habitatName: (hab: HabitatProfile) =>
        hab.customNames?.[lang] ||
        bundle.entities.habitats[hab.id] ||
        hab.fallbackName ||
        hab.id,
      storageName: (spec: StorageModuleSpec) =>
        spec.customNames?.[lang] ||
        bundle.entities.storage[spec.id] ||
        spec.fallbackName ||
        spec.id,
      transportName: (tr: TransportType) => bundle.transports[tr] ?? tr,
      methodName: (method: string) =>
        bundle.methods[method] ?? `${bundle.ui.customMethodPrefix} (${method})`,
      presetText: (presetId: string) =>
        bundle.presets[presetId] ??
        enDict?.presets[presetId] ?? { name: presetId, desc: '' },
    };
  }, [lang, bundle]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
