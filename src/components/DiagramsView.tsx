import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Microservice, Project } from '../types/docs';
import { configureDiagramStorage } from '../diagram/services/diagramStorage';
import { useDiagramStore } from '../diagram/stores/diagramStore';

// React Flow + CodeMirror are heavy: load them only when the Diagrams tab is opened.
const DiagramEditor = lazy(() => import('../diagram/components/DiagramEditor'));

interface DiagramsViewProps {
  project: Project;
  service: Microservice;
  /** Diagram id from the URL (undefined = new / unsaved diagram). */
  diagramId?: string;
  onNavigateDiagram: (diagramId: string | undefined, opts?: { replace?: boolean }) => void;
  onServiceChange: (service: Microservice) => void;
}

export const DiagramLoading: React.FC<{ text?: string }> = ({ text = 'Diagramma yuklanmoqda...' }) => (
  <div className="empty-state" style={{ height: '100%', justifyContent: 'center' }}>
    <Loader2 size={26} className="spin" />
    <p>{text}</p>
  </div>
);

export const DiagramsView: React.FC<DiagramsViewProps> = ({
  project,
  service,
  diagramId,
  onNavigateDiagram,
  onServiceChange,
}) => {
  const currentDiagramId = useDiagramStore((s) => s.currentDiagramId);
  const pendingRef = useRef<string | null>(null);
  const scopeKeyRef = useRef<string>('');

  const onServiceChangeRef = useRef(onServiceChange);
  onServiceChangeRef.current = onServiceChange;

  // Point the storage at this service (synchronously, before children use it).
  const scopeKey = `${project.id}/${service.id}`;
  configureDiagramStorage({
    projectId: project.id,
    serviceId: service.id,
    onServiceChange: (svc) => onServiceChangeRef.current(svc),
  });

  // Route -> store: load the diagram named in the URL.
  useEffect(() => {
    const store = useDiagramStore.getState();
    const serviceChanged = scopeKeyRef.current !== scopeKey;
    scopeKeyRef.current = scopeKey;

    if (!diagramId) {
      if (serviceChanged || store.currentDiagramId) store.newDiagram();
      return;
    }
    if (!serviceChanged && diagramId === store.currentDiagramId) return;

    if (
      !serviceChanged &&
      store.hasUnsavedChanges &&
      !window.confirm('Saqlanmagan o‘zgarishlar bor. Ularni bekor qilib boshqa diagrammani ochasizmi?')
    ) {
      onNavigateDiagram(store.currentDiagramId || undefined, { replace: true });
      return;
    }

    let cancelled = false;
    pendingRef.current = diagramId;
    void store.loadDiagram(diagramId).then((ok) => {
      if (cancelled) return;
      pendingRef.current = null;
      if (!ok) {
        useDiagramStore.getState().newDiagram();
        onNavigateDiagram(undefined, { replace: true });
      }
    });
    return () => {
      cancelled = true;
      pendingRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, diagramId]);

  // Store -> route: the editor opened / saved / created a diagram by itself.
  useEffect(() => {
    if (pendingRef.current) return;
    const live = useDiagramStore.getState().currentDiagramId || undefined;
    if (live !== diagramId) onNavigateDiagram(live, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDiagramId]);

  return (
    <main className="diagram-main diagram-scope">
      <Suspense fallback={<DiagramLoading text="Diagram muharriri yuklanmoqda..." />}>
        <DiagramEditor />
      </Suspense>
    </main>
  );
};
