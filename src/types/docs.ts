export type ServiceStatus = 'stable' | 'beta' | 'deprecated';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS' | 'HEAD';

export interface DocPage {
  id: string;
  slug: string;
  title: string;
  category: string;
  content: string;
  updatedAt: string;
  author: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  type: 'major' | 'minor' | 'patch';
  changes: string[];
}

export interface ApiSpecEntry {
  id: string;
  name: string;
  version: string;
  yaml: string;
  updatedAt: string;
}

export interface DiagramEntry {
  id: string;
  name: string;
  description?: string;
  mermaidCode: string;
  nodePositions: Record<string, { x: number; y: number; width?: number; height?: number }>;
  nodeMetadata: Record<string, { note?: string; color?: string }>;
  edgeMetadata: Record<string, { note?: string; color?: string; label?: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface Microservice {
  id: string;
  slug: string;
  name: string;
  description: string;
  version: string;
  status: ServiceStatus;
  techStack: string[];
  baseUrl: string;
  ownerTeam: string;
  docs: DocPage[];
  openApiYaml: string;
  openApiSpecs?: ApiSpecEntry[];
  diagrams?: DiagramEntry[];
  changelog: ChangelogEntry[];
}

export interface Project {
  id: string;
  slug: string;
  name: string;
  description: string;
  accentColor: string;
  badge: string;
  version: string;
  repoUrl?: string;
  microservices: Microservice[];
}

export type ActiveSection = 'overview' | 'docs' | 'api' | 'yaml-studio' | 'diagrams' | 'changelog';

export interface ParsedParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  deprecated?: boolean;
  description?: string;
  schemaType: string;
  /** Resolved schema (constraints, default, items...). */
  schema?: any;
  example?: string;
  defaultValue?: string;
  enumValues?: string[];
}

export interface ParsedExample {
  name: string;
  summary?: string;
  description?: string;
  value: any;
}

export interface ParsedMediaType {
  contentType: string;
  schema?: any;
  /** Explicit example from the spec, else generated from the schema. */
  example?: any;
  exampleIsGenerated?: boolean;
  examples?: ParsedExample[];
}

export interface ParsedHeader {
  name: string;
  description?: string;
  schema?: any;
  required?: boolean;
}

export interface ParsedResponse {
  statusCode: string;
  description: string;
  /** Primary (JSON-like) content — kept for code samples / Try it. */
  contentType?: string;
  schema?: any;
  example?: any;
  contents: ParsedMediaType[];
  headers: ParsedHeader[];
}

export interface ParsedRequestBody {
  required: boolean;
  description?: string;
  contentType: string;
  schema?: any;
  example?: any;
  contents: ParsedMediaType[];
}

export interface ParsedSecurityRequirement {
  name: string;
  scopes: string[];
}

export interface ParsedEndpoint {
  id: string;
  method: HttpMethod;
  path: string;
  summary: string;
  description?: string;
  operationId?: string;
  tags: string[];
  deprecated?: boolean;
  parameters: ParsedParameter[];
  requestBody?: ParsedRequestBody;
  responses: ParsedResponse[];
  security?: string[];
  /** Alternatives (OR) — each entry lists the schemes required together. */
  securityRequirements?: ParsedSecurityRequirement[][];
  externalDocs?: { url: string; description?: string };
}

export interface ParsedTagGroup {
  name: string;
  description?: string;
  endpoints: ParsedEndpoint[];
}

export interface ParsedOpenApiSpec {
  title: string;
  version: string;
  description?: string;
  openApiVersion: string;
  servers: { url: string; description?: string }[];
  tags: ParsedTagGroup[];
  endpoints: ParsedEndpoint[];
  schemas: Record<string, any>;
  securitySchemes: Record<string, any>;
  contact?: { name?: string; email?: string; url?: string };
  license?: { name?: string; url?: string };
  termsOfService?: string;
  externalDocs?: { url: string; description?: string };
  logo?: { url: string; altText?: string };
}

export interface ParseResult {
  spec: ParsedOpenApiSpec | null;
  error: string | null;
}
