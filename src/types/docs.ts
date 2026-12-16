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

export type ActiveSection = 'overview' | 'docs' | 'api' | 'yaml-studio' | 'changelog';

export interface ParsedParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  description?: string;
  schemaType: string;
  example?: string;
  enumValues?: string[];
}

export interface ParsedResponse {
  statusCode: string;
  description: string;
  contentType?: string;
  schema?: any;
  example?: any;
}

export interface ParsedRequestBody {
  required: boolean;
  description?: string;
  contentType: string;
  schema?: any;
  example?: any;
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
}

export interface ParseResult {
  spec: ParsedOpenApiSpec | null;
  error: string | null;
}
