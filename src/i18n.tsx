import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { appDiagnostics, appMessages } from './locales/app';
import { componentDiagnostics, componentMessages } from './locales/components';
import { coreDiagnosticDetails, coreDiagnostics } from './locales/core';

export type Locale = 'zh-CN' | 'en';
type Value = string | number;
const preferenceKey = 'page-between.locale';
const messages = { ...appMessages, ...componentMessages,
  '语言': 'Language', 'CSS 源码': 'CSS source', 'XHTML 源码': 'XHTML source', '阅读预览': 'Reading preview',
};
const diagnostics = new Map(Object.entries({ ...coreDiagnostics, ...componentDiagnostics, ...appDiagnostics }));
const interpolate = (text: string, values: readonly Value[]) =>
  text.replace(/\{(\d+)\}/g, (token, index) => String(values[Number(index)] ?? token));
const escapePattern = (part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = [...diagnostics].flatMap(([key, english]) => {
  const parts = key.split(/\{(\d+)\}/g);
  if (parts.length === 1) return [];
  const slots: number[] = [];
  const source = parts.map((part, i) => {
    if (i % 2 === 0) return escapePattern(part);
    slots.push(Number(part));
    return '([\\s\\S]*?)';
  }).join('');
  return [{ pattern: new RegExp(`^${source}$`, 'u'), slots, english, details: coreDiagnosticDetails[key] ?? [],
    specificity: key.replace(/\{\d+\}/g, '').length }];
}).sort((a, b) => b.specificity - a.specificity);

function englishDiagnostic(text: string, depth = 0): string {
  if (!text || depth >= 5) return text;
  const known = diagnostics.get(text);
  if (known !== undefined) return known;
  for (const { pattern, slots, english, details } of patterns) {
    const match = pattern.exec(text);
    if (!match || match[0].length !== text.length) continue;
    const values: Value[] = [];
    slots.forEach((slot, i) => {
      const value = match[i + 1];
      values[slot] = details.includes(slot) ? englishDiagnostic(value, depth + 1) : value;
    });
    return interpolate(english, values);
  }
  return text;
}

export function translateDiagnostic(text: string, locale: Locale): string {
  return locale === 'en' ? englishDiagnostic(text) : text;
}

function translator(locale: Locale) {
  return {
    locale,
    t: (text: string, ...values: Value[]) => interpolate(locale === 'en' && Object.hasOwn(messages, text) ? messages[text as keyof typeof messages] : text, values),
    diagnostic: (text: string) => translateDiagnostic(text, locale),
  };
}

const context = createContext({ ...translator('zh-CN'), setLocale: (_locale: Locale) => {} });
export const useTranslation = () => useContext(context);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() => {
    try { return localStorage.getItem(preferenceKey) === 'en' ? 'en' : 'zh-CN'; }
    catch { return 'zh-CN'; }
  });
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = locale === 'en' ? 'Page Between — EPUB Editor Prototype' : '页间 · EPUB 编辑器原型';
    try { localStorage.setItem(preferenceKey, locale); } catch { /* The current language still works without storage. */ }
  }, [locale]);
  const value = useMemo(() => ({ ...translator(locale), setLocale }), [locale]);
  return <context.Provider value={value}>{children}</context.Provider>;
}

export function LanguageSelect({ disabled }: { disabled?: boolean }) {
  const { locale, setLocale, t } = useTranslation();
  return <select className="language-select" aria-label={t('语言')} value={locale} disabled={disabled}
    onChange={event => setLocale(event.currentTarget.value === 'en' ? 'en' : 'zh-CN')}>
    <option value="zh-CN" lang="zh-CN">中文</option>
    <option value="en" lang="en">English</option>
  </select>;
}
