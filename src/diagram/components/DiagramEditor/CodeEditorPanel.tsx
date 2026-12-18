import React, { useEffect, useRef, useCallback } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from '@codemirror/language';
import { mermaid } from 'codemirror-lang-mermaid';
import { useDiagramStore } from '../../stores/diagramStore';
import styles from './styles.module.css';

interface CodeEditorPanelProps {
  onCodeChange?: (code: string) => void;
}

const CodeEditorPanel: React.FC<CodeEditorPanelProps> = ({ onCodeChange }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const { mermaidCode, setMermaidCode, parseError } = useDiagramStore();

  const createTheme = () => {
    return EditorView.theme({
      '&': {
        height: '100%',
        fontSize: '13px',
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      },
      '.cm-content': {
        padding: '12px 0',
      },
      '.cm-line': {
        padding: '0 16px',
      },
      '.cm-gutters': {
        backgroundColor: 'var(--ifm-background-surface-color)',
        color: 'var(--ifm-color-content-secondary)',
        border: 'none',
        borderRight: '1px solid var(--ifm-color-emphasis-200)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'var(--ifm-color-emphasis-100)',
      },
      '.cm-activeLine': {
        backgroundColor: 'var(--ifm-color-emphasis-100)',
      },
      '&.cm-focused .cm-cursor': {
        borderLeftColor: 'var(--ifm-color-primary)',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
        backgroundColor: 'var(--ifm-color-primary-lightest)',
      },
    });
  };

  const handleUpdate = useCallback(
    (update: { docChanged: boolean; state: EditorState }) => {
      if (update.docChanged) {
        const newCode = update.state.doc.toString();
        setMermaidCode(newCode);
        onCodeChange?.(newCode);
      }
    },
    [setMermaidCode, onCodeChange]
  );

  useEffect(() => {
    if (!editorRef.current || viewRef.current) return;

    const state = EditorState.create({
      doc: mermaidCode,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        bracketMatching(),
        syntaxHighlighting(defaultHighlightStyle),
        mermaid(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        createTheme(),
        EditorView.updateListener.of(handleUpdate),
        EditorView.lineWrapping,
      ],
    });

    viewRef.current = new EditorView({
      state,
      parent: editorRef.current,
    });

    return () => {
      viewRef.current?.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!viewRef.current) return;

    const currentContent = viewRef.current.state.doc.toString();
    if (currentContent !== mermaidCode) {
      viewRef.current.dispatch({
        changes: {
          from: 0,
          to: currentContent.length,
          insert: mermaidCode,
        },
      });
    }
  }, [mermaidCode]);

  return (
    <div className={styles.codePanel}>
      <div className={styles.codePanelHeader}>
        <div className={styles.codePanelTitle}>
          <span className={styles.codePanelTitleIcon}>Edit</span>
          Mermaid Code
        </div>
      </div>
      {parseError && (
        <div className={styles.errorBanner}>
          <span className={styles.errorIcon}>Warning</span>
          {parseError}
        </div>
      )}
      <div className={styles.codeEditorWrapper} ref={editorRef} />
    </div>
  );
};

export default CodeEditorPanel;
