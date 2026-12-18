import React, { useState, useEffect, useRef } from 'react';
import {
  FolderOpen,
  X,
  Plus,
  Upload,
  Download,
  Trash2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { useDiagramStore } from '../../stores/diagramStore';
import {
  getDiagramList,
  deleteDiagram,
  importDiagram,
  exportDiagram,
  getDiagram,
  type DiagramListItem,
} from '../../services/diagramStorage';
import styles from './styles.module.css';

interface OpenDiagramDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

const OpenDiagramDialog: React.FC<OpenDiagramDialogProps> = ({ isOpen, onClose }) => {
  const { loadDiagram, newDiagram, hasUnsavedChanges, currentDiagramId } = useDiagramStore();

  const [diagrams, setDiagrams] = useState<DiagramListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      refreshList();
      setSelectedId(currentDiagramId);
      setError(null);
    }
  }, [isOpen, currentDiagramId]);

  const refreshList = async () => {
    setIsLoading(true);
    try {
      const list = await getDiagramList();
      setDiagrams(list);
    } catch (err) {
      setError('Failed to load diagrams');
    } finally {
      setIsLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleOpen = async () => {
    if (!selectedId) return;

    if (hasUnsavedChanges) {
      if (!window.confirm('You have unsaved changes. Discard and open another diagram?')) {
        return;
      }
    }

    setIsLoading(true);
    setError(null);

    try {
      const success = await loadDiagram(selectedId);
      if (success) {
        onClose();
      } else {
        setError('Failed to load diagram');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load diagram');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNew = () => {
    if (hasUnsavedChanges) {
      if (!window.confirm('You have unsaved changes. Discard and create new diagram?')) {
        return;
      }
    }
    newDiagram();
    onClose();
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Delete this diagram? This cannot be undone.')) {
      return;
    }

    const success = await deleteDiagram(id);
    if (success) {
      await refreshList();
      if (selectedId === id) {
        setSelectedId(null);
      }
    } else {
      setError('Failed to delete diagram');
    }
  };

  const handleExport = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const diagram = await getDiagram(id);
    if (diagram) {
      exportDiagram(diagram);
    } else {
      setError('Failed to export diagram');
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const imported = await importDiagram(file);
      await refreshList();
      setSelectedId(imported.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import diagram file');
    }

    e.target.value = '';
  };

  if (!isOpen) return null;

  return (
    <div className={styles.dialogOverlay} onClick={onClose}>
      <div className={styles.dialogWide} onClick={(e) => e.stopPropagation()}>
        <div className={styles.dialogHeader}>
          <h3 className={styles.dialogTitle}>
            <FolderOpen size={20} />
            <span style={{ marginLeft: '8px' }}>Open Diagram</span>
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

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.diagram.json"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          <div className={styles.dialogActions}>
            <button className={styles.dialogBtnSecondary} onClick={handleNew}>
              <Plus size={16} />
              <span>New Diagram</span>
            </button>
            <button className={styles.dialogBtnSecondary} onClick={handleImportClick}>
              <Upload size={16} />
              <span>Import File</span>
            </button>
          </div>

          {diagrams.length === 0 ? (
            <div className={styles.dialogEmptyState}>
              <div style={{ marginBottom: '12px' }}>
                <FileText size={48} strokeWidth={1.5} />
              </div>
              <div>No saved diagrams yet</div>
              <div style={{ fontSize: '12px', color: 'var(--ifm-color-content-secondary)', marginTop: '8px' }}>
                Create a new diagram or import from file
              </div>
            </div>
          ) : (
            <div className={styles.diagramList}>
              {diagrams.map((diagram) => (
                <div
                  key={diagram.id}
                  className={`${styles.diagramListItem} ${selectedId === diagram.id ? styles.diagramListItemSelected : ''}`}
                  onClick={() => setSelectedId(diagram.id)}
                  onDoubleClick={handleOpen}
                >
                  <div className={styles.diagramListItemContent}>
                    <div className={styles.diagramListItemName}>
                      {diagram.name}
                      {diagram.id === currentDiagramId && (
                        <span className={styles.currentBadge}>Current</span>
                      )}
                    </div>
                    {diagram.description && (
                      <div className={styles.diagramListItemDesc}>{diagram.description}</div>
                    )}
                    <div className={styles.diagramListItemMeta}>
                      {diagram.nodeCount} nodes - Updated {formatDate(diagram.updatedAt)}
                    </div>
                  </div>
                  <div className={styles.diagramListItemActions}>
                    <button
                      className={styles.diagramListItemBtn}
                      onClick={(e) => handleExport(diagram.id, e)}
                      title="Export"
                    >
                      <Download size={16} />
                    </button>
                    <button
                      className={`${styles.diagramListItemBtn} ${styles.diagramListItemBtnDanger}`}
                      onClick={(e) => handleDelete(diagram.id, e)}
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.dialogFooter}>
          <button
            className={styles.dialogBtnSecondary}
            onClick={onClose}
          >
            <X size={16} />
            <span>Cancel</span>
          </button>
          <button
            className={styles.dialogBtnPrimary}
            onClick={handleOpen}
            disabled={!selectedId || isLoading}
          >
            <FolderOpen size={16} />
            <span>{isLoading ? 'Opening...' : 'Open'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default OpenDiagramDialog;
