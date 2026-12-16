import { useCallback, useEffect, useState } from 'react';
import { ActiveSection } from '../types/docs';

/**
 * Hash routes (no server config needed, refresh / back / deep links work):
 *
 *   #/                                          -> first project overview
 *   #/:project/:service                          -> overview
 *   #/:project/:service/docs/:docId
 *   #/:project/:service/api/:specId/:endpointId
 *   #/:project/:service/yaml/:specId
 *   #/:project/:service/changelog
 */
export interface Route {
  projectId?: string;
  serviceId?: string;
  section: ActiveSection;
  itemId?: string;
  subId?: string;
}

const SECTION_TO_SLUG: Record<ActiveSection, string> = {
  overview: '',
  docs: 'docs',
  api: 'api',
  'yaml-studio': 'yaml',
  changelog: 'changelog',
};

const SLUG_TO_SECTION: Record<string, ActiveSection> = {
  docs: 'docs',
  api: 'api',
  yaml: 'yaml-studio',
  changelog: 'changelog',
};

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export function parseHash(hash: string): Route {
  const [projectId, serviceId, sectionSlug, itemId, subId] = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(safeDecode);
  const section = (sectionSlug && SLUG_TO_SECTION[sectionSlug]) || 'overview';
  return {
    projectId,
    serviceId,
    section,
    itemId: section === 'overview' ? undefined : itemId,
    subId: section === 'api' ? subId : undefined,
  };
}

export function buildHash(route: Route): string {
  const parts: (string | undefined)[] = [route.projectId];
  if (route.projectId && route.serviceId) {
    parts.push(route.serviceId);
    const slug = SECTION_TO_SLUG[route.section];
    if (slug) {
      parts.push(slug);
      if (route.itemId && route.section !== 'changelog') {
        parts.push(route.itemId);
        if (route.subId && route.section === 'api') parts.push(route.subId);
      }
    }
  }
  return `#/${parts.filter(Boolean).map((p) => encodeURIComponent(p!)).join('/')}`;
}

export function useHashRoute(): [Route, (route: Route, opts?: { replace?: boolean }) => void] {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = useCallback((next: Route, opts?: { replace?: boolean }) => {
    const hash = buildHash(next);
    if (hash === window.location.hash) return;
    if (opts?.replace) {
      // replaceState does not fire hashchange, so update state manually.
      window.history.replaceState(null, '', hash);
      setRoute(parseHash(hash));
    } else {
      window.location.hash = hash;
    }
  }, []);

  return [route, navigate];
}
