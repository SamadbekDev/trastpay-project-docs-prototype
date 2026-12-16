import React from 'react';
import { ChevronRight, Tag } from 'lucide-react';
import { Microservice, Project } from '../types/docs';

interface ChangelogViewProps {
  project: Project;
  service: Microservice;
  onNavigateOverview: () => void;
}

export const ChangelogView: React.FC<ChangelogViewProps> = ({ project, service, onNavigateOverview }) => (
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
      <span className="current">Changelog</span>
    </nav>

    <h1 className="page-title">{service.name} — relizlar tarixi</h1>
    <p className="page-subtitle" style={{ marginBottom: 24 }}>
      Mikroservis versiyalari, hujjat va API o‘zgarishlari tarixi (avtomatik yoziladi).
    </p>

    {service.changelog.length === 0 ? (
      <div className="card muted">Hozircha reliz yozuvlari yo‘q.</div>
    ) : (
      <div className="stack-16">
        {service.changelog.map((entry, idx) => (
          <section key={`${entry.version}-${entry.date}-${idx}`} id={`release-${idx}`} className="card release-card">
            <div className="release-head">
              <div className="release-title">
                <Tag size={16} style={{ color: 'var(--accent)' }} />
                <strong className="mono">{entry.version}</strong>
                <span className={`tech-tag change-${entry.type}`}>{entry.type}</span>
              </div>
              <time className="muted" dateTime={entry.date}>
                {entry.date}
              </time>
            </div>
            <ul className="release-list">
              {entry.changes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    )}
  </main>
);
