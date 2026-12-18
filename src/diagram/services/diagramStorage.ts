import { docsApi } from '../../api/client';
import type { DiagramEntry, Microservice } from '../../types/docs';

/**
 * Diagrams belong to a microservice. The editor talks to this module only;
 * `configureDiagramStorage` points it at the project/service shown on screen.
 */
export type DiagramData = DiagramEntry;

export interface DiagramListItem {
  id: string;
  name: string;
  description?: string;
  updatedAt: string;
  nodeCount: number;
}

interface StorageScope {
  projectId: string;
  serviceId: string;
  /** Backend returned the updated service — lets the app refresh its state (sidebar list etc.). */
  onServiceChange?: (service: Microservice) => void;
}

let scope: StorageScope | null = null;

export function configureDiagramStorage(next: StorageScope | null) {
  scope = next;
}

function requireScope(): StorageScope {
  if (!scope) throw new Error('Diagramma uchun mikroservis tanlanmagan');
  return scope;
}

export async function getDiagramList(): Promise<DiagramListItem[]> {
  try {
    const { projectId, serviceId } = requireScope();
    const diagrams = await docsApi.listDiagrams(projectId, serviceId);
    return diagrams.map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
      updatedAt: d.updatedAt,
      nodeCount: Object.keys(d.nodePositions || {}).length,
    }));
  } catch (error) {
    console.error('Failed to get diagram list:', error);
    return [];
  }
}

export async function getDiagram(id: string): Promise<DiagramData | null> {
  try {
    const { projectId, serviceId } = requireScope();
    return await docsApi.getDiagram(projectId, serviceId, id);
  } catch (error) {
    console.error('Failed to get diagram:', error);
    return null;
  }
}

export async function createDiagram(
  diagram: Omit<DiagramData, 'id' | 'createdAt' | 'updatedAt'>
): Promise<DiagramData> {
  const s = requireScope();
  const res = await docsApi.createDiagram(s.projectId, s.serviceId, diagram);
  s.onServiceChange?.(res.service);
  return res.diagram;
}

export async function updateDiagram(
  id: string,
  diagram: Partial<Omit<DiagramData, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<DiagramData> {
  const s = requireScope();
  const res = await docsApi.updateDiagram(s.projectId, s.serviceId, id, diagram);
  s.onServiceChange?.(res.service);
  return res.diagram;
}

export async function saveDiagram(
  diagram: Omit<DiagramData, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<DiagramData> {
  if (diagram.id) {
    const { id, ...diagramData } = diagram;
    return updateDiagram(id, diagramData);
  }
  return createDiagram(diagram);
}

export async function checkDiagramNameExists(name: string, excludeId?: string): Promise<boolean> {
  const diagrams = await getDiagramList();
  return diagrams.some((d) => d.name.toLowerCase() === name.toLowerCase() && d.id !== excludeId);
}

export async function deleteDiagram(id: string): Promise<boolean> {
  try {
    const s = requireScope();
    const service = await docsApi.deleteDiagram(s.projectId, s.serviceId, id);
    s.onServiceChange?.(service);
    return true;
  } catch (error) {
    console.error('Failed to delete diagram:', error);
    return false;
  }
}

export function exportDiagram(diagram: DiagramData): void {
  const blob = new Blob([JSON.stringify(diagram, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${diagram.name.replace(/[^a-z0-9]/gi, '_')}.diagram.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function importDiagram(file: File): Promise<DiagramData> {
  const content = await file.text();
  let diagram: Partial<DiagramData>;
  try {
    diagram = JSON.parse(content);
  } catch {
    throw new Error('Fayl JSON formatida emas');
  }
  if (!diagram.mermaidCode || typeof diagram.mermaidCode !== 'string') {
    throw new Error('Diagramma faylida mermaidCode yo‘q');
  }

  // Avoid name clashes with existing diagrams of this service.
  const baseName = diagram.name || 'Imported Diagram';
  let name = baseName;
  for (let i = 2; await checkDiagramNameExists(name); i++) name = `${baseName} (${i})`;

  return createDiagram({
    name,
    description: diagram.description,
    mermaidCode: diagram.mermaidCode,
    nodePositions: diagram.nodePositions || {},
    nodeMetadata: diagram.nodeMetadata || {},
    edgeMetadata: diagram.edgeMetadata || {},
  });
}

export function cleanMermaidCode(code: string): string {
  return code
    .split('\n')
    .filter((line) => !line.trim().startsWith('%% layout:'))
    .join('\n')
    .trim();
}
