import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { DocPage, Microservice, Project } from '../types/docs';
import { getServiceSpecs, parseSpecCached } from '../utils/specs';
import { slugify, todayIso, uniqueSuffix } from '../utils/text';

/* Shared modal shell: Escape / backdrop click closes, body scroll is locked. */
const ModalShell: React.FC<{
  title: React.ReactNode;
  onClose: () => void;
  onSubmit?: (e: React.FormEvent) => void;
  maxWidth?: number;
  children: React.ReactNode;
  footer?: React.ReactNode;
  headerContent?: React.ReactNode;
}> = ({ title, onClose, onSubmit, maxWidth, children, footer, headerContent }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const Tag = onSubmit ? 'form' : 'div';
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <Tag
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        style={maxWidth ? { maxWidth } : undefined}
        onSubmit={onSubmit}
      >
        <div className="modal-header">
          {headerContent ?? <strong className="modal-title">{title}</strong>}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish">
            <X size={15} />
          </button>
        </div>
        {children}
        {footer && <div className="modal-footer">{footer}</div>}
      </Tag>
    </div>
  );
};

/* 1. Quick search (Ctrl+K) */
interface SearchModalProps {
  projects: Project[];
  selectedProject: Project | null;
  onClose: () => void;
  onJumpToDoc: (projectId: string, serviceId: string, docId: string) => void;
  onJumpToEndpoint: (projectId: string, serviceId: string, specId: string, endpointId: string) => void;
}

interface SearchItem {
  key: string;
  type: 'doc' | 'endpoint';
  projectId: string;
  serviceId: string;
  specId?: string;
  id: string;
  title: string;
  subtitle: string;
  method?: string;
}

const MAX_RESULTS = 30;

export const SearchModal: React.FC<SearchModalProps> = ({
  projects,
  selectedProject,
  onClose,
  onJumpToDoc,
  onJumpToEndpoint,
}) => {
  const [query, setQuery] = useState('');
  const [scopeAll, setScopeAll] = useState(!selectedProject);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const targetProjects = scopeAll || !selectedProject ? projects : [selectedProject];
    const items: SearchItem[] = [];

    outer: for (const proj of targetProjects) {
      for (const svc of proj.microservices) {
        for (const doc of svc.docs) {
          if (!q || doc.title.toLowerCase().includes(q) || doc.category.toLowerCase().includes(q) || doc.content.toLowerCase().includes(q)) {
            items.push({
              key: `doc-${proj.id}-${svc.id}-${doc.id}`,
              type: 'doc',
              projectId: proj.id,
              serviceId: svc.id,
              id: doc.id,
              title: doc.title,
              subtitle: `${proj.name} / ${svc.name} · ${doc.category}`,
            });
            if (items.length >= MAX_RESULTS) break outer;
          }
        }
        for (const spec of getServiceSpecs(svc)) {
          const parsed = parseSpecCached(spec.yaml).spec;
          if (!parsed) continue;
          for (const ep of parsed.endpoints) {
            if (!q || ep.path.toLowerCase().includes(q) || ep.summary.toLowerCase().includes(q) || ep.method.toLowerCase() === q) {
              items.push({
                key: `ep-${proj.id}-${svc.id}-${spec.id}-${ep.id}`,
                type: 'endpoint',
                projectId: proj.id,
                serviceId: svc.id,
                specId: spec.id,
                id: ep.id,
                title: ep.path,
                subtitle: `${proj.name} / ${svc.name} · ${ep.summary}`,
                method: ep.method,
              });
              if (items.length >= MAX_RESULTS) break outer;
            }
          }
        }
      }
    }
    return items;
  }, [query, scopeAll, projects, selectedProject]);

  useEffect(() => setActiveIndex(0), [query, scopeAll]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const choose = (item: SearchItem | undefined) => {
    if (!item) return;
    if (item.type === 'doc') onJumpToDoc(item.projectId, item.serviceId, item.id);
    else onJumpToEndpoint(item.projectId, item.serviceId, item.specId!, item.id);
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(results[activeIndex]);
    }
  };

  return (
    <ModalShell
      title="Qidiruv"
      onClose={onClose}
      maxWidth={620}
      headerContent={
        <div className="search-input-wrap">
          <Search size={17} className="muted" />
          <input
            autoFocus
            className="search-input"
            placeholder="Hujjatlar va API endpointlarni qidirish..."
            aria-label="Qidiruv"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      }
    >
      {selectedProject && (
        <div className="search-scope">
          <span className="muted">
            Doira: <strong>{scopeAll ? 'Barcha loyihalar' : selectedProject.name}</strong>
          </span>
          <label className="checkbox-label">
            <input type="checkbox" checked={scopeAll} onChange={(e) => setScopeAll(e.target.checked)} />
            <span>Barcha loyihalardan qidirish</span>
          </label>
        </div>
      )}

      <div className="search-results" ref={listRef} role="listbox">
        {results.length === 0 ? (
          <div className="search-empty">Hech narsa topilmadi.</div>
        ) : (
          results.map((item, idx) => (
            <button
              key={item.key}
              data-index={idx}
              role="option"
              aria-selected={idx === activeIndex}
              className={`dropdown-item ${idx === activeIndex ? 'active' : ''}`}
              onMouseMove={() => setActiveIndex(idx)}
              onClick={() => choose(item)}
            >
              {item.type === 'doc' ? (
                <BookOpen size={15} style={{ color: 'var(--accent)', marginTop: 3, flexShrink: 0 }} />
              ) : (
                <span className={`method-badge method-${item.method}`}>{item.method}</span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className={`dropdown-item-title ${item.type === 'endpoint' ? 'mono' : ''}`}>
                  <span className="truncate">{item.title}</span>
                </div>
                <div className="dropdown-item-desc truncate">{item.subtitle}</div>
              </div>
            </button>
          ))
        )}
      </div>
      <div className="search-hint">
        <span><span className="kbd">↑</span> <span className="kbd">↓</span> tanlash</span>
        <span><span className="kbd">Enter</span> ochish</span>
        <span><span className="kbd">Esc</span> yopish</span>
      </div>
    </ModalShell>
  );
};

/* 2. Create project */
interface CreateProjectModalProps {
  onClose: () => void;
  onCreate: (project: Project) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [badge, setBadge] = useState('Internal Platform');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#2563eb');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const slug = slugify(cleanName, 'project');
    const suffix = uniqueSuffix();

    onCreate({
      id: `${slug}-${suffix}`,
      slug,
      name: cleanName,
      description: description.trim() || `${cleanName} loyihasi uchun texnik dokumentatsiya.`,
      accentColor,
      badge: badge.trim() || 'Platform',
      version: 'v1.0.0',
      microservices: [
        {
          id: `core-api-${suffix}`,
          slug: 'core-api',
          name: `${cleanName} Core API`,
          description: 'Asosiy backend mikroservis.',
          version: 'v1.0.0',
          status: 'beta',
          techStack: ['REST', 'OpenAPI 3.1'],
          baseUrl: `https://api.trastpay.uz/${slug}/v1`,
          ownerTeam: 'Platform Team',
          docs: [
            {
              id: `getting-started-${suffix}`,
              slug: 'getting-started',
              title: 'Tez boshlash',
              category: 'Getting Started',
              updatedAt: todayIso(),
              author: 'Developer',
              content: `# ${cleanName} — Tez boshlash\n\nUshbu loyiha uchun hujjatlar va OpenAPI spetsifikatsiyasini **YAML Studio** orqali yuklang.\n`,
            },
          ],
          changelog: [],
          openApiYaml: '',
          openApiSpecs: [],
        },
      ],
    });
    onClose();
  };

  return (
    <ModalShell
      title="Yangi loyiha"
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            Yaratish
          </button>
        </>
      }
    >
      <div className="modal-body">
        <div>
          <label className="field-label" htmlFor="proj-name">
            Loyiha nomi *
          </label>
          <input
            id="proj-name"
            required
            autoFocus
            maxLength={200}
            className="input-field"
            placeholder="Masalan: TrastMobile"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="form-row-2">
          <div>
            <label className="field-label" htmlFor="proj-badge">
              Kategoriya
            </label>
            <input id="proj-badge" maxLength={200} className="input-field" value={badge} onChange={(e) => setBadge(e.target.value)} />
          </div>
          <div style={{ maxWidth: 120 }}>
            <label className="field-label" htmlFor="proj-color">
              Rang
            </label>
            <input
              id="proj-color"
              type="color"
              className="input-field"
              style={{ height: 39, padding: 4 }}
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="proj-desc">
            Tavsif
          </label>
          <textarea
            id="proj-desc"
            className="textarea-field"
            rows={3}
            maxLength={5000}
            placeholder="Loyiha haqida qisqacha..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </div>
    </ModalShell>
  );
};

/* 3. Create microservice */
interface CreateServiceModalProps {
  projectName: string;
  onClose: () => void;
  onCreate: (service: Microservice) => void;
}

export const CreateServiceModal: React.FC<CreateServiceModalProps> = ({ projectName, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://api.trastpay.uz/v1');
  const [techStack, setTechStack] = useState('Go, PostgreSQL, Redis');
  const [ownerTeam, setOwnerTeam] = useState('Backend Team');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const slug = slugify(cleanName, 'service');
    const suffix = uniqueSuffix();

    onCreate({
      id: `${slug}-${suffix}`,
      slug,
      name: cleanName,
      description: description.trim() || `${cleanName} mikroservisi.`,
      version: 'v1.0.0',
      status: 'beta',
      techStack: techStack
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      baseUrl: baseUrl.trim(),
      ownerTeam: ownerTeam.trim() || 'Backend Team',
      docs: [
        {
          id: `intro-${suffix}`,
          slug: 'intro',
          title: 'Kirish',
          category: 'Getting Started',
          updatedAt: todayIso(),
          author: 'Developer',
          content: `# ${cleanName}\n\n${description.trim() || 'Mikroservis hujjatlari.'}\n${baseUrl.trim() ? `\n## Base URL\n\n\`${baseUrl.trim()}\`\n` : ''}`,
        },
      ],
      changelog: [],
      openApiYaml: '',
      openApiSpecs: [],
    });
    onClose();
  };

  return (
    <ModalShell
      title={`${projectName} — yangi mikroservis`}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            Qo‘shish
          </button>
        </>
      }
    >
      <div className="modal-body">
        <div>
          <label className="field-label" htmlFor="svc-name">
            Mikroservis nomi *
          </label>
          <input
            id="svc-name"
            required
            autoFocus
            maxLength={200}
            className="input-field"
            placeholder="Masalan: Notification Service"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="svc-url">
            Base URL
          </label>
          <input id="svc-url" maxLength={500} className="input-field mono" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </div>
        <div className="form-row-2">
          <div>
            <label className="field-label" htmlFor="svc-stack">
              Tech stack (vergul bilan)
            </label>
            <input id="svc-stack" className="input-field" value={techStack} onChange={(e) => setTechStack(e.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="svc-team">
              Mas'ul jamoa
            </label>
            <input id="svc-team" maxLength={200} className="input-field" value={ownerTeam} onChange={(e) => setOwnerTeam(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="svc-desc">
            Tavsif
          </label>
          <textarea
            id="svc-desc"
            className="textarea-field"
            rows={2}
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </div>
    </ModalShell>
  );
};

/* 4. Create doc page */
interface CreateDocModalProps {
  serviceName: string;
  existingCategories: string[];
  onClose: () => void;
  onCreate: (doc: DocPage) => void;
}

const DEFAULT_CATEGORIES = ['Getting Started', 'Architecture', 'Guides', 'Deployment'];

export const CreateDocModal: React.FC<CreateDocModalProps> = ({ serviceName, existingCategories, onClose, onCreate }) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(existingCategories[0] || 'Guides');
  const categories = Array.from(new Set([...existingCategories, ...DEFAULT_CATEGORIES]));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const slug = slugify(cleanTitle, 'doc');

    onCreate({
      id: `${slug}-${uniqueSuffix()}`,
      slug,
      title: cleanTitle,
      category: category.trim() || 'Guides',
      updatedAt: todayIso(),
      author: 'Developer',
      content: `# ${cleanTitle}\n\n**${serviceName}** mikroservisi uchun yangi hujjat sahifasi.\n\n## Asosiy ma'lumotlar\n\nBu yerga Markdown formatida hujjat yozing...\n`,
    });
    onClose();
  };

  return (
    <ModalShell
      title={`Yangi sahifa — ${serviceName}`}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            Yaratish
          </button>
        </>
      }
    >
      <div className="modal-body">
        <div>
          <label className="field-label" htmlFor="doc-new-title">
            Sahifa nomi *
          </label>
          <input
            id="doc-new-title"
            required
            autoFocus
            maxLength={200}
            className="input-field"
            placeholder="Masalan: Rate limiting va xavfsizlik"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="doc-new-category">
            Kategoriya <span className="field-hint">(ro‘yxatdan tanlang yoki yangisini yozing)</span>
          </label>
          <input
            id="doc-new-category"
            className="input-field"
            list="doc-new-category-list"
            maxLength={200}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <datalist id="doc-new-category-list">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </div>
    </ModalShell>
  );
};
