import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Boxes,
  ChevronDown,
  Code2,
  FileCode2,
  History,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  Workflow,
} from 'lucide-react';
import { ActiveSection, Microservice, Project } from '../types/docs';

interface NavbarProps {
  projects: Project[];
  selectedProject: Project | null;
  selectedService: Microservice | null;
  activeSection: ActiveSection;
  endpointCount: number;
  theme: 'light' | 'dark';
  onSelectProject: (projectId: string) => void;
  onSelectService: (serviceId: string) => void;
  onSelectSection: (section: ActiveSection) => void;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
  onOpenCreateProject: () => void;
  onOpenCreateService: () => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export const Navbar: React.FC<NavbarProps> = ({
  projects,
  selectedProject,
  selectedService,
  activeSection,
  endpointCount,
  theme,
  onSelectProject,
  onSelectService,
  onSelectSection,
  onToggleTheme,
  onToggleSidebar,
  onOpenSearch,
  onOpenCreateProject,
  onOpenCreateService,
}) => {
  const [openMenu, setOpenMenu] = useState<'project' | 'service' | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const tabs: { id: ActiveSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutGrid size={15} /> },
    { id: 'docs', label: 'Docs', icon: <BookOpen size={15} />, badge: selectedService?.docs.length },
    { id: 'api', label: 'API Reference', icon: <Code2 size={15} />, badge: endpointCount },
    { id: 'yaml-studio', label: 'YAML Studio', icon: <FileCode2 size={15} /> },
    { id: 'diagrams', label: 'Diagrams', icon: <Workflow size={15} />, badge: selectedService?.diagrams?.length },
    { id: 'changelog', label: 'Changelog', icon: <History size={15} /> },
  ];

  return (
    <header className="navbar">
      <div className="navbar-left" ref={menuRef}>
        {selectedService && (
          <button className="icon-btn sidebar-toggle" onClick={onToggleSidebar} aria-label="Menyuni ochish">
            <Menu size={17} />
          </button>
        )}

        <button className="brand-btn" onClick={() => onSelectSection('overview')} title="Bosh sahifa">
          <span className="brand-logo">TP</span>
          <span className="brand-text">DevDocs</span>
        </button>

        {selectedProject && (
          <>
            <div className="nav-divider" />
            <div className="switcher-group">
              {/* Project switcher */}
              <div className="switcher-wrapper">
                <button
                  className="switcher-trigger"
                  onClick={() => setOpenMenu(openMenu === 'project' ? null : 'project')}
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === 'project'}
                  title={`Loyiha: ${selectedProject.name}`}
                >
                  <span className="switcher-dot" style={{ backgroundColor: selectedProject.accentColor }} />
                  <span className="switcher-label-wrap">
                    <span className="switcher-micro-label">Loyiha</span>
                    <span className="switcher-value">{selectedProject.name}</span>
                  </span>
                  <ChevronDown size={14} className="switcher-chevron" />
                </button>

                {openMenu === 'project' && (
                  <div className="switcher-dropdown" role="listbox">
                    <div className="dropdown-header">
                      <span>Loyihalar</span>
                      <span>{projects.length}</span>
                    </div>
                    <div className="dropdown-list">
                      {projects.map((proj) => (
                        <button
                          key={proj.id}
                          role="option"
                          aria-selected={proj.id === selectedProject.id}
                          className={`dropdown-item ${proj.id === selectedProject.id ? 'active' : ''}`}
                          onClick={() => {
                            onSelectProject(proj.id);
                            setOpenMenu(null);
                          }}
                        >
                          <span className="switcher-dot" style={{ backgroundColor: proj.accentColor, marginTop: 5 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="dropdown-item-title">
                              <span className="truncate">{proj.name}</span>
                              <span className="tech-tag">{proj.version}</span>
                            </div>
                            <div className="dropdown-item-desc">
                              {proj.microservices.length} ta mikroservis · {proj.badge}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                    <div className="dropdown-footer">
                      <button
                        className="dropdown-action-btn"
                        onClick={() => {
                          setOpenMenu(null);
                          onOpenCreateProject();
                        }}
                      >
                        <Plus size={14} />
                        <span>Yangi loyiha</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <span className="switcher-sep">/</span>

              {/* Microservice switcher */}
              <div className="switcher-wrapper">
                <button
                  className="switcher-trigger"
                  onClick={() => setOpenMenu(openMenu === 'service' ? null : 'service')}
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === 'service'}
                  title={selectedService ? `Mikroservis: ${selectedService.name}` : 'Mikroservis'}
                >
                  <Boxes size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span className="switcher-label-wrap">
                    <span className="switcher-micro-label">Mikroservis</span>
                    <span className="switcher-value">{selectedService?.name || 'Tanlanmagan'}</span>
                  </span>
                  <ChevronDown size={14} className="switcher-chevron" />
                </button>

                {openMenu === 'service' && (
                  <div className="switcher-dropdown" role="listbox">
                    <div className="dropdown-header">
                      <span className="truncate">{selectedProject.name} servislari</span>
                      <span>{selectedProject.microservices.length}</span>
                    </div>
                    <div className="dropdown-list">
                      {selectedProject.microservices.length === 0 && (
                        <div className="dropdown-empty">Bu loyihada hali mikroservis yo‘q.</div>
                      )}
                      {selectedProject.microservices.map((svc) => (
                        <button
                          key={svc.id}
                          role="option"
                          aria-selected={svc.id === selectedService?.id}
                          className={`dropdown-item ${svc.id === selectedService?.id ? 'active' : ''}`}
                          onClick={() => {
                            onSelectService(svc.id);
                            setOpenMenu(null);
                          }}
                        >
                          <Boxes size={15} style={{ color: 'var(--accent)', marginTop: 3, flexShrink: 0 }} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="dropdown-item-title">
                              <span className="truncate">{svc.name}</span>
                              <span className={`status-pill status-${svc.status}`}>{svc.status}</span>
                            </div>
                            <div className="dropdown-item-desc">
                              {svc.version} · {svc.techStack.slice(0, 3).join(', ')}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                    <div className="dropdown-footer">
                      <button
                        className="dropdown-action-btn"
                        onClick={() => {
                          setOpenMenu(null);
                          onOpenCreateService();
                        }}
                      >
                        <Plus size={14} />
                        <span>Yangi mikroservis</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {selectedService && (
        <nav className="navbar-tabs" aria-label="Asosiy bo‘limlar">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`nav-tab ${activeSection === tab.id ? 'active' : ''}`}
              aria-current={activeSection === tab.id ? 'page' : undefined}
              onClick={() => onSelectSection(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && <span className="nav-tab-badge">{tab.badge}</span>}
            </button>
          ))}
        </nav>
      )}

      <div className="navbar-right">
        <button
          className="search-trigger"
          onClick={onOpenSearch}
          title={`Qidirish (${isMac ? '⌘' : 'Ctrl'}+K)`}
          aria-label="Qidirish"
        >
          <Search size={14} />
          <span className="search-trigger-text">Qidirish...</span>
          <span className="kbd">{isMac ? '⌘ K' : 'Ctrl K'}</span>
        </button>
        <button
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Tungi rejim' : 'Kunduzgi rejim'}
          aria-label={theme === 'light' ? 'Tungi rejimga o‘tish' : 'Kunduzgi rejimga o‘tish'}
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </div>
    </header>
  );
};
