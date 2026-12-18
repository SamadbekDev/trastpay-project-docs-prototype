import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import CodeEditorPanel from './CodeEditorPanel';
import VisualCanvasPanel from './VisualCanvasPanel';
import PropertiesPanel from './PropertiesPanel';
import Toolbar from './Toolbar';
import SaveDiagramDialog from './SaveDiagramDialog';
import OpenDiagramDialog from './OpenDiagramDialog';
import { useDiagramStore } from '../../stores/diagramStore';
import styles from './styles.module.css';

/**
 * Mermaid code editor + visual canvas + properties panel.
 * Which diagram is loaded is decided by the parent (see DiagramsView) through the store.
 */
const DiagramEditor: React.FC = () => {
  const reactFlowWrapper = useRef<HTMLDivElement | null>(null);
  const { currentDiagramName, currentDiagramId, hasUnsavedChanges, saveDiagram } = useDiagramStore();

  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [isSaveAsDialogOpen, setIsSaveAsDialogOpen] = useState(false);
  const [isOpenDialogOpen, setIsOpenDialogOpen] = useState(false);

  const handleQuickSave = useCallback(async () => {
    if (currentDiagramId) {
      try {
        await saveDiagram(currentDiagramName);
      } catch (error) {
        console.error('Failed to save:', error);
        setIsSaveDialogOpen(true);
      }
    } else {
      setIsSaveDialogOpen(true);
    }
  }, [currentDiagramId, currentDiagramName, saveDiagram]);

  // Ctrl+S – save, Ctrl+Shift+S – save as, Ctrl+O – open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        if (e.shiftKey) setIsSaveAsDialogOpen(true);
        else void handleQuickSave();
      } else if (key === 'o') {
        e.preventDefault();
        setIsOpenDialogOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleQuickSave]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  return (
    <ReactFlowProvider>
      <div className={styles.container}>
        <Toolbar
          reactFlowWrapper={reactFlowWrapper}
          onSave={handleQuickSave}
          onSaveAs={() => setIsSaveAsDialogOpen(true)}
          onOpen={() => setIsOpenDialogOpen(true)}
          diagramName={currentDiagramName}
          hasUnsavedChanges={hasUnsavedChanges}
          currentDiagramId={currentDiagramId}
        />

        <div className={styles.mainContent}>
          <div className={styles.splitPanels}>
            <CodeEditorPanel />

            <div className={styles.canvasPanel} ref={reactFlowWrapper}>
              <VisualCanvasPanel />
            </div>

            <PropertiesPanel />
          </div>
        </div>

        <SaveDiagramDialog isOpen={isSaveDialogOpen} onClose={() => setIsSaveDialogOpen(false)} />
        <SaveDiagramDialog isOpen={isSaveAsDialogOpen} onClose={() => setIsSaveAsDialogOpen(false)} saveAsNew />
        <OpenDiagramDialog isOpen={isOpenDialogOpen} onClose={() => setIsOpenDialogOpen(false)} />
      </div>
    </ReactFlowProvider>
  );
};

export default DiagramEditor;
