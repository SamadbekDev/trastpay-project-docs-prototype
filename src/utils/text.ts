import React from 'react';

/** Heading anchor id; shared by the TOC and the rendered markdown so they always match. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_]/g, '')
    .replace(/[^a-z0-9Ѐ-ӿ]+/gi, '-')
    .replace(/^-|-$/g, '');
}

/** Flattens React children (e.g. `## Title with \`code\``) into plain text. */
export function textFromChildren(children: React.ReactNode): string {
  if (children === null || children === undefined || typeof children === 'boolean') return '';
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(textFromChildren).join('');
  if (React.isValidElement(children)) {
    return textFromChildren((children.props as { children?: React.ReactNode }).children);
  }
  return '';
}

/** ASCII slug for generated ids; falls back when the title has no latin characters. */
export function slugify(value: string, fallback: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || fallback
  );
}

export const uniqueSuffix = () => Date.now().toString(36);

export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Only allow http(s) links coming from data (prevents javascript: hrefs). */
export function safeHttpUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}
