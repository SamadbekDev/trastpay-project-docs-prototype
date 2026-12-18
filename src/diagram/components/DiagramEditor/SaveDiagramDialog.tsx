import React, { useState, useEffect } from 'react';
import { Save, FilePlus, X, AlertCircle } from 'lucide-react';
import { useDiagramStore } from '../../stores/diagramStore';
import { createDiagram, cleanMermaidCode, checkDiagramNameExists } from '../../services/diagramStorage';
import styles from './styles.module.css';

interface SaveDiagramDialogProps {
  isOpen: boolean;
  onClose: () => void;
  saveAsNew?: boolean;
}

const SaveDiagramDialog: React.FC<SaveDiagramDialogProps> = ({ isOpen, onClose, saveAsNew = false }) => {
  const {
    currentDiagramName,
    currentDiagramId,
    saveDiagram,
    mermaidCode,
    nodes,
    nodePositions,
    nodeMetadata,
    edgeMetadata,
    setCurrentDiagram,
  } = useDiagramStore();

  const [name, setName] = useState(currentDiagramName);
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(saveAsNew ? `${currentDiagramName} (copy)` : currentDiagramName);
      setDescription('');
      setError(null);
    }
  }, [isOpen, currentDiagramName, saveAsNew]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Please enter a diagram name');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const excludeId = saveAsNew ? undefined : currentDiagramId || undefined;
      const nameExists = await checkDiagramNameExists(name.trim(), excludeId);

      if (nameExists) {
        setError('A diagram with this name already exists. Please choose a different name.');
        setIsSaving(false);
        return;
      }

      if (saveAsNew) {
        const allNodePositions: Record<string, { x: number; y: number; width?: number; height?: number }> = {};
        nodes.forEach((node) => {
          allNodePositions[node.id] = {
            x: Math.round(node.position.x),
            y: Math.round(node.position.y),
            width: (node.style?.width as number) || undefined,
            height: (node.style?.height as number) || undefined,
          };
        });
        const mergedPositions = { ...nodePositions, ...allNodePositions };

        const newDiagram = await createDiagram({
          name: name.trim(),
          description: description.trim() || undefined,
          mermaidCode: cleanMermaidCode(mermaidCode),
          nodePositions: mergedPositions,
          nodeMetadata,
          edgeMetadata,
        });
        setCurrentDiagram(newDiagram.id, newDiagram.name);
      } else {
        await saveDiagram(name.trim(), description.trim() || undefined);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save diagram. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    }
    if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.dialogOverlay} onClick={onClose}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={styles.dialogHeader}>
          <h3 className={styles.dialogTitle}>
            {saveAsNew ? <FilePlus size={20} /> : <Save size={20} />}
            <span style={{ marginLeft: '8px' }}>
              {saveAsNew ? 'Save As New Diagram' : (currentDiagramId ? 'Save Diagram' : 'Save New Diagram')}
            </span>
          </h3>
          <button className={styles.dialogCloseBtn} onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className={styles.dialogContent}>
          {error && (
            <div className={styles.dialogError}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <div className={styles.dialogField}>
            <label className={styles.dialogLabel}>Name *</label>
            <input
              type="text"
              className={styles.dialogInput}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="My Architecture Diagram"
              autoFocus
            />
          </div>

          <div className={styles.dialogField}>
            <label className={styles.dialogLabel}>Description</label>
            <textarea
              className={styles.dialogTextarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description..."
              rows={3}
            />
          </div>
        </div>

        <div className={styles.dialogFooter}>
          <button
            className={styles.dialogBtnSecondary}
            onClick={onClose}
            disabled={isSaving}
          >
            <X size={16} />
            <span>Cancel</span>
          </button>
          <button
            className={styles.dialogBtnPrimary}
            onClick={handleSave}
            disabled={isSaving || !name.trim()}
          >
            <Save size={16} />
            <span>{isSaving ? 'Saving...' : 'Save'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SaveDiagramDialog;
