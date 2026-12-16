import { ApiSpecEntry, Microservice, ParseResult } from '../types/docs';
import { parseOpenApiYaml } from './openApiParser';

/** All OpenAPI specs of a service; older data that only has `openApiYaml` gets one virtual spec. */
export function getServiceSpecs(svc: Microservice): ApiSpecEntry[] {
  if (svc.openApiSpecs && svc.openApiSpecs.length > 0) return svc.openApiSpecs;
  if (svc.openApiYaml?.trim()) {
    return [
      {
        id: `${svc.id}-spec-1`,
        name: `${svc.name} API`,
        version: svc.version || '1.0.0',
        yaml: svc.openApiYaml,
        updatedAt: '',
      },
    ];
  }
  return [];
}

// Parsing YAML is the most expensive thing the UI does; cache by the YAML string itself.
const parseCache = new Map<string, ParseResult>();

export function parseSpecCached(yaml: string): ParseResult {
  const hit = parseCache.get(yaml);
  if (hit) return hit;
  const result = parseOpenApiYaml(yaml);
  if (parseCache.size > 100) parseCache.clear();
  parseCache.set(yaml, result);
  return result;
}

export function countServiceEndpoints(svc: Microservice): number {
  return getServiceSpecs(svc).reduce(
    (sum, sp) => sum + (parseSpecCached(sp.yaml).spec?.endpoints.length || 0),
    0
  );
}
