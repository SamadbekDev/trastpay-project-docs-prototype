import React, { lazy, Suspense, useMemo } from 'react';
import { LayoutGrid } from 'lucide-react';
import { DiagramLoading } from './DiagramsView';

const DiagramViewer = lazy(() => import('../diagram/components/DiagramViewer'));

interface SharedDiagram {
  mermaidCode: string;
  nodePositions?: Record<string, { x: number; y: number; width?: number; height?: number }>;
  nodeMetadata?: Record<string, { note?: string; color?: string }>;
  name?: string;
}

/** `#/diagram-view?data=<base64url(encodeURIComponent(json))>` — produced by the editor's "Share" button. */
export function isDiagramShareHash(hash: string): boolean {
  return hash.startsWith('#/diagram-view');
}

function decodeSharedDiagram(hash: string): SharedDiagram | null {
  try {
    const query = hash.split('?')[1] || '';
    const data = new URLSearchParams(query).get('data');
    if (!data) return null;
    const decoded = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
    const parsed = JSON.parse(decodeURIComponent(decoded));
    if (!parsed || typeof parsed.mermaidCode !== 'string') return null;
    return {
      mermaidCode: parsed.mermaidCode,
      nodePositions: parsed.nodePositions && typeof parsed.nodePositions === 'object' ? parsed.nodePositions : undefined,
      nodeMetadata: parsed.nodeMetadata && typeof parsed.nodeMetadata === 'object' ? parsed.nodeMetadata : undefined,
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
    };
  } catch {
    return null;
  }
}

export const DiagramSharePage: React.FC<{ hash: string }> = ({ hash }) => {
  const diagram = useMemo(() => decodeSharedDiagram(hash), [hash]);

  if (!diagram) {
    return (
      <main className="main-content empty-screen">
        <div className="empty-state">
          <LayoutGrid size={40} style={{ opacity: 0.35 }} />
          <h2>Diagramma ma'lumoti topilmadi</h2>
          <p>Havola noto‘g‘ri yoki to‘liq ko‘chirilmagan. Diagram muharriridagi “Share” tugmasi orqali yangi havola oling.</p>
          <a className="btn btn-primary" href="#/">
            Bosh sahifaga qaytish
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="diagram-main diagram-scope diagram-standalone">
      <Suspense fallback={<DiagramLoading />}>
        <DiagramViewer
          mermaidCode={diagram.mermaidCode}
          nodePositions={diagram.nodePositions}
          nodeMetadata={diagram.nodeMetadata}
          name={diagram.name}
        />
      </Suspense>
    </main>
  );
};
