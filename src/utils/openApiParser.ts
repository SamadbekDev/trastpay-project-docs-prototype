import yaml from 'js-yaml';
import {
  HttpMethod,
  ParsedEndpoint,
  ParsedOpenApiSpec,
  ParsedParameter,
  ParsedRequestBody,
  ParsedResponse,
  ParsedTagGroup,
  ParseResult,
} from '../types/docs';

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'];

function resolveRef(obj: any, root: any, seen = new Set<string>()): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => resolveRef(item, root, seen));
  }
  if (typeof obj.$ref === 'string') {
    const refPath: string = obj.$ref;
    if (seen.has(refPath)) {
      return { type: 'object', description: `Circular ref: ${refPath}` };
    }
    if (refPath.startsWith('#/')) {
      const parts = refPath.slice(2).split('/');
      let current = root;
      for (const part of parts) {
        const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
        if (current && typeof current === 'object' && key in current) {
          current = current[key];
        } else {
          return { type: 'object', $ref: refPath };
        }
      }
      const nextSeen = new Set(seen);
      nextSeen.add(refPath);
      return resolveRef(current, root, nextSeen);
    }
    return obj;
  }

  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = resolveRef(v, root, seen);
  }
  return out;
}

export function generateExampleFromSchema(schema: any, depth = 0): any {
  if (!schema || depth > 5) return null;
  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];

  if (schema.allOf && Array.isArray(schema.allOf)) {
    return schema.allOf.reduce((acc: any, sub: any) => {
      const val = generateExampleFromSchema(sub, depth + 1);
      return val && typeof val === 'object' ? { ...acc, ...val } : acc;
    }, {});
  }
  if (schema.oneOf && Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return generateExampleFromSchema(schema.oneOf[0], depth + 1);
  }
  if (schema.anyOf && Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    return generateExampleFromSchema(schema.anyOf[0], depth + 1);
  }

  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;

  switch (type) {
    case 'object': {
      const result: Record<string, any> = {};
      if (schema.properties && typeof schema.properties === 'object') {
        for (const [key, propSchema] of Object.entries(schema.properties)) {
          result[key] = generateExampleFromSchema(propSchema, depth + 1);
        }
      }
      return result;
    }
    case 'array': {
      const itemExample = generateExampleFromSchema(schema.items, depth + 1);
      return itemExample !== null ? [itemExample] : [];
    }
    case 'integer':
    case 'number':
      return schema.format === 'float' || schema.format === 'double' ? 99.5 : 1000;
    case 'boolean':
      return true;
    case 'string': {
      if (schema.format === 'date-time') return '2026-12-16T10:30:00Z';
      if (schema.format === 'date') return '2026-12-16';
      if (schema.format === 'uuid') return '550e8400-e29b-41d4-a716-446655440000';
      if (schema.format === 'email') return 'dev@trastpay.uz';
      if (schema.format === 'uri' || schema.format === 'url') return 'https://api.trastpay.uz';
      return 'string';
    }
    default:
      if (schema.properties) {
        const result: Record<string, any> = {};
        for (const [key, propSchema] of Object.entries(schema.properties)) {
          result[key] = generateExampleFromSchema(propSchema, depth + 1);
        }
        return result;
      }
      return {};
  }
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
    if (Array.isArray(doc.tags)) {
      for (const t of doc.tags) {
        if (t?.name) {
          tagDescriptions.set(t.name, t.description || '');
        }
      }
    }

    const endpoints: ParsedEndpoint[] = [];
    const usedIds = new Set<string>();

    for (const [pathKey, pathItemRaw] of Object.entries<any>(doc.paths)) {
      if (!pathItemRaw || typeof pathItemRaw !== 'object') continue;
      const pathLevelParams = Array.isArray(pathItemRaw.parameters) ? pathItemRaw.parameters : [];

      for (const method of HTTP_METHODS) {
        const lower = method.toLowerCase();
        const op = pathItemRaw[lower];
        if (!op || typeof op !== 'object') continue;

        const mergedParamsRaw = [
          ...pathLevelParams,
          ...(Array.isArray(op.parameters) ? op.parameters : []),
        ];

        const parameters: ParsedParameter[] = [];
        let swaggerBodyParam: any = null;

        for (const rawParam of mergedParamsRaw) {
          const p = resolveRef(rawParam, doc);
          if (!p || !p.name) continue;
          if (p.in === 'body') {
            swaggerBodyParam = p;
            continue;
          }
          const schema = p.schema ? resolveRef(p.schema, doc) : p;
          const schemaType = Array.isArray(schema?.type)
            ? schema.type.join(' | ')
            : schema?.type || 'string';

          parameters.push({
            name: p.name,
            in: p.in || 'query',
            required: Boolean(p.required || p.in === 'path'),
            description: p.description,
            schemaType: schema?.format ? `${schemaType} (${schema.format})` : schemaType,
            example:
              p.example !== undefined
                ? String(p.example)
                : schema?.example !== undefined
                ? String(schema.example)
                : schema?.default !== undefined
                ? String(schema.default)
                : undefined,
            enumValues: Array.isArray(schema?.enum) ? schema.enum.map(String) : undefined,
          });
        }

        let requestBody: ParsedRequestBody | undefined;
        if (op.requestBody) {
          const rb = resolveRef(op.requestBody, doc);
          const content = rb.content || {};
          const contentType =
            Object.keys(content).find((ct) => ct.includes('json')) ||
            Object.keys(content)[0] ||
            'application/json';
          const mediaObj = content[contentType] || {};
          const schema = mediaObj.schema ? resolveRef(mediaObj.schema, doc) : undefined;
          const example =
            mediaObj.example ??
            (mediaObj.examples ? Object.values<any>(mediaObj.examples)[0]?.value : undefined) ??
            (schema ? generateExampleFromSchema(schema) : undefined);

          requestBody = {
            required: Boolean(rb.required),
            description: rb.description,
            contentType,
            schema,
            example,
          };
        } else if (swaggerBodyParam) {
          const schema = swaggerBodyParam.schema
            ? resolveRef(swaggerBodyParam.schema, doc)
            : undefined;
          requestBody = {
            required: Boolean(swaggerBodyParam.required),
            description: swaggerBodyParam.description,
            contentType: 'application/json',
            schema,
            example: schema ? generateExampleFromSchema(schema) : undefined,
          };
        }

        const responses: ParsedResponse[] = [];
        if (op.responses && typeof op.responses === 'object') {
          for (const [statusCode, rawResp] of Object.entries<any>(op.responses)) {
            const resp = resolveRef(rawResp, doc);
            const content = resp?.content || {};
            const contentType =
              Object.keys(content).find((ct) => ct.includes('json')) || Object.keys(content)[0];
            const mediaObj = contentType ? content[contentType] : undefined;
            const rawSchema = mediaObj?.schema || resp?.schema;
            const schema = rawSchema ? resolveRef(rawSchema, doc) : undefined;
            const example =
              mediaObj?.example ??
              (mediaObj?.examples ? Object.values<any>(mediaObj.examples)[0]?.value : undefined) ??
              (schema ? generateExampleFromSchema(schema) : undefined);

            responses.push({
              statusCode,
              description: resp?.description || '',
              contentType: contentType || (schema ? 'application/json' : undefined),
              schema,
              example,
            });
          }
        }

        const tags =
          Array.isArray(op.tags) && op.tags.length > 0 ? op.tags.map(String) : ['General'];

        const securityList: string[] = [];
        const secSource = op.security ?? doc.security;
        if (Array.isArray(secSource)) {
          for (const secObj of secSource) {
            if (secObj && typeof secObj === 'object') {
              securityList.push(...Object.keys(secObj));
            }
          }
        }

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
          security: securityList.length > 0 ? Array.from(new Set(securityList)) : undefined,
        });
      }
    }

    const groupMap = new Map<string, ParsedEndpoint[]>();
    for (const ep of endpoints) {
      const primaryTag = ep.tags[0] || 'General';
      if (!groupMap.has(primaryTag)) {
        groupMap.set(primaryTag, []);
      }
      groupMap.get(primaryTag)!.push(ep);
    }

    const tags: ParsedTagGroup[] = Array.from(groupMap.entries()).map(([name, eps]) => ({
      name,
      description: tagDescriptions.get(name),
      endpoints: eps,
    }));

    const schemas = doc.components?.schemas || doc.definitions || {};
    const securitySchemes = doc.components?.securitySchemes || doc.securityDefinitions || {};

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
    };

    return { spec, error: null };
  } catch (err: any) {
    return {
      spec: null,
      error: err?.message || 'YAML parsing jarayonida xatolik yuz berdi.',
    };
  }
}

export type CodeLanguage = 'curl' | 'typescript' | 'python' | 'go' | 'java';

export function generateCodeSnippet(
  endpoint: ParsedEndpoint,
  serverUrl: string,
  lang: CodeLanguage
): string {
  const cleanServer = serverUrl.replace(/\/$/, '');
  let resolvedPath = endpoint.path;
  const queryParams: string[] = [];
  const headers: Record<string, string> = {};

  if (endpoint.security && endpoint.security.length > 0) {
    headers['Authorization'] = 'Bearer <ACCESS_TOKEN>';
  }
  if (endpoint.requestBody) {
    headers['Content-Type'] = endpoint.requestBody.contentType || 'application/json';
  }

  for (const p of endpoint.parameters) {
    const val = p.example || `<${p.name}>`;
    if (p.in === 'path') {
      resolvedPath = resolvedPath.replace(`{${p.name}}`, encodeURIComponent(val));
    } else if (p.in === 'query') {
      queryParams.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(val)}`);
    } else if (p.in === 'header') {
      headers[p.name] = val;
    }
  }

  const fullUrl = `${cleanServer}${resolvedPath}${
    queryParams.length > 0 ? `?${queryParams.join('&')}` : ''
  }`;
  const bodyJson = endpoint.requestBody?.example
    ? JSON.stringify(endpoint.requestBody.example, null, 2)
    : null;

  if (lang === 'curl') {
    const lines = [`curl -X ${endpoint.method} "${fullUrl}"`];
    for (const [k, v] of Object.entries(headers)) {
      lines.push(`  -H "${k}: ${v}"`);
    }
    if (bodyJson) {
      lines.push(`  -d '${bodyJson}'`);
    }
    return lines.join(' \\\n');
  }

  if (lang === 'typescript') {
    const headerLines = Object.entries(headers)
      .map(([k, v]) => `    '${k}': '${v}',`)
      .join('\n');
    return `const response = await fetch('${fullUrl}', {
  method: '${endpoint.method}',
  headers: {
${headerLines}
  },${
    bodyJson
      ? `\n  body: JSON.stringify(${bodyJson.replace(/\n/g, '\n  ')}),`
      : ''
  }
});

const data = await response.json();
console.log(data);`;
  }

  if (lang === 'python') {
    const headerLines = Object.entries(headers)
      .map(([k, v]) => `    "${k}": "${v}",`)
      .join('\n');
    return `import requests

url = "${fullUrl}"
headers = {
${headerLines}
}${
      bodyJson
        ? `\npayload = ${bodyJson}\n\nresponse = requests.${endpoint.method.toLowerCase()}(url, headers=headers, json=payload)`
        : `\n\nresponse = requests.${endpoint.method.toLowerCase()}(url, headers=headers)`
    }
print(response.status_code, response.json())`;
  }

  if (lang === 'go') {
    return `package main

import (
\t"fmt"
\t"io"
\t"net/http"${bodyJson ? '\n\t"strings"' : ''}
)

func main() {
\t${bodyJson ? `body := strings.NewReader(\`${bodyJson}\`)\n\treq, _ := http.NewRequest("${endpoint.method}", "${fullUrl}", body)` : `req, _ := http.NewRequest("${endpoint.method}", "${fullUrl}", nil)`}
${Object.entries(headers)
  .map(([k, v]) => `\treq.Header.Set("${k}", "${v}")`)
  .join('\n')}

\tres, _ := http.DefaultClient.Do(req)
\tdefer res.Body.Close()
\tdata, _ := io.ReadAll(res.Body)
\tfmt.Println(string(data))
}`;
  }

  // java
  return `HttpClient client = HttpClient.newHttpClient();
HttpRequest request = HttpRequest.newBuilder()
    .uri(URI.create("${fullUrl}"))
${Object.entries(headers)
  .map(([k, v]) => `    .header("${k}", "${v}")`)
  .join('\n')}
    .method("${endpoint.method}", ${
      bodyJson
        ? `HttpRequest.BodyPublishers.ofString(${JSON.stringify(bodyJson)})`
        : 'HttpRequest.BodyPublishers.noBody()'
    })
    .build();

HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
System.out.println(response.body());`;
}
