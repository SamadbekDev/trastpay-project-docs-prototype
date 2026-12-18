import { useCallback, useEffect, useState } from 'react';
import { ActiveSection } from '../types/docs';

/**
 * Hash routes (no server config needed, refresh / back / deep links work):
 *
 *   #/                                          -> first project overview
 *   #/:project/:service                          -> overview
 *   #/:project/:service/docs/:docId
 *   #/:project/:service/api/:specId              -> API intro (info, servers, auth)
 *   #/:project/:service/api/:specId/:endpointId  -> endpoint page
 *   #/:project/:service/api/:specId/tag/:tag     -> tag page (endpoint cards)
 *   #/:project/:service/yaml/:specId
 *   #/:project/:service/diagrams/:diagramId
 *   #/:project/:service/changelog
 *   #/diagram-view?data=...                      -> shared read-only diagram (see DiagramSharePage)
 */
export interface Route {
  projectId?: string;
  serviceId?: string;
  section: ActiveSection;
  itemId?: string;
  subId?: string;
  /** API section only: tag name when the tag page is open. */
  tag?: string;
}

const SECTION_TO_SLUG: Record<ActiveSection, string> = {
  overview: '',
  docs: 'docs',
  api: 'api',
  'yaml-studio': 'yaml',
  diagrams: 'diagrams',
  changelog: 'changelog',
};

const SLUG_TO_SECTION: Record<string, ActiveSection> = {
  docs: 'docs',
  api: 'api',
  yaml: 'yaml-studio',
  diagrams: 'diagrams',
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
  const [projectId, serviceId, sectionSlug, itemId, subId, extra] = hash
    .replace(/^#\/?/, '')
    .split('?')[0]
    .split('/')
    .filter(Boolean)
    .map(safeDecode);
  const section = (sectionSlug && SLUG_TO_SECTION[sectionSlug]) || 'overview';
  const isTagPage = section === 'api' && subId === 'tag' && extra !== undefined;
  return {
    projectId,
    serviceId,
    section,
    itemId: section === 'overview' || section === 'changelog' ? undefined : itemId,
    subId: section === 'api' && !isTagPage ? subId : undefined,
    tag: isTagPage ? extra : undefined,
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
        if (route.section === 'api') {
          if (route.tag) parts.push('tag', route.tag);
          else if (route.subId) parts.push(route.subId);
        }
      }
    }
  }
  return `#/${parts.filter(Boolean).map((p) => encodeURIComponent(p!)).join('/')}`;
}

export function useHashRoute(): [Route, (route: Route, opts?: { replace?: boolean }) => void, string] {
  const [hash, setHash] = useState(() => window.location.hash);
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      setRoute(parseHash(window.location.hash));
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = useCallback((next: Route, opts?: { replace?: boolean }) => {
    const nextHash = buildHash(next);
    if (nextHash === window.location.hash) return;
    if (opts?.replace) {
      // replaceState does not fire hashchange, so update state manually.
      window.history.replaceState(null, '', nextHash);
      setHash(nextHash);
      setRoute(parseHash(nextHash));
    } else {
      window.location.hash = nextHash;
    }
  }, []);

  return [route, navigate, hash];
}
