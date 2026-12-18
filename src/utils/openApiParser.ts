import yaml from 'js-yaml';
import {
  HttpMethod,
  ParsedEndpoint,
  ParsedExample,
  ParsedHeader,
  ParsedMediaType,
  ParsedOpenApiSpec,
  ParsedParameter,
  ParsedRequestBody,
  ParsedResponse,
  ParsedSecurityRequirement,
  ParsedTagGroup,
  ParseResult,
} from '../types/docs';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'];

/** Schema annotations added while resolving `$ref`s (read by the schema tree UI). */
export const REF_NAME = 'x-ref-name';
export const CIRCULAR = 'x-circular';

const refName = (ref: string) => ref.split('/').pop()?.replace(/~1/g, '/').replace(/~0/g, '~') || ref;

function resolveRef(obj: any, root: any, seen = new Set<string>()): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => resolveRef(item, root, seen));
  }
  if (typeof obj.$ref === 'string') {
    const refPath: string = obj.$ref;
    const { $ref: _ignored, ...siblings } = obj;
    if (seen.has(refPath)) {
      return { type: 'object', [CIRCULAR]: refName(refPath), [REF_NAME]: refName(refPath) };
    }
    if (refPath.startsWith('#/')) {
      const parts = refPath.slice(2).split('/');
      let current = root;
      for (const part of parts) {
        const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
        if (current && typeof current === 'object' && key in current) {
          current = current[key];
        } else {
          return { type: 'object', $ref: refPath, description: `Topilmagan havola: ${refPath}` };
        }
      }
      const nextSeen = new Set(seen);
      nextSeen.add(refPath);
      const resolved = resolveRef(current, root, nextSeen);
      if (resolved && typeof resolved === 'object' && !Array.isArray(resolved)) {
        const isSchema = refPath.includes('/schemas/') || refPath.includes('/definitions/');
        return {
          ...resolved,
          ...resolveRef(siblings, root, seen),
          ...(isSchema && !resolved[REF_NAME] ? { [REF_NAME]: refName(refPath) } : {}),
        };
      }
      return resolved;
    }
    return obj;
  }

  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = resolveRef(v, root, seen);
  }
  return out;
}

export type ExampleMode = 'request' | 'response';

/** Builds an example value from a schema ("Example (auto)"). readOnly props are skipped in requests, writeOnly in responses. */
export function generateExampleFromSchema(schema: any, depth = 0, mode: ExampleMode = 'response'): any {
  if (!schema || depth > 8) return null;
  if (schema[CIRCULAR]) return {};
  if (schema.example !== undefined) return schema.example;
  if (Array.isArray(schema.examples) && schema.examples.length > 0) return schema.examples[0];
  if (schema.default !== undefined) return schema.default;
  if (schema.const !== undefined) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];

  if (schema.allOf && Array.isArray(schema.allOf)) {
    const merged = schema.allOf.reduce((acc: any, sub: any) => {
      const val = generateExampleFromSchema(sub, depth + 1, mode);
      return val && typeof val === 'object' && !Array.isArray(val) ? { ...acc, ...val } : acc;
    }, {});
    if (schema.properties) Object.assign(merged, objectExample(schema, depth, mode));
    return merged;
  }
  if (schema.oneOf && Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return generateExampleFromSchema(schema.oneOf[0], depth + 1, mode);
  }
  if (schema.anyOf && Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    return generateExampleFromSchema(schema.anyOf[0], depth + 1, mode);
  }

  const type = Array.isArray(schema.type) ? schema.type.find((t: string) => t !== 'null') : schema.type;

  switch (type) {
    case 'object':
      return objectExample(schema, depth, mode);
    case 'array': {
      const itemExample = generateExampleFromSchema(schema.items, depth + 1, mode);
      return itemExample !== null ? [itemExample] : [];
    }
    case 'integer':
      return schema.minimum ?? 0;
    case 'number':
      return schema.minimum ?? 0;
    case 'boolean':
      return true;
    case 'string': {
      if (schema.format === 'date-time') return '2026-12-16T10:30:00Z';
      if (schema.format === 'date') return '2026-12-16';
      if (schema.format === 'uuid') return '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      if (schema.format === 'email') return 'user@example.com';
      if (schema.format === 'uri' || schema.format === 'url') return 'https://example.com';
      if (schema.format === 'binary' || schema.format === 'byte') return '<file>';
      return 'string';
    }
    default:
      if (schema.properties) return objectExample(schema, depth, mode);
      if (schema.items) return [generateExampleFromSchema(schema.items, depth + 1, mode)];
      return {};
  }
}

function objectExample(schema: any, depth: number, mode: ExampleMode) {
  const result: Record<string, any> = {};
  if (schema.properties && typeof schema.properties === 'object') {
    for (const [key, propSchema] of Object.entries<any>(schema.properties)) {
      if (mode === 'request' && propSchema?.readOnly) continue;
      if (mode === 'response' && propSchema?.writeOnly) continue;
      result[key] = generateExampleFromSchema(propSchema, depth + 1, mode);
    }
  }
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object' && !schema.properties) {
    result.additionalProp1 = generateExampleFromSchema(schema.additionalProperties, depth + 1, mode);
  }
  return result;
}

/** Short type label like `string<uuid>`, `Pet[]`, `integer<int32>`. */
export function schemaTypeLabel(schema: any): string {
  if (!schema || typeof schema !== 'object') return 'any';
  if (schema[CIRCULAR]) return `circular(${schema[CIRCULAR]})`;
  const type = Array.isArray(schema.type) ? schema.type.filter((t: string) => t !== 'null').join(' | ') : schema.type;
  const nullable = schema.nullable || (Array.isArray(schema.type) && schema.type.includes('null'));
  let label: string;
  if (type === 'array' || (!type && schema.items)) {
    label = `${schemaTypeLabel(schema.items || {})}[]`;
  } else if (type === 'object' || (!type && schema.properties)) {
    label = schema[REF_NAME] || 'object';
  } else if (type) {
    label = schema.format ? `${type}<${schema.format}>` : String(type);
  } else if (schema.oneOf) {
    label = 'oneOf';
  } else if (schema.anyOf) {
    label = 'anyOf';
  } else if (schema.allOf) {
    label = schema[REF_NAME] || 'object';
  } else {
    label = 'any';
  }
  return nullable ? `${label} | null` : label;
}

function collectExamples(raw: any): ParsedExample[] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const list = Object.entries<any>(raw)
    .filter(([, ex]) => ex && typeof ex === 'object')
    .map(([name, ex]) => ({ name, summary: ex.summary, description: ex.description, value: ex.value }));
  return list.length ? list : undefined;
}

function parseContent(content: any, doc: any, mode: ExampleMode): ParsedMediaType[] {
  if (!content || typeof content !== 'object') return [];
  return Object.entries<any>(content).map(([contentType, mediaRaw]) => {
    const mediaObj = mediaRaw || {};
    const schema = mediaObj.schema ? resolveRef(mediaObj.schema, doc) : undefined;
    const examples = collectExamples(resolveRef(mediaObj.examples, doc));
    const explicit = mediaObj.example ?? examples?.[0]?.value;
    return {
      contentType,
      schema,
      example: explicit ?? (schema ? generateExampleFromSchema(schema, 0, mode) : undefined),
      exampleIsGenerated: explicit === undefined,
      examples,
    };
  });
}

const preferJson = (contents: ParsedMediaType[]) =>
  contents.find((c) => /json/i.test(c.contentType)) || contents[0];

function parseSecurity(source: any): ParsedSecurityRequirement[][] | undefined {
  if (!Array.isArray(source)) return undefined;
  return source
    .filter((s) => s && typeof s === 'object')
    .map((s) =>
      Object.entries<any>(s).map(([name, scopes]) => ({
        name,
        scopes: Array.isArray(scopes) ? scopes.map(String) : [],
      }))
    );
}

export function parseOpenApiYaml(rawText: string): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { spec: null, error: 'YAML yoki JSON matni bo‘sh.' };
  }

  try {
    const doc = yaml.load(trimmed) as any;
    if (!doc || typeof doc !== 'object') {
      return { spec: null, error: 'Yaroqli OpenAPI obyekt topilmadi.' };
    }

    const openApiVersion = doc.openapi || doc.swagger || '3.0.0';
    if (!doc.paths || typeof doc.paths !== 'object') {
      return {
        spec: null,
        error: 'OpenAPI spetsifikatsiyasida "paths" bo‘limi topilmadi.',
      };
    }

    const info = doc.info || {};
    const servers: { url: string; description?: string }[] = Array.isArray(doc.servers)
      ? doc.servers.map((s: any) => ({
          url: s.url || 'https://api.trastpay.uz',
          description: s.description,
        }))
      : doc.host
      ? [
          {
            url: `${(doc.schemes && doc.schemes[0]) || 'https'}://${doc.host}${doc.basePath || ''}`,
            description: 'Swagger 2.0 Server',
          },
        ]
      : [{ url: 'https://api.trastpay.uz', description: 'Default Server' }];

    const tagDescriptions = new Map<string, string>();
    const tagOrder: string[] = [];
    if (Array.isArray(doc.tags)) {
      for (const t of doc.tags) {
        if (t?.name) {
          tagDescriptions.set(t.name, t.description || '');
          tagOrder.push(t.name);
        }
      }
    }

    const swaggerConsumes: string[] = Array.isArray(doc.consumes) ? doc.consumes : ['application/json'];
    const swaggerProduces: string[] = Array.isArray(doc.produces) ? doc.produces : ['application/json'];

    const endpoints: ParsedEndpoint[] = [];
    const usedIds = new Set<string>();

    for (const [pathKey, pathItemRaw] of Object.entries<any>(doc.paths)) {
      if (!pathItemRaw || typeof pathItemRaw !== 'object') continue;
      const pathLevelParams = Array.isArray(pathItemRaw.parameters) ? pathItemRaw.parameters : [];

      for (const method of HTTP_METHODS) {
        const lower = method.toLowerCase();
        const op = pathItemRaw[lower];
        if (!op || typeof op !== 'object') continue;

        // operation-level params override path-level ones with the same name+in
        const byKey = new Map<string, any>();
        for (const raw of [...pathLevelParams, ...(Array.isArray(op.parameters) ? op.parameters : [])]) {
          const p = resolveRef(raw, doc);
          if (p?.name) byKey.set(`${p.in}:${p.name}`, p);
        }

        const parameters: ParsedParameter[] = [];
        let swaggerBodyParam: any = null;
        const swaggerFormParams: any[] = [];

        for (const p of byKey.values()) {
          if (p.in === 'body') {
            swaggerBodyParam = p;
            continue;
          }
          if (p.in === 'formData') {
            swaggerFormParams.push(p);
            continue;
          }
          const schema = p.schema ? resolveRef(p.schema, doc) : p;
          const enumSource = Array.isArray(schema?.enum) ? schema.enum : schema?.items?.enum;
          const example =
            p.example !== undefined
              ? p.example
              : schema?.example !== undefined
              ? schema.example
              : collectExamples(p.examples)?.[0]?.value;

          parameters.push({
            name: p.name,
            in: p.in || 'query',
            required: Boolean(p.required || p.in === 'path'),
            deprecated: Boolean(p.deprecated),
            description: p.description,
            schemaType: schemaTypeLabel(schema),
            schema,
            example: example !== undefined ? (Array.isArray(example) ? example.join(',') : String(example)) : undefined,
            defaultValue:
              schema?.default !== undefined
                ? Array.isArray(schema.default)
                  ? schema.default.join(',')
                  : String(schema.default)
                : undefined,
            enumValues: Array.isArray(enumSource) ? enumSource.map(String) : undefined,
          });
        }

        let requestBody: ParsedRequestBody | undefined;
        if (op.requestBody) {
          const rb = resolveRef(op.requestBody, doc);
          const contents = parseContent(rb.content, doc, 'request');
          const primary = preferJson(contents);
          requestBody = {
            required: Boolean(rb.required),
            description: rb.description,
            contentType: primary?.contentType || 'application/json',
            schema: primary?.schema,
            example: primary?.example,
            contents,
          };
        } else if (swaggerBodyParam) {
          const schema = swaggerBodyParam.schema ? resolveRef(swaggerBodyParam.schema, doc) : undefined;
          const consumes: string[] = Array.isArray(op.consumes) ? op.consumes : swaggerConsumes;
          const contents = consumes.map((ct) => ({
            contentType: ct,
            schema,
            example: schema ? generateExampleFromSchema(schema, 0, 'request') : undefined,
            exampleIsGenerated: true,
          }));
          requestBody = {
            required: Boolean(swaggerBodyParam.required),
            description: swaggerBodyParam.description,
            contentType: preferJson(contents)?.contentType || 'application/json',
            schema,
            example: schema ? generateExampleFromSchema(schema, 0, 'request') : undefined,
            contents,
          };
        } else if (swaggerFormParams.length > 0) {
          const schema = {
            type: 'object',
            required: swaggerFormParams.filter((p) => p.required).map((p) => p.name),
            properties: Object.fromEntries(
              swaggerFormParams.map((p) => [
                p.name,
                { type: p.type === 'file' ? 'string' : p.type, format: p.type === 'file' ? 'binary' : p.format, description: p.description },
              ])
            ),
          };
          const ct = swaggerFormParams.some((p) => p.type === 'file') ? 'multipart/form-data' : 'application/x-www-form-urlencoded';
          const example = generateExampleFromSchema(schema, 0, 'request');
          requestBody = {
            required: schema.required.length > 0,
            contentType: ct,
            schema,
            example,
            contents: [{ contentType: ct, schema, example, exampleIsGenerated: true }],
          };
        }

        const responses: ParsedResponse[] = [];
        if (op.responses && typeof op.responses === 'object') {
          for (const [statusCode, rawResp] of Object.entries<any>(op.responses)) {
            const resp = resolveRef(rawResp, doc) || {};
            let contents = parseContent(resp.content, doc, 'response');
            if (contents.length === 0 && resp.schema) {
              const schema = resolveRef(resp.schema, doc);
              const produces: string[] = Array.isArray(op.produces) ? op.produces : swaggerProduces;
              const explicit = resp.examples && typeof resp.examples === 'object' ? resp.examples : undefined;
              contents = produces.map((ct) => ({
                contentType: ct,
                schema,
                example: explicit?.[ct] ?? generateExampleFromSchema(schema, 0, 'response'),
                exampleIsGenerated: explicit?.[ct] === undefined,
              }));
            }
            const headers: ParsedHeader[] = resp.headers
              ? Object.entries<any>(resp.headers).map(([name, h]) => ({
                  name,
                  description: h?.description,
                  schema: h?.schema || (h?.type ? { type: h.type, format: h.format } : undefined),
                  required: h?.required,
                }))
              : [];
            const primary = preferJson(contents);

            responses.push({
              statusCode,
              description: resp.description || '',
              contentType: primary?.contentType,
              schema: primary?.schema,
              example: primary?.example,
              contents,
              headers,
            });
          }
        }

        const tags = Array.isArray(op.tags) && op.tags.length > 0 ? op.tags.map(String) : ['General'];

        const securityRequirements = parseSecurity(op.security ?? doc.security);
        const securityList = Array.from(new Set((securityRequirements || []).flat().map((r) => r.name)));

        const safeId = `${method.toLowerCase()}-${pathKey.replace(/[^a-zA-Z0-9]+/g, '-')}`;
        // operationId may be missing or duplicated in hand-written specs; ids must be unique.
        let endpointId = String(op.operationId || safeId);
        if (usedIds.has(endpointId)) endpointId = `${endpointId}-${safeId}`;
        usedIds.add(endpointId);

        endpoints.push({
          id: endpointId,
          method,
          path: pathKey,
          summary: op.summary || `${method} ${pathKey}`,
          description: op.description,
          operationId: op.operationId,
          tags,
          deprecated: Boolean(op.deprecated),
          parameters,
          requestBody,
          responses,
          security: securityList.length > 0 ? securityList : undefined,
          securityRequirements: securityRequirements?.length ? securityRequirements : undefined,
          externalDocs: op.externalDocs?.url ? { url: op.externalDocs.url, description: op.externalDocs.description } : undefined,
        });
      }
    }

    const groupMap = new Map<string, ParsedEndpoint[]>();
    for (const name of tagOrder) groupMap.set(name, []);
    for (const ep of endpoints) {
      const primaryTag = ep.tags[0] || 'General';
      if (!groupMap.has(primaryTag)) {
        groupMap.set(primaryTag, []);
      }
      groupMap.get(primaryTag)!.push(ep);
    }

    const tags: ParsedTagGroup[] = Array.from(groupMap.entries())
      .filter(([, eps]) => eps.length > 0)
      .map(([name, eps]) => ({
        name,
        description: tagDescriptions.get(name),
        endpoints: eps,
      }));

    const schemas = doc.components?.schemas || doc.definitions || {};
    const securitySchemes = resolveRef(doc.components?.securitySchemes || doc.securityDefinitions || {}, doc);

    const spec: ParsedOpenApiSpec = {
      title: info.title || 'Untitled API',
      version: info.version || '1.0.0',
      description: info.description,
      openApiVersion: String(openApiVersion),
      servers,
      tags,
      endpoints,
      schemas,
      securitySchemes,
      contact: info.contact && typeof info.contact === 'object' ? info.contact : undefined,
      license: info.license && typeof info.license === 'object' ? info.license : undefined,
      termsOfService: typeof info.termsOfService === 'string' ? info.termsOfService : undefined,
      externalDocs: doc.externalDocs?.url ? { url: doc.externalDocs.url, description: doc.externalDocs.description } : undefined,
      logo: info['x-logo']?.url ? { url: info['x-logo'].url, altText: info['x-logo'].altText } : undefined,
    };

    return { spec, error: null };
  } catch (err: any) {
    return {
      spec: null,
      error: err?.message || 'YAML parsing jarayonida xatolik yuz berdi.',
    };
  }
}

/* ------------------------------------------------------------------ */
/* Code samples                                                        */
/* ------------------------------------------------------------------ */

export type CodeLanguage = 'curl' | 'python' | 'go' | 'nodejs' | 'ruby' | 'csharp' | 'php' | 'java' | 'powershell';

export const CODE_LANGUAGES: { id: CodeLanguage; label: string; highlight: string }[] = [
  { id: 'curl', label: 'cURL', highlight: 'bash' },
  { id: 'python', label: 'Python', highlight: 'python' },
  { id: 'go', label: 'Go', highlight: 'go' },
  { id: 'nodejs', label: 'Node.js', highlight: 'javascript' },
  { id: 'ruby', label: 'Ruby', highlight: 'ruby' },
  { id: 'csharp', label: 'C#', highlight: 'csharp' },
  { id: 'php', label: 'PHP', highlight: 'php' },
  { id: 'java', label: 'Java', highlight: 'java' },
  { id: 'powershell', label: 'PowerShell', highlight: 'powershell' },
];

export interface SnippetOptions {
  /** Values typed in the request form, keyed `${in}:${name}`. Empty -> example / placeholder. */
  values?: Record<string, string>;
  /** Raw request body text (as typed). */
  body?: string;
  contentType?: string;
  /** Extra headers (auth etc.). */
  headers?: Record<string, string>;
  /** Accept header. */
  accept?: string;
  /** Extra query params (e.g. API key sent in query). */
  query?: [string, string][];
}

export const paramKey = (p: { in: string; name: string }) => `${p.in}:${p.name}`;

const q = (s: string) => JSON.stringify(s); // double-quoted, escaped
const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`; // POSIX single-quoted

interface BuiltRequest {
  method: string;
  url: string;
  headers: [string, string][];
  body: string | null;
  contentType?: string;
  formFields?: [string, string][];
}

export function buildRequest(endpoint: ParsedEndpoint, serverUrl: string, opts: SnippetOptions = {}): BuiltRequest {
  const cleanServer = serverUrl.replace(/\/$/, '');
  let resolvedPath = endpoint.path;
  const queryParams: string[] = [];
  const headers: [string, string][] = [];
  const values = opts.values || {};

  for (const p of endpoint.parameters) {
    const typed = values[paramKey(p)];
    const val = typed !== undefined && typed !== '' ? typed : p.example || p.defaultValue || '';
    if (p.in === 'path') {
      resolvedPath = resolvedPath.replace(`{${p.name}}`, val ? encodeURIComponent(val) : `:${p.name}`);
    } else if (!val && !p.required) {
      continue;
    } else if (p.in === 'query') {
      const isArray = p.schema?.type === 'array';
      const parts = isArray ? val.split(',').map((v) => v.trim()).filter(Boolean) : [val];
      for (const part of parts.length ? parts : ['']) {
        queryParams.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(part || `<${p.name}>`)}`);
      }
    } else if (p.in === 'header') {
      headers.push([p.name, val || `<${p.name}>`]);
    } else if (p.in === 'cookie') {
      headers.push(['Cookie', `${p.name}=${val || `<${p.name}>`}`]);
    }
  }

  for (const [k, v] of opts.query || []) queryParams.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);

  const contentType = endpoint.requestBody ? opts.contentType || endpoint.requestBody.contentType : undefined;
  let body: string | null = null;
  let formFields: [string, string][] | undefined;

  if (endpoint.requestBody && !['GET', 'HEAD'].includes(endpoint.method)) {
    const media = endpoint.requestBody.contents.find((c) => c.contentType === contentType) || endpoint.requestBody.contents[0];
    const raw =
      opts.body !== undefined
        ? opts.body
        : media?.example !== undefined
        ? typeof media.example === 'string'
          ? media.example
          : JSON.stringify(media.example, null, 2)
        : '';
    if (contentType && /form/i.test(contentType)) {
      try {
        const obj = JSON.parse(raw || '{}');
        formFields = Object.entries(obj).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]);
      } catch {
        formFields = [];
      }
      if (/urlencoded/i.test(contentType)) {
        body = formFields.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
      }
    } else {
      body = raw || null;
    }
  }

  if (contentType && !/multipart/i.test(contentType)) headers.push(['Content-Type', contentType]);
  if (opts.accept) headers.push(['Accept', opts.accept]);
  for (const [k, v] of Object.entries(opts.headers || {})) headers.push([k, v]);

  return {
    method: endpoint.method,
    url: `${cleanServer}${resolvedPath}${queryParams.length > 0 ? `?${queryParams.join('&')}` : ''}`,
    headers,
    body,
    contentType,
    formFields: contentType && /multipart/i.test(contentType) ? formFields : undefined,
  };
}

/** Placeholder auth headers when the user has not entered credentials. */
export function placeholderAuthHeaders(endpoint: ParsedEndpoint, securitySchemes: Record<string, any>): Record<string, string> {
  const first = endpoint.securityRequirements?.[0] || [];
  const headers: Record<string, string> = {};
  for (const req of first) {
    const scheme = securitySchemes?.[req.name];
    if (!scheme) {
      headers.Authorization = 'Bearer <TOKEN>';
      continue;
    }
    if (scheme.type === 'apiKey' && scheme.in === 'header') headers[scheme.name || 'X-API-Key'] = '<API_KEY>';
    else if (scheme.type === 'http' && /basic/i.test(scheme.scheme)) headers.Authorization = 'Basic <BASE64_CREDENTIALS>';
    else if (scheme.type === 'basic') headers.Authorization = 'Basic <BASE64_CREDENTIALS>';
    else if (scheme.type === 'http' || scheme.type === 'oauth2' || scheme.type === 'openIdConnect')
      headers.Authorization = 'Bearer <TOKEN>';
  }
  return headers;
}

export function generateCodeSnippet(
  endpoint: ParsedEndpoint,
  serverUrl: string,
  lang: CodeLanguage,
  opts: SnippetOptions = {}
): string {
  const r = buildRequest(endpoint, serverUrl, opts);
  const m = r.method;
  const hasBody = r.body !== null && r.body !== '';
  const form = r.formFields;

  switch (lang) {
    case 'curl': {
      const lines = [`curl -L -X ${m} ${sq(r.url)}`];
      for (const [k, v] of r.headers) lines.push(`  -H ${sq(`${k}: ${v}`)}`);
      if (form) for (const [k, v] of form) lines.push(`  -F ${sq(`${k}=${v}`)}`);
      else if (hasBody) lines.push(`  --data-raw ${sq(r.body!)}`);
      return lines.join(' \\\n');
    }

    case 'python': {
      const out = ['import requests', ''];
      out.push(`url = ${q(r.url)}`, '');
      if (form) {
        out.push('payload = {', ...form.map(([k, v]) => `  ${q(k)}: ${q(v)},`), '}');
      } else if (hasBody) {
        // JSON-escaped string literals are valid Python string literals too
        out.push(`payload = ${q(r.body!)}`);
      } else {
        out.push('payload = {}');
      }
      out.push('headers = {', ...r.headers.map(([k, v]) => `  ${q(k)}: ${q(v)},`), '}', '');
      out.push(
        `response = requests.request(${q(m)}, url, headers=headers, ${form ? 'files' : 'data'}=payload)`,
        '',
        'print(response.text)'
      );
      return out.join('\n');
    }

    case 'go': {
      const out = ['package main', '', 'import (', '  "fmt"', '  "io"', '  "net/http"'];
      if (hasBody) out.push('  "strings"');
      out.push(')', '', 'func main() {', `  url := ${q(r.url)}`, `  method := ${q(m)}`, '');
      if (hasBody) out.push(`  payload := strings.NewReader(\`${r.body!.replace(/`/g, '` + "`" + `')}\`)`, '');
      out.push(
        '  client := &http.Client{}',
        `  req, err := http.NewRequest(method, url, ${hasBody ? 'payload' : 'nil'})`,
        '  if err != nil {',
        '    fmt.Println(err)',
        '    return',
        '  }'
      );
      for (const [k, v] of r.headers) out.push(`  req.Header.Add(${q(k)}, ${q(v)})`);
      out.push(
        '',
        '  res, err := client.Do(req)',
        '  if err != nil {',
        '    fmt.Println(err)',
        '    return',
        '  }',
        '  defer res.Body.Close()',
        '',
        '  body, err := io.ReadAll(res.Body)',
        '  if err != nil {',
        '    fmt.Println(err)',
        '    return',
        '  }',
        '  fmt.Println(string(body))',
        '}'
      );
      return out.join('\n');
    }

    case 'nodejs': {
      const out: string[] = [];
      if (form) {
        out.push('const form = new FormData();', ...form.map(([k, v]) => `form.append(${q(k)}, ${q(v)});`), '');
      }
      out.push(`const response = await fetch(${q(r.url)}, {`, `  method: ${q(m)},`);
      if (r.headers.length) out.push('  headers: {', ...r.headers.map(([k, v]) => `    ${q(k)}: ${q(v)},`), '  },');
      if (form) out.push('  body: form,');
      else if (hasBody)
        out.push(
          /json/i.test(r.contentType || '')
            ? `  body: JSON.stringify(${indent(safeJson(r.body!), 2).trimStart()}),`
            : `  body: ${q(r.body!)},`
        );
      out.push('});', '', 'console.log(response.status, await response.text());');
      return out.join('\n');
    }

    case 'ruby': {
      const klass = m.charAt(0) + m.slice(1).toLowerCase();
      const out = ['require "uri"', 'require "net/http"', '', `url = URI(${q(r.url)})`, '', 'http = Net::HTTP.new(url.host, url.port)', 'http.use_ssl = url.scheme == "https"', `request = Net::HTTP::${klass}.new(url)`];
      for (const [k, v] of r.headers) out.push(`request[${q(k)}] = ${q(v)}`);
      if (form) out.push(`request.set_form([${form.map(([k, v]) => `[${q(k)}, ${q(v)}]`).join(', ')}], "multipart/form-data")`);
      else if (hasBody) out.push(`request.body = ${q(r.body!)}`);
      out.push('', 'response = http.request(request)', 'puts response.read_body');
      return out.join('\n');
    }

    case 'csharp': {
      const out = [
        'var client = new HttpClient();',
        `var request = new HttpRequestMessage(new HttpMethod(${q(m)}), ${q(r.url)});`,
      ];
      for (const [k, v] of r.headers) {
        if (k.toLowerCase() !== 'content-type') out.push(`request.Headers.Add(${q(k)}, ${q(v)});`);
      }
      if (form) {
        out.push('var content = new MultipartFormDataContent();', ...form.map(([k, v]) => `content.Add(new StringContent(${q(v)}), ${q(k)});`), 'request.Content = content;');
      } else if (hasBody) {
        out.push(`var content = new StringContent(${q(r.body!)}, null, ${q(r.contentType || 'application/json')});`, 'request.Content = content;');
      }
      out.push(
        'var response = await client.SendAsync(request);',
        'response.EnsureSuccessStatusCode();',
        'Console.WriteLine(await response.Content.ReadAsStringAsync());'
      );
      return out.join('\n');
    }

    case 'php': {
      const out = ['<?php', '', '$curl = curl_init();', '', 'curl_setopt_array($curl, [', `  CURLOPT_URL => ${q(r.url)},`, '  CURLOPT_RETURNTRANSFER => true,', '  CURLOPT_FOLLOWLOCATION => true,', `  CURLOPT_CUSTOMREQUEST => ${q(m)},`];
      if (form) out.push(`  CURLOPT_POSTFIELDS => [${form.map(([k, v]) => `${q(k)} => ${q(v)}`).join(', ')}],`);
      else if (hasBody) out.push(`  CURLOPT_POSTFIELDS => ${phpStr(r.body!)},`);
      if (r.headers.length) out.push('  CURLOPT_HTTPHEADER => [', ...r.headers.map(([k, v]) => `    ${q(`${k}: ${v}`)},`), '  ],');
      out.push(']);', '', '$response = curl_exec($curl);', 'curl_close($curl);', 'echo $response;');
      return out.join('\n');
    }

    case 'java': {
      const out = [
        'OkHttpClient client = new OkHttpClient().newBuilder().build();',
      ];
      if (form) {
        out.push(
          'RequestBody body = new MultipartBody.Builder().setType(MultipartBody.FORM)',
          ...form.map(([k, v]) => `  .addFormDataPart(${q(k)}, ${q(v)})`),
          '  .build();'
        );
      } else if (hasBody) {
        out.push(
          `MediaType mediaType = MediaType.parse(${q(r.contentType || 'application/json')});`,
          `RequestBody body = RequestBody.create(mediaType, ${q(r.body!)});`
        );
      }
      out.push('Request request = new Request.Builder()', `  .url(${q(r.url)})`, `  .method(${q(m)}, ${hasBody || form ? 'body' : 'null'})`);
      for (const [k, v] of r.headers) out.push(`  .addHeader(${q(k)}, ${q(v)})`);
      out.push('  .build();', 'Response response = client.newCall(request).execute();', 'System.out.println(response.body().string());');
      return out.join('\n');
    }

    case 'powershell': {
      const out = ['$headers = New-Object "System.Collections.Generic.Dictionary[[String],[String]]"'];
      for (const [k, v] of r.headers) out.push(`$headers.Add(${psStr(k)}, ${psStr(v)})`);
      out.push('');
      if (form) {
        out.push('$form = @{', ...form.map(([k, v]) => `  ${psStr(k)} = ${psStr(v)}`), '}');
        out.push(`$response = Invoke-RestMethod ${psStr(r.url)} -Method '${m}' -Headers $headers -Form $form`);
      } else if (hasBody) {
        out.push(`$body = @'\n${r.body}\n'@`, '');
        out.push(`$response = Invoke-RestMethod ${psStr(r.url)} -Method '${m}' -Headers $headers -Body $body`);
      } else {
        out.push(`$response = Invoke-RestMethod ${psStr(r.url)} -Method '${m}' -Headers $headers`);
      }
      out.push('$response | ConvertTo-Json');
      return out.join('\n');
    }
  }
}

function safeJson(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return q(body);
  }
}

const indent = (s: string, n: number) => s.replace(/\n/g, `\n${' '.repeat(n)}`);
const phpStr = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const psStr = (s: string) => `'${s.replace(/'/g, "''")}'`;
