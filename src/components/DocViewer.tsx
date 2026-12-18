import React, { useEffect, useMemo, useState } from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Calendar, ChevronRight, Edit3, FilePlus2, Save, Trash2, User, X } from 'lucide-react';
import { DocPage, Microservice, Project } from '../types/docs';
import { headingId, textFromChildren } from '../utils/text';
import { MermaidBlock } from './MermaidBlock';

interface DocViewerProps {
  project: Project;
  service: Microservice;
  doc: DocPage | null;
  onSelectDoc: (docId: string) => void;
  onUpdateDoc: (docId: string, updated: Partial<DocPage>) => void;
  onDeleteDoc: (docId: string) => void;
  onOpenNewDoc: () => void;
  onNavigateOverview: () => void;
}

interface TocHeading {
  id: string;
  text: string;
  depth: number;
}

function extractHeadings(markdown: string): TocHeading[] {
  const headings: TocHeading[] = [];
  let inCodeBlock = false;
  for (const line of markdown.split('\n')) {
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    const match = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (match) {
      const text = match[2].replace(/[`*_]/g, '').trim();
      headings.push({ id: headingId(text), text, depth: match[1].length });
    }
  }
  return headings;
}

const scrollToHeading = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const CALLOUT_LABELS: Record<string, string> = {
  NOTE: 'Eslatma',
  TIP: 'Maslahat',
  IMPORTANT: 'Muhim',
  WARNING: 'Diqqat',
  CAUTION: 'Ehtiyot bo‘ling',
};

/** Renders GitHub-style `> [!TIP]` blockquotes as labelled callouts. */
const Blockquote: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const nodes = React.Children.toArray(children);
  const firstIdx = nodes.findIndex((n) => React.isValidElement(n));
  const first = nodes[firstIdx] as React.ReactElement<{ children?: React.ReactNode }> | undefined;
  if (first) {
    const inner = React.Children.toArray(first.props.children);
    const match = typeof inner[0] === 'string' ? /^\[!(\w+)\]\s*/.exec(inner[0]) : null;
    const label = match && CALLOUT_LABELS[match[1].toUpperCase()];
    if (match && label) {
      const rest = [(inner[0] as string).slice(match[0].length), ...inner.slice(1)];
      const replaced = [...nodes];
      replaced[firstIdx] = React.cloneElement(first, {}, ...rest);
      return (
        <blockquote className={`callout callout-${match[1].toLowerCase()}`}>
          <span className="callout-label">{label}</span>
          {replaced}
        </blockquote>
      );
    }
  }
  return <blockquote>{children}</blockquote>;
};

// TOC uses buttons + scrollIntoView instead of #anchors, because the hash is used for routing.
const markdownComponents: Components = {
  pre: ({ children, node: _node, ...rest }) => {
    // ```mermaid fenced blocks -> rendered diagram
    const child = React.Children.toArray(children)[0];
    if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(child)) {
      const cls = child.props.className || '';
      if (/\blanguage-mermaid\b/.test(cls)) {
        return <MermaidBlock code={String(textFromChildren(child.props.children)).replace(/\n$/, '')} />;
      }
    }
    return <pre {...rest}>{children}</pre>;
  },
  blockquote: ({ children }) => <Blockquote>{children}</Blockquote>,
  h2: ({ children }) => <h2 id={headingId(textFromChildren(children))}>{children}</h2>,
  h3: ({ children }) => <h3 id={headingId(textFromChildren(children))}>{children}</h3>,
  a: ({ href, children }) => {
    if (href?.startsWith('#')) {
      return (
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault();
            scrollToHeading(href.slice(1));
          }}
        >
          {children}
        </a>
      );
    }
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
};

export const DocViewer: React.FC<DocViewerProps> = ({
  project,
  service,
  doc,
  onSelectDoc,
  onUpdateDoc,
  onDeleteDoc,
  onOpenNewDoc,
  onNavigateOverview,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftContent, setDraftContent] = useState('');

  const headings = useMemo(() => (doc ? extractHeadings(doc.content) : []), [doc]);
  const categories = useMemo(() => Array.from(new Set(service.docs.map((d) => d.category))), [service.docs]);

  const currentIndex = doc ? service.docs.findIndex((d) => d.id === doc.id) : -1;
  const prevDoc = currentIndex > 0 ? service.docs[currentIndex - 1] : null;
  const nextDoc = currentIndex >= 0 && currentIndex < service.docs.length - 1 ? service.docs[currentIndex + 1] : null;

  const isDirty =
    isEditing && !!doc && (draftTitle !== doc.title || draftCategory !== doc.category || draftContent !== doc.content);

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const startEditing = () => {
    if (!doc) return;
    setDraftTitle(doc.title);
    setDraftCategory(doc.category);
    setDraftContent(doc.content);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    if (isDirty && !window.confirm('Saqlanmagan o‘zgarishlar bekor qilinsinmi?')) return;
    setIsEditing(false);
  };

  const handleSave = () => {
    if (!doc) return;
    onUpdateDoc(doc.id, {
      title: draftTitle.trim() || doc.title,
      category: draftCategory.trim() || doc.category,
      content: draftContent,
    });
    setIsEditing(false);
  };

  const handleDelete = () => {
    if (!doc) return;
    if (window.confirm(`"${doc.title}" sahifasi o‘chirilsinmi? Bu amalni qaytarib bo‘lmaydi.`)) {
      onDeleteDoc(doc.id);
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      cancelEditing();
    }
  };

  if (!doc) {
    return (
      <main className="main-content">
        <div className="empty-state card">
          <h2>Hujjatlar hali yaratilmagan</h2>
          <p>
            <strong>{service.name}</strong> mikroservisi uchun birinchi Markdown hujjatini yarating.
          </p>
          <button className="btn btn-primary" onClick={onOpenNewDoc}>
            <FilePlus2 size={14} />
            <span>Yangi sahifa</span>
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="main-content">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
            {project.name}
          </button>
          <ChevronRight size={13} />
          <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
            {service.name}
          </button>
          <ChevronRight size={13} />
          <span>{doc.category}</span>
          <ChevronRight size={13} />
          <span className="current">{doc.title}</span>
        </nav>

        <div className="toolbar">
          <div className="toolbar-meta">
            <span>
              <User size={13} /> {doc.author}
            </span>
            <span>
              <Calendar size={13} /> Yangilangan: {doc.updatedAt}
            </span>
          </div>

          <div className="toolbar-actions">
            {!isEditing ? (
              <>
                <button className="btn btn-secondary btn-sm" onClick={startEditing}>
                  <Edit3 size={13} />
                  <span>Tahrirlash</span>
                </button>
                <button
                  className="btn btn-secondary btn-sm btn-danger-text"
                  onClick={handleDelete}
                  title="Sahifani o‘chirish"
                  aria-label="Sahifani o‘chirish"
                >
                  <Trash2 size={13} />
                </button>
              </>
            ) : (
              <>
                <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={!isDirty} title="Ctrl+S">
                  <Save size={13} />
                  <span>Saqlash</span>
                </button>
                <button className="btn btn-secondary btn-sm" onClick={cancelEditing}>
                  <X size={13} />
                  <span>Bekor qilish</span>
                </button>
              </>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="doc-editor" onKeyDown={handleEditorKeyDown}>
            <div className="doc-editor-row">
              <div>
                <label className="field-label" htmlFor="doc-title">
                  Sahifa sarlavhasi
                </label>
                <input
                  id="doc-title"
                  className="input-field"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="doc-category">
                  Kategoriya
                </label>
                <input
                  id="doc-category"
                  className="input-field"
                  list="doc-category-list"
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                />
                <datalist id="doc-category-list">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="doc-content">
                Markdown kontent <span className="field-hint">(Ctrl+S — saqlash, Esc — bekor qilish)</span>
              </label>
              <textarea
                id="doc-content"
                className="yaml-editor-textarea"
                style={{ minHeight: 420 }}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <article className="markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {doc.content}
            </ReactMarkdown>
          </article>
        )}

        {!isEditing && (prevDoc || nextDoc) && (
          <div className="doc-pagination">
            {prevDoc ? (
              <button className="pagination-card" onClick={() => onSelectDoc(prevDoc.id)}>
                <div className="pagination-label">← Oldingi</div>
                <div className="pagination-title">{prevDoc.title}</div>
              </button>
            ) : (
              <div />
            )}
            {nextDoc ? (
              <button className="pagination-card next" onClick={() => onSelectDoc(nextDoc.id)}>
                <div className="pagination-label">Keyingi →</div>
                <div className="pagination-title">{nextDoc.title}</div>
              </button>
            ) : (
              <div />
            )}
          </div>
        )}
      </main>

      {!isEditing && headings.length > 0 && (
        <aside className="toc-panel" aria-label="Ushbu sahifada">
          <div className="toc-title">Ushbu sahifada</div>
          {headings.map((h, idx) => (
            <button
              key={`${h.id}-${idx}`}
              type="button"
              className={`toc-link ${h.depth === 3 ? 'depth-3' : ''}`}
              onClick={() => scrollToHeading(h.id)}
            >
              {h.text}
            </button>
          ))}
        </aside>
      )}
    </>
  );
};
