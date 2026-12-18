import React, { useCallback, useRef, useState } from 'react';
import { toPng, toSvg } from 'html-to-image';
import {
  FolderOpen,
  Save,
  FilePlus,
  LayoutGrid,
  Maximize,
  Upload,
  Download,
  Image,
  FileCode,
  Copy,
  Trash2,
  ChevronDown,
  Share2,
  Link,
  Check,
} from 'lucide-react';
import { useDiagramStore } from '../../stores/diagramStore';
import { serializeToMermaid } from '../../utils/mermaidSerializer';
import { applyHierarchicalLayout, type LayoutDirection } from '../../utils/layoutEngine';
import styles from './styles.module.css';

interface ToolbarProps {
  reactFlowWrapper?: React.RefObject<HTMLDivElement | null>;
  onLayoutChange?: (direction: LayoutDirection) => void;
  onSave?: () => void;
  onSaveAs?: () => void;
  onOpen?: () => void;
  diagramName?: string;
  hasUnsavedChanges?: boolean;
  currentDiagramId?: string | null;
}

const LAYOUT_OPTIONS: { value: LayoutDirection; label: string; icon: string }[] = [
  { value: 'TB', label: 'Top → Bottom', icon: '↓' },
  { value: 'LR', label: 'Left → Right', icon: '→' },
  { value: 'BT', label: 'Bottom → Top', icon: '↑' },
  { value: 'RL', label: 'Right → Left', icon: '←' },
];

const SPACING_OPTIONS = [
  { value: 'compact', label: 'Compact', rankSep: 120, nodeSep: 80 },
  { value: 'normal', label: 'Normal', rankSep: 180, nodeSep: 100 },
  { value: 'wide', label: 'Wide', rankSep: 250, nodeSep: 150 },
  { value: 'extra-wide', label: 'Extra Wide', rankSep: 350, nodeSep: 220 },
];

const Toolbar: React.FC<ToolbarProps> = ({
  reactFlowWrapper,
  onLayoutChange,
  onSave,
  onSaveAs,
  onOpen,
  diagramName = 'Untitled Diagram',
  hasUnsavedChanges = false,
  currentDiagramId = null,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [layoutDirection, setLayoutDirection] = useState<LayoutDirection>('TB');
  const [spacing, setSpacing] = useState('normal');
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportUrl, setExportUrl] = useState('');
  const [urlCopied, setUrlCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);

  const {
    mermaidCode,
    nodes,
    edges,
    setMermaidCode,
    setNodes,
    resetDiagram,
  } = useDiagramStore();

  const getSpacingValues = useCallback(() => {
    const spacingOption = SPACING_OPTIONS.find(s => s.value === spacing) || SPACING_OPTIONS[1];
    return { rankSep: spacingOption.rankSep, nodeSep: spacingOption.nodeSep };
  }, [spacing]);

  const handleAutoLayout = useCallback(
    (direction?: LayoutDirection, newSpacing?: string) => {
      const dir = direction || layoutDirection;
      if (nodes.length === 0) return;

      const spacingOption = SPACING_OPTIONS.find(s => s.value === (newSpacing || spacing)) || SPACING_OPTIONS[1];

      const layoutedNodes = applyHierarchicalLayout(nodes, edges, {
        direction: dir,
        rankSep: spacingOption.rankSep,
        nodeSep: spacingOption.nodeSep,
        edgeSep: spacingOption.nodeSep / 2,
      });

      setNodes(layoutedNodes);

      const newCode = serializeToMermaid(layoutedNodes, edges, {
        direction: dir,
        includePositions: false,
      });
      setMermaidCode(newCode);

      if (direction) {
        setLayoutDirection(direction);
        onLayoutChange?.(direction);
      }
    },
    [nodes, edges, layoutDirection, spacing, setNodes, setMermaidCode, onLayoutChange]
  );

  const handleDirectionChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const direction = event.target.value as LayoutDirection;
      setLayoutDirection(direction);
      handleAutoLayout(direction);
    },
    [handleAutoLayout]
  );

  const handleSpacingChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const newSpacing = event.target.value;
      setSpacing(newSpacing);
      handleAutoLayout(undefined, newSpacing);
    },
    [handleAutoLayout]
  );

  const handleCopyCode = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(mermaidCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1600);
    } catch (error) {
      console.error('Failed to copy code:', error);
    }
  }, [mermaidCode]);

  const handleDownloadCode = useCallback(() => {
    const blob = new Blob([mermaidCode], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'diagram.mmd';
    link.click();
    URL.revokeObjectURL(url);
  }, [mermaidCode]);

  const handleExportPng = useCallback(async () => {
    const element = document.querySelector('.react-flow') as HTMLElement;
    if (!element) return;

    try {
      const dataUrl = await toPng(element, {
        backgroundColor: '#ffffff',
        quality: 1,
        pixelRatio: 2,
      });

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'diagram.png';
      link.click();
    } catch (error) {
      console.error('Failed to export PNG:', error);
    }
  }, []);

  const handleExportSvg = useCallback(async () => {
    const element = document.querySelector('.react-flow') as HTMLElement;
    if (!element) return;

    try {
      const dataUrl = await toSvg(element, {
        backgroundColor: '#ffffff',
      });

      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'diagram.svg';
      link.click();
    } catch (error) {
      console.error('Failed to export SVG:', error);
    }
  }, []);

  const handleImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        if (content) {
          setMermaidCode(content);
        }
      };
      reader.readAsText(file);

      event.target.value = '';
    },
    [setMermaidCode]
  );

  const handleReset = useCallback(() => {
    if (window.confirm('Are you sure you want to reset the diagram? This will clear all changes.')) {
      resetDiagram();
    }
  }, [resetDiagram]);

  const handleFitView = useCallback(() => {
    const fitButton = document.querySelector('.react-flow__controls-fitview') as HTMLButtonElement;
    fitButton?.click();
  }, []);

  const handleExportUrl = useCallback(() => {
    const allNodePositions: Record<string, { x: number; y: number; width?: number; height?: number }> = {};
    nodes.forEach((node) => {
      allNodePositions[node.id] = {
        x: Math.round(node.position.x),
        y: Math.round(node.position.y),
        width: (node.style?.width as number) || undefined,
        height: (node.style?.height as number) || undefined,
      };
    });

    const data = {
      mermaidCode,
      nodePositions: allNodePositions,
      name: diagramName,
    };

    const json = JSON.stringify(data);
    const encoded = encodeURIComponent(json);
    const base64 = btoa(encoded).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    const url = `${window.location.origin}${window.location.pathname}#/diagram-view?data=${base64}`;
    setExportUrl(url);
    setShowExportDialog(true);
    setUrlCopied(false);
  }, [mermaidCode, nodes, diagramName]);

  const handleCopyExportUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(exportUrl);
      setUrlCopied(true);
      setTimeout(() => setUrlCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy URL:', error);
    }
  }, [exportUrl]);

  return (
    <div className={styles.toolbar}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".mmd,.mermaid,.txt"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      <div className={styles.toolbarGroup}>
        <span className={styles.toolbarDiagramName}>
          {diagramName}
          {hasUnsavedChanges && <span className={styles.unsavedIndicator}>*</span>}
        </span>
      </div>

      <div className={styles.toolbarDivider} />

      <div className={styles.toolbarGroup}>
        <button
          className={styles.toolbarButton}
          onClick={onOpen}
          title="Open Diagram (Ctrl+O)"
        >
          <FolderOpen size={16} />
          <span>Open</span>
        </button>
        <button
          className={`${styles.toolbarButton} ${hasUnsavedChanges ? styles.toolbarButtonPrimary : ''}`}
          onClick={currentDiagramId ? onSave : onSaveAs}
          title={currentDiagramId ? "Save Diagram (Ctrl+S)" : "Save As (Ctrl+S)"}
        >
          <Save size={16} />
          <span>Save</span>
        </button>
        <button
          className={styles.toolbarButton}
          onClick={onSaveAs}
          title="Save As New Diagram (Ctrl+Shift+S)"
        >
          <FilePlus size={16} />
          <span>Save As</span>
        </button>
      </div>

      <div className={styles.toolbarDivider} />

      <div className={styles.toolbarGroup}>
        <label className={styles.toolbarLabel}>Direction:</label>
        <select
          className={styles.toolbarSelect}
          value={layoutDirection}
          onChange={handleDirectionChange}
        >
          {LAYOUT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.icon} {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.toolbarGroup}>
        <label className={styles.toolbarLabel}>Spacing:</label>
        <select
          className={styles.toolbarSelect}
          value={spacing}
          onChange={handleSpacingChange}
          style={{ minWidth: '120px' }}
        >
          {SPACING_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.toolbarGroup}>
        <button
          className={styles.toolbarButton}
          onClick={() => handleAutoLayout()}
          title="Re-apply Auto Layout"
        >
          <LayoutGrid size={16} />
          <span>Layout</span>
        </button>
        <button
          className={styles.toolbarButton}
          onClick={handleFitView}
          title="Fit to View"
        >
          <Maximize size={16} />
          <span>Fit</span>
        </button>
      </div>

      <div className={styles.toolbarDivider} />

      <div className={styles.toolbarGroup}>
        <button className={styles.toolbarButton} onClick={handleImport} title="Import Mermaid File">
          <Upload size={16} />
          <span>Import</span>
        </button>
        <button className={styles.toolbarButton} onClick={handleDownloadCode} title="Download Mermaid Code">
          <Download size={16} />
          <span>Download</span>
        </button>
      </div>

      <div className={styles.toolbarDivider} />

      <div className={styles.toolbarGroup}>
        <button className={styles.toolbarButton} onClick={handleExportPng} title="Export as PNG">
          <Image size={16} />
          <span>PNG</span>
        </button>
        <button className={styles.toolbarButton} onClick={handleExportSvg} title="Export as SVG">
          <FileCode size={16} />
          <span>SVG</span>
        </button>
        <button className={styles.toolbarButton} onClick={handleCopyCode} title="Copy Mermaid Code">
          {codeCopied ? <Check size={16} /> : <Copy size={16} />}
          <span>{codeCopied ? 'Copied' : 'Copy'}</span>
        </button>
        <button className={`${styles.toolbarButton} ${styles.toolbarButtonShare}`} onClick={handleExportUrl} title="Generate shareable view-only URL">
          <Share2 size={16} />
          <span>Share</span>
        </button>
      </div>

      <div className={styles.toolbarDivider} />

      <div className={styles.toolbarGroup}>
        <button className={`${styles.toolbarButton} ${styles.toolbarButtonDanger}`} onClick={handleReset} title="Reset Diagram">
          <Trash2 size={16} />
          <span>Reset</span>
        </button>
      </div>

      {showExportDialog && (
        <div className={styles.exportDialogOverlay} onClick={() => setShowExportDialog(false)}>
          <div className={styles.exportDialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.exportDialogHeader}>
              <Share2 size={20} />
              <h3>Share Diagram</h3>
              <button
                className={styles.exportDialogClose}
                onClick={() => setShowExportDialog(false)}
              >
                &times;
              </button>
            </div>
            <div className={styles.exportDialogContent}>
              <p className={styles.exportDialogDesc}>
                Share this view-only link with others. They can view and interact with the diagram but cannot edit it.
              </p>
              <div className={styles.exportUrlContainer}>
                <input
                  type="text"
                  value={exportUrl}
                  readOnly
                  className={styles.exportUrlInput}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <button
                  className={`${styles.exportCopyBtn} ${urlCopied ? styles.exportCopyBtnSuccess : ''}`}
                  onClick={handleCopyExportUrl}
                >
                  {urlCopied ? <Check size={16} /> : <Copy size={16} />}
                  {urlCopied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <div className={styles.exportDialogActions}>
                <a
                  href={exportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.exportPreviewBtn}
                >
                  <Link size={16} />
                  Open in New Tab
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Toolbar;
