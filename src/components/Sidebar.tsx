import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronRight, FileText, FolderOpen, Plus, Search, Tag, Upload, Workflow, X } from 'lucide-react';
import {
  ActiveSection,
  ApiSpecEntry,
  DocPage,
  Microservice,
  ParsedOpenApiSpec,
  Project,
} from '../types/docs';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  project: Project;
  service: Microservice;
  activeSection: ActiveSection;
  selectedDocId: string | null;
  selectedEndpointId: string | null;
  selectedTag: string | null;
  onSelectIntro: () => void;
  onSelectTag: (tag: string) => void;
  selectedDiagramId: string | null;
  onSelectDiagram: (diagramId: string | undefined) => void;
  parsedSpec: ParsedOpenApiSpec | null;
  specs: ApiSpecEntry[];
  selectedSpecId: string | null;
  onSelectSpec: (specId: string) => void;
  onSelectDoc: (docId: string) => void;
  onSelectEndpoint: (endpointId: string) => void;
  onSelectService: (serviceId: string) => void;
  onOpenNewDoc: () => void;
  onOpenYamlStudio: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onClose,
  project,
  service,
  activeSection,
  selectedDocId,
  selectedEndpointId,
  selectedTag,
  onSelectIntro,
  onSelectTag,
  selectedDiagramId,
  onSelectDiagram,
  parsedSpec,
  specs,
  selectedSpecId,
  onSelectSpec,
  onSelectDoc,
  onSelectEndpoint,
  onSelectService,
  onOpenNewDoc,
  onOpenYamlStudio,
}) => {
  const [filterText, setFilterText] = useState('');
  const [collapsedTags, setCollapsedTags] = useState<Set<string>>(new Set());
  const toggleTag = (name: string) =>
    setCollapsedTags((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const groupedDocs = useMemo(() => {
    const map = new Map<string, DocPage[]>();
    for (const doc of service.docs) {
      if (!map.has(doc.category)) map.set(doc.category, []);
      map.get(doc.category)!.push(doc);
    }
    return Array.from(map.entries());
  }, [service.docs]);

  const filteredTags = useMemo(() => {
    if (!parsedSpec) return [];
    const q = filterText.trim().toLowerCase();
    if (!q) return parsedSpec.tags;
    return parsedSpec.tags
      .map((tag) => ({
        ...tag,
        endpoints: tag.endpoints.filter(
          (ep) =>
            ep.path.toLowerCase().includes(q) ||
            ep.summary.toLowerCase().includes(q) ||
            ep.method.toLowerCase().includes(q)
        ),
      }))
      .filter((t) => t.endpoints.length > 0);
  }, [parsedSpec, filterText]);

  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Bo‘lim navigatsiyasi">
        <div className="sidebar-context-card">
          <div className="sidebar-context-top">
            <span className="sidebar-service-name truncate">{service.name}</span>
            <span className={`status-pill status-${service.status}`}>{service.status}</span>
            <button className="icon-btn sidebar-close" onClick={onClose} aria-label="Menyuni yopish">
              <X size={15} />
            </button>
          </div>
          <div className="sidebar-meta">
            <span className="mono">{service.version}</span>
            <span>·</span>
            <span>{service.ownerTeam}</span>
          </div>
        </div>

        {activeSection === 'overview' && (
          <div>
            <div className="sidebar-section-header">
              <span className="truncate">{project.name} servislari</span>
              <span>{project.microservices.length}</span>
            </div>
            <div className="sidebar-group">
              {project.microservices.map((svc) => (
                <button
                  key={svc.id}
                  className={`sidebar-item ${svc.id === service.id ? 'active' : ''}`}
                  onClick={() => onSelectService(svc.id)}
                >
                  <FolderOpen size={15} style={{ flexShrink: 0 }} />
                  <span className="truncate" style={{ flex: 1 }}>
                    {svc.name}
                  </span>
                  <span className="mono" style={{ fontSize: 11, opacity: 0.7 }}>
                    {svc.version}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'docs' && (
          <>
            {groupedDocs.length === 0 && <div className="sidebar-empty">Hali hujjat sahifalari yo‘q.</div>}
            {groupedDocs.map(([category, pages]) => (
              <div key={category}>
                <div className="sidebar-section-header">
                  <span className="truncate">{category}</span>
                  <span>{pages.length}</span>
                </div>
                <div className="sidebar-group">
                  {pages.map((doc) => (
                    <button
                      key={doc.id}
                      className={`sidebar-item ${selectedDocId === doc.id ? 'active' : ''}`}
                      aria-current={selectedDocId === doc.id ? 'page' : undefined}
                      onClick={() => onSelectDoc(doc.id)}
                    >
                      <FileText size={14} style={{ flexShrink: 0 }} />
                      <span className="truncate">{doc.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <button className="dropdown-action-btn" onClick={onOpenNewDoc}>
              <Plus size={14} />
              <span>Yangi sahifa</span>
            </button>
          </>
        )}

        {activeSection === 'diagrams' && (
          <>
            <div>
              <div className="sidebar-section-header">
                <span>Diagrammalar</span>
                <span>{service.diagrams?.length || 0}</span>
              </div>
              {!service.diagrams?.length && (
                <div className="sidebar-empty">
                  Hali saqlangan diagramma yo‘q. Muharrirda Mermaid kod yozing va <strong>Save</strong> tugmasini bosing.
                </div>
              )}
              <div className="sidebar-group">
                {(service.diagrams || []).map((d) => (
                  <button
                    key={d.id}
                    className={`sidebar-item ${selectedDiagramId === d.id ? 'active' : ''}`}
                    aria-current={selectedDiagramId === d.id ? 'page' : undefined}
                    onClick={() => onSelectDiagram(d.id)}
                    title={d.description || d.name}
                  >
                    <Workflow size={14} style={{ flexShrink: 0 }} />
                    <span className="truncate" style={{ flex: 1 }}>
                      {d.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <button className="dropdown-action-btn" onClick={() => onSelectDiagram(undefined)}>
              <Plus size={14} />
              <span>Yangi diagramma</span>
            </button>
          </>
        )}

        {activeSection === 'changelog' && (
          <div>
            <div className="sidebar-section-header">
              <span>Relizlar</span>
              <span>{service.changelog.length}</span>
            </div>
            {service.changelog.length === 0 && <div className="sidebar-empty">Hali reliz yozuvlari yo‘q.</div>}
            <div className="sidebar-group">
              {service.changelog.map((entry, idx) => (
                <button
                  key={`${entry.version}-${entry.date}-${idx}`}
                  className="sidebar-item"
                  onClick={() => {
                    document.getElementById(`release-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    onClose();
                  }}
                >
                  <Tag size={13} style={{ flexShrink: 0 }} />
                  <span className="mono" style={{ flex: 1 }}>
                    {entry.version}
                  </span>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>{entry.date}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {(activeSection === 'api' || activeSection === 'yaml-studio') && (
          <>
            {specs.length > 1 && (
              <div>
                <label className="sidebar-section-header" htmlFor="sidebar-spec-select">
                  <span>API spetsifikatsiya</span>
                  <span>{specs.length}</span>
                </label>
                <select
                  id="sidebar-spec-select"
                  className="select-field"
                  style={{ height: 34, fontSize: 12.5, padding: '0 8px' }}
                  value={selectedSpecId || specs[0]?.id || ''}
                  onChange={(e) => onSelectSpec(e.target.value)}
                >
                  {specs.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} ({sp.version})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ position: 'relative' }}>
              <Search size={13} className="input-icon" />
              <input
                type="search"
                className="input-field"
                style={{ paddingLeft: 30, height: 34, fontSize: 12.5 }}
                placeholder="Endpoint qidirish..."
                aria-label="Endpoint qidirish"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
              />
            </div>

            {activeSection === 'api' && parsedSpec && (
              <div className="sidebar-group">
                <button
                  className={`sidebar-item ${!selectedEndpointId && !selectedTag ? 'active' : ''}`}
                  aria-current={!selectedEndpointId && !selectedTag ? 'page' : undefined}
                  onClick={onSelectIntro}
                  title={`${parsedSpec.title} — kirish`}
                >
                  <BookOpen size={14} style={{ flexShrink: 0 }} />
                  <span className="truncate">{parsedSpec.title}</span>
                </button>
              </div>
            )}

            {filteredTags.length === 0 ? (
              <div className="sidebar-empty">
                {filterText.trim()
                  ? 'Mos endpoint topilmadi.'
                  : 'Endpointlar yo‘q. YAML Studio orqali OpenAPI spetsifikatsiya yuklang.'}
              </div>
            ) : (
              filteredTags.map((tagGroup) => {
                const collapsed = collapsedTags.has(tagGroup.name) && !filterText.trim();
                const tagActive = activeSection === 'api' && selectedTag === tagGroup.name;
                return (
                  <div key={tagGroup.name} data-tag-group={tagGroup.name}>
                    <div className={`sidebar-section-header sidebar-tag-header ${tagActive ? 'active' : ''}`}>
                      <button
                        type="button"
                        className="sidebar-tag-toggle"
                        onClick={() => toggleTag(tagGroup.name)}
                        aria-expanded={!collapsed}
                        aria-label={`${tagGroup.name} guruhini ${collapsed ? 'ochish' : 'yig‘ish'}`}
                      >
                        <ChevronRight size={12} className={`openapi-chevron ${collapsed ? '' : 'open'}`} />
                      </button>
                      <button
                        type="button"
                        className="sidebar-tag-link truncate"
                        onClick={() => (activeSection === 'api' ? onSelectTag(tagGroup.name) : toggleTag(tagGroup.name))}
                      >
                        {tagGroup.name}
                      </button>
                      <span>{tagGroup.endpoints.length}</span>
                    </div>
                    {!collapsed && (
                      <div className="sidebar-group">
                        {tagGroup.endpoints.map((ep) => {
                          const active = activeSection === 'api' && selectedEndpointId === ep.id;
                          return (
                            <button
                              key={ep.id}
                              className={`sidebar-item sidebar-endpoint ${active ? 'active' : ''} ${ep.deprecated ? 'deprecated' : ''}`}
                              aria-current={active ? 'page' : undefined}
                              onClick={() => onSelectEndpoint(ep.id)}
                              title={`${ep.method} ${ep.path} — ${ep.summary}`}
                            >
                              <span className={`method-badge method-${ep.method}`}>{ep.method}</span>
                              <span className="sidebar-endpoint-path">
                                {activeSection === 'api' ? ep.summary : <span className="mono">{ep.path}</span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {activeSection === 'api' && (
              <button className="dropdown-action-btn" onClick={onOpenYamlStudio}>
                <Upload size={14} />
                <span>YAML yuklash / tahrirlash</span>
              </button>
            )}
          </>
        )}
      </aside>
    </>
  );
};
