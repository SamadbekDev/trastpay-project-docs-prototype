import { ApiSpecEntry, DiagramEntry, DocPage, Microservice, Project } from '../types/docs';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

/** The server answered with an error status (as opposed to being unreachable). */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `API xatosi (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const svcPath = (projectId: string, serviceId: string) =>
  `/projects/${encodeURIComponent(projectId)}/services/${encodeURIComponent(serviceId)}`;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

export const docsApi = {
  async listProjects(): Promise<Project[]> {
    const data = await request<{ projects: Project[] }>('/projects');
    return Array.isArray(data?.projects) ? data.projects : [];
  },

  async createProject(project: Project): Promise<Project> {
    const data = await request<{ project: Project }>('/projects', json('POST', project));
    return data.project;
  },

  async createService(projectId: string, service: Microservice): Promise<Microservice> {
    const data = await request<{ service: Microservice }>(
      `/projects/${encodeURIComponent(projectId)}/services`,
      json('POST', service)
    );
    return data.service;
  },

  async updateService(
    projectId: string,
    serviceId: string,
    payload: Partial<Pick<Microservice, 'version' | 'status'>>
  ): Promise<Microservice> {
    const data = await request<{ service: Microservice }>(
      svcPath(projectId, serviceId),
      json('PATCH', payload)
    );
    return data.service;
  },

  async deleteService(projectId: string, serviceId: string): Promise<void> {
    await request<void>(svcPath(projectId, serviceId), json('DELETE'));
  },

  createSpec(
    projectId: string,
    serviceId: string,
    payload: { id?: string; name: string; version?: string; yaml: string }
  ) {
    return request<{ spec: ApiSpecEntry; service: Microservice }>(
      `${svcPath(projectId, serviceId)}/specs`,
      json('POST', payload)
    );
  },

  updateSpec(
    projectId: string,
    serviceId: string,
    specId: string,
    payload: { name?: string; version?: string; yaml?: string }
  ) {
    return request<{ spec: ApiSpecEntry; service: Microservice }>(
      `${svcPath(projectId, serviceId)}/specs/${encodeURIComponent(specId)}`,
      json('PATCH', payload)
    );
  },

  async deleteSpec(projectId: string, serviceId: string, specId: string): Promise<Microservice> {
    const data = await request<{ service: Microservice }>(
      `${svcPath(projectId, serviceId)}/specs/${encodeURIComponent(specId)}`,
      json('DELETE')
    );
    return data.service;
  },

  createDoc(projectId: string, serviceId: string, doc: DocPage) {
    return request<{ doc: DocPage; service: Microservice }>(
      `${svcPath(projectId, serviceId)}/docs`,
      json('POST', doc)
    );
  },

  updateDoc(projectId: string, serviceId: string, docId: string, updated: Partial<DocPage>) {
    return request<{ doc: DocPage; service: Microservice }>(
      `${svcPath(projectId, serviceId)}/docs/${encodeURIComponent(docId)}`,
      json('PATCH', updated)
    );
  },

  async deleteDoc(projectId: string, serviceId: string, docId: string): Promise<Microservice> {
    const data = await request<{ service: Microservice }>(
      `${svcPath(projectId, serviceId)}/docs/${encodeURIComponent(docId)}`,
      json('DELETE')
    );
    return data.service;
  },

  async listDiagrams(projectId: string, serviceId: string): Promise<DiagramEntry[]> {
    const data = await request<{ diagrams: DiagramEntry[] }>(`${svcPath(projectId, serviceId)}/diagrams`);
    return Array.isArray(data?.diagrams) ? data.diagrams : [];
  },

  async getDiagram(projectId: string, serviceId: string, diagramId: string): Promise<DiagramEntry> {
    const data = await request<{ diagram: DiagramEntry }>(
      `${svcPath(projectId, serviceId)}/diagrams/${encodeURIComponent(diagramId)}`
    );
    return data.diagram;
  },

  createDiagram(
    projectId: string,
    serviceId: string,
    payload: Omit<DiagramEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) {
    return request<{ diagram: DiagramEntry; service: Microservice }>(
      `${svcPath(projectId, serviceId)}/diagrams`,
      json('POST', payload)
    );
  },

  updateDiagram(
    projectId: string,
    serviceId: string,
    diagramId: string,
    payload: Partial<Omit<DiagramEntry, 'id' | 'createdAt' | 'updatedAt'>>
  ) {
    return request<{ diagram: DiagramEntry; service: Microservice }>(
      `${svcPath(projectId, serviceId)}/diagrams/${encodeURIComponent(diagramId)}`,
      json('PATCH', payload)
    );
  },

  async deleteDiagram(projectId: string, serviceId: string, diagramId: string): Promise<Microservice> {
    const data = await request<{ service: Microservice }>(
      `${svcPath(projectId, serviceId)}/diagrams/${encodeURIComponent(diagramId)}`,
      json('DELETE')
    );
    return data.service;
  },
};
