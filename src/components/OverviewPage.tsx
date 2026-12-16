import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Check,
  Code2,
  Edit3,
  ExternalLink,
  FileCode2,
  Plus,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import { ActiveSection, Microservice, Project, ServiceStatus } from '../types/docs';
import { countServiceEndpoints } from '../utils/specs';
import { safeHttpUrl } from '../utils/text';

interface OverviewPageProps {
  project: Project;
  selectedService: Microservice | null;
  onSelectService: (serviceId: string) => void;
  onNavigate: (section: ActiveSection, serviceId?: string) => void;
  onOpenCreateService: () => void;
  onUpdateService: (serviceId: string, payload: Partial<Pick<Microservice, 'version' | 'status'>>) => void;
  onDeleteService: (serviceId: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  project,
  selectedService,
  onSelectService,
  onNavigate,
  onOpenCreateService,
  onUpdateService,
  onDeleteService,
}) => {
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [draftVersion, setDraftVersion] = useState('');
  const [draftStatus, setDraftStatus] = useState<ServiceStatus>('stable');

  const endpointCounts = useMemo(
    () => new Map(project.microservices.map((svc) => [svc.id, countServiceEndpoints(svc)])),
    [project.microservices]
  );
  const totalEndpoints = Array.from(endpointCounts.values()).reduce((a, b) => a + b, 0);
  const totalDocs = project.microservices.reduce((sum, svc) => sum + svc.docs.length, 0);
  const repoUrl = safeHttpUrl(project.repoUrl);

  const saveEdit = (svc: Microservice) => {
    const version = draftVersion.trim();
    if (version && (version !== svc.version || draftStatus !== svc.status)) {
      onUpdateService(svc.id, { version, status: draftStatus });
    }
    setEditingServiceId(null);
  };

  const confirmDelete = (svc: Microservice) => {
    const ok = window.confirm(
      `"${svc.name}" mikroservisi va uning barcha hujjatlari, YAML fayllari o‘chirilsinmi? Bu amalni qaytarib bo‘lmaydi.`
    );
    if (ok) onDeleteService(svc.id);
  };

  return (
    <main className="main-content full-width">
      <section className="overview-hero">
        <div className="overview-hero-top">
          <div style={{ minWidth: 0 }}>
            <div className="overview-tags">
              <span className="switcher-dot" style={{ width: 12, height: 12, backgroundColor: project.accentColor }} />
              <span className="tech-tag">{project.badge}</span>
              <span className="tech-tag mono">{project.version}</span>
            </div>
            <h1 className="page-title">{project.name}</h1>
            <p className="page-subtitle">{project.description}</p>
          </div>

          {selectedService && (
            <div className="hero-actions">
              <button className="btn btn-primary" onClick={() => onNavigate('docs')}>
                <BookOpen size={15} />
                <span>Hujjatlar</span>
              </button>
              <button className="btn btn-secondary" onClick={() => onNavigate('api')}>
                <Code2 size={15} />
                <span>API Reference</span>
              </button>
              <button className="btn btn-secondary" onClick={() => onNavigate('yaml-studio')}>
                <FileCode2 size={15} />
                <span>YAML yuklash</span>
              </button>
              {repoUrl && (
                <a href={repoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                  <ExternalLink size={14} />
                  <span>Repository</span>
                </a>
              )}
            </div>
          )}
        </div>

        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-label">Mikroservislar</div>
            <div className="stat-value">{project.microservices.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">API endpointlar</div>
            <div className="stat-value">{totalEndpoints}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Hujjat sahifalari</div>
            <div className="stat-value">{totalDocs}</div>
          </div>
        </div>
      </section>

      <div className="section-header">
        <h2>Mikroservislar</h2>
        <button className="btn btn-secondary btn-sm" onClick={onOpenCreateService}>
          <Plus size={14} />
          <span>Yangi mikroservis</span>
        </button>
      </div>

      {project.microservices.length === 0 ? (
        <div className="empty-state card">
          <h2>Bu loyihada hali mikroservis yo‘q</h2>
          <p>Mikroservis qo‘shing — keyin unga hujjatlar va OpenAPI YAML yuklashingiz mumkin.</p>
          <button className="btn btn-primary" onClick={onOpenCreateService}>
            <Plus size={14} />
            <span>Yangi mikroservis</span>
          </button>
        </div>
      ) : (
        <div className="grid-cards">
          {project.microservices.map((svc) => {
            const isSelected = svc.id === selectedService?.id;
            const isEditing = editingServiceId === svc.id;
            return (
              <div
                key={svc.id}
                className={`service-card ${isSelected ? 'selected' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => onSelectService(svc.id)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectService(svc.id);
                  }
                }}
              >
                <div className="service-card-head">
                  <div className="service-card-title">
                    <Boxes size={18} style={{ color: project.accentColor, flexShrink: 0 }} />
                    <strong className="truncate">{svc.name}</strong>
                  </div>
                  <div className="service-card-badges">
                    <span className="tech-tag mono">{svc.version}</span>
                    <span className={`status-pill status-${svc.status}`}>{svc.status}</span>
                  </div>
                </div>

                {isEditing ? (
                  <div
                    className="inline-edit"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') saveEdit(svc);
                      if (e.key === 'Escape') setEditingServiceId(null);
                    }}
                  >
                    <input
                      type="text"
                      className="input-field mono"
                      aria-label="Versiya"
                      placeholder="v1.0.0"
                      autoFocus
                      value={draftVersion}
                      onChange={(e) => setDraftVersion(e.target.value)}
                    />
                    <select
                      className="select-field"
                      aria-label="Status"
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value as ServiceStatus)}
                    >
                      <option value="stable">stable</option>
                      <option value="beta">beta</option>
                      <option value="deprecated">deprecated</option>
                    </select>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => saveEdit(svc)}>
                      <Check size={13} />
                      <span>Saqlash</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingServiceId(null)}
                      aria-label="Bekor qilish"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : null}

                <p className="service-card-desc">{svc.description}</p>

                {svc.baseUrl && (
                  <div className="service-card-url mono" title={svc.baseUrl}>
                    <Server size={12} style={{ flexShrink: 0 }} />
                    <span className="truncate">{svc.baseUrl}</span>
                  </div>
                )}

                {svc.techStack.length > 0 && (
                  <div className="tag-row">
                    {svc.techStack.map((tech) => (
                      <span key={tech} className="tech-tag">
                        {tech}
                      </span>
                    ))}
                  </div>
                )}

                <div className="service-card-footer">
                  <span className="muted">
                    {svc.docs.length} sahifa · {endpointCounts.get(svc.id) || 0} endpoint
                  </span>
                  <div className="service-card-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm btn-icon"
                      title="Versiya va statusni tahrirlash"
                      aria-label="Versiya va statusni tahrirlash"
                      onClick={() => {
                        setEditingServiceId(isEditing ? null : svc.id);
                        setDraftVersion(svc.version);
                        setDraftStatus(svc.status);
                      }}
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm btn-icon btn-danger-text"
                      title="Mikroservisni o‘chirish"
                      aria-label="Mikroservisni o‘chirish"
                      onClick={() => confirmDelete(svc)}
                    >
                      <Trash2 size={12} />
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('docs', svc.id)}>
                      <BookOpen size={12} />
                      <span>Docs</span>
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={() => onNavigate('api', svc.id)}>
                      <span>API</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
};
