import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Plus, RefreshCw, X } from 'lucide-react';
import { ActiveSection, ApiSpecEntry, DocPage, Microservice, ParseResult, Project } from './types/docs';
import { ApiError, docsApi } from './api/client';
import { buildHash, Route, useHashRoute } from './utils/router';
import { getServiceSpecs, parseSpecCached } from './utils/specs';
import { todayIso, uniqueSuffix } from './utils/text';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { OverviewPage } from './components/OverviewPage';
import { DocViewer } from './components/DocViewer';
import { ApiReferenceView } from './components/ApiReferenceView';
import { YamlStudioView } from './components/YamlStudioView';
import { ChangelogView } from './components/ChangelogView';
import { DiagramsView } from './components/DiagramsView';
import { DiagramSharePage, isDiagramShareHash } from './components/DiagramSharePage';
import { CreateDocModal, CreateProjectModal, CreateServiceModal, SearchModal } from './components/Modals';

const STORAGE_KEY = 'trastpay_devdocs_projects_v1';
const THEME_KEY = 'trastpay_devdocs_theme_v1';

type ApiStatus = 'connecting' | 'connected' | 'error';
type ModalKind = 'search' | 'project' | 'service' | 'doc' | null;
type SpecPayload = { name: string; version: string; yaml: string };

const SECTION_TITLES: Record<ActiveSection, string> = {
  overview: 'Overview',
  docs: 'Docs',
  api: 'API Reference',
  'yaml-studio': 'YAML Studio',
  diagrams: 'Diagrams',
  changelog: 'Changelog',
};

const EMPTY_PARSE: ParseResult = { spec: null, error: null };

/** Last successful backend snapshot, shown while offline. */
function loadCachedProjects(): Project[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // ignore broken cache
  }
  return [];
}

function initialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const App: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>(loadCachedProjects);
  const [apiStatus, setApiStatus] = useState<ApiStatus>('connecting');
  const [apiError, setApiError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; kind: 'error' | 'success'; text: string } | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme);
  const [route, navigate, rawHash] = useHashRoute();
  const isSharePage = isDiagramShareHash(rawHash);

  const routeRef = useRef(route);
  routeRef.current = route;

  /* ---------- backend sync ---------- */

  const loadFromBackend = useCallback(async () => {
    setApiStatus('connecting');
    try {
      const remote = await docsApi.listProjects();
      setProjects(remote);
      setApiStatus('connected');
      setApiError(null);
    } catch (err) {
      setApiStatus('error');
      setApiError(err instanceof Error ? err.message : 'Backendga ulanib bo‘lmadi');
    }
  }, []);

  useEffect(() => {
    void loadFromBackend();
  }, [loadFromBackend]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // quota exceeded — cache is optional
    }
  }, [projects]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.kind === 'error' ? 6000 : 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = (kind: 'error' | 'success', text: string) => setToast({ id: Date.now(), kind, text });

  const markConnected = () => {
    setApiStatus('connected');
    setApiError(null);
  };

  /** Server rejected the change -> reload server state; server unreachable -> keep local change. */
  const handleMutationError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      showToast('error', `${fallback}: ${err.message}`);
      void loadFromBackend();
    } else {
      setApiStatus('error');
      setApiError(fallback);
      showToast('error', 'Backendga ulanib bo‘lmadi — o‘zgarish faqat shu brauzerda saqlandi.');
    }
  };

  /* ---------- route -> selection ---------- */

  const project = projects.find((p) => p.id === route.projectId) ?? projects[0] ?? null;
  const service =
    project?.microservices.find((s) => s.id === route.serviceId) ?? project?.microservices[0] ?? null;
  const section: ActiveSection = service ? route.section : 'overview';

  const specs: ApiSpecEntry[] = useMemo(() => (service ? getServiceSpecs(service) : []), [service]);
  const usesSpecRoute = section === 'api' || section === 'yaml-studio';
  const spec = (usesSpecRoute && specs.find((s) => s.id === route.itemId)) || specs[0] || null;
  const parsed = useMemo(() => (spec ? parseSpecCached(spec.yaml) : EMPTY_PARSE), [spec]);
  // No endpoint in the URL -> API intro page (or tag page).
  const endpoint = (section === 'api' && route.subId && parsed.spec?.endpoints.find((e) => e.id === route.subId)) || null;
  const apiTag =
    section === 'api' && !endpoint && route.tag && parsed.spec?.tags.some((t) => t.name === route.tag) ? route.tag : null;
  const doc =
    (section === 'docs' && service?.docs.find((d) => d.id === route.itemId)) || service?.docs[0] || null;
  const diagramId = section === 'diagrams' ? route.itemId : undefined;

  // Rewrite unknown / partial URLs to the resolved canonical one (after the backend answered).
  const canonical: Route = !project
    ? { section: 'overview' }
    : !service
      ? { projectId: project.id, section: 'overview' }
      : {
          projectId: project.id,
          serviceId: service.id,
          section,
          itemId: section === 'docs' ? doc?.id : usesSpecRoute ? spec?.id : section === 'diagrams' ? diagramId : undefined,
          subId: section === 'api' ? endpoint?.id : undefined,
          tag: apiTag || undefined,
        };
  const canonicalHash = buildHash(canonical);

  useEffect(() => {
    if (apiStatus === 'connecting' || isSharePage) return;
    navigate(canonical, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canonicalHash, apiStatus, isSharePage]);

  useEffect(() => {
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }, [route.projectId, route.serviceId, route.section, route.itemId, route.subId, route.tag]);

  useEffect(() => {
    const diagramName = service?.diagrams?.find((d) => d.id === diagramId)?.name;
    const parts = [
      section === 'docs' && doc
        ? doc.title
        : section === 'api' && endpoint
        ? endpoint.summary
        : section === 'api' && apiTag
        ? apiTag
        : section === 'diagrams' && diagramName
        ? diagramName
        : SECTION_TITLES[section],
      service?.name,
      'TrastPay DevDocs',
    ].filter(Boolean);
    document.title = isSharePage ? 'Diagram · TrastPay DevDocs' : parts.join(' · ');
  }, [section, doc, endpoint, apiTag, diagramId, service, isSharePage]);

  // Ctrl/Cmd+K opens search from anywhere
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModal((m) => (m === 'search' ? null : 'search'));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  /* ---------- navigation ---------- */

  const go = (r: Omit<Route, 'projectId' | 'serviceId'> & Partial<Route>) =>
    navigate({ projectId: project?.id, serviceId: service?.id, ...r });

  const selectProject = (projectId: string) =>
    navigate({
      projectId,
      serviceId: projects.find((p) => p.id === projectId)?.microservices[0]?.id,
      section,
    });
  const selectService = (serviceId: string) => navigate({ projectId: project?.id, serviceId, section });
  const selectSection = (next: ActiveSection) =>
    go({
      section: next,
      itemId:
        next === 'api' || next === 'yaml-studio'
          ? spec?.id
          : next === 'diagrams'
          ? (section === 'diagrams' ? diagramId : undefined) ?? service?.diagrams?.[0]?.id
          : undefined,
    });
  const selectDoc = (docId: string) => go({ section: 'docs', itemId: docId });
  const selectEndpoint = (endpointId: string) => go({ section: 'api', itemId: spec?.id, subId: endpointId });
  const selectApiTag = (tag: string) => go({ section: 'api', itemId: spec?.id, tag });
  const selectApiIntro = () => go({ section: 'api', itemId: spec?.id });
  const selectDiagram = (id: string | undefined, opts?: { replace?: boolean }) =>
    navigate({ projectId: project?.id, serviceId: service?.id, section: 'diagrams', itemId: id }, opts);
  /** YAML Studio ochiq bo'lsa, sidebar'dagi endpoint editorda ko'rsatiladi (sahifa almashmaydi). */
  const [editorJump, setEditorJump] = useState<{ path: string; method: string; nonce: number } | null>(null);
  const jumpInEditor = (endpointId: string) => {
    const ep = parsed.spec?.endpoints.find((e) => e.id === endpointId);
    if (!ep) return;
    setEditorJump({ path: ep.path, method: ep.method, nonce: Date.now() });
    setSidebarOpen(false);
  };
  const selectSpec = (specId: string) =>
    go({ section: section === 'yaml-studio' ? 'yaml-studio' : 'api', itemId: specId });

  /* ---------- local state helpers (ids captured at call time) ---------- */

  const patchService = (
    projectId: string,
    serviceId: string,
    updater: (svc: Microservice) => Microservice | null
  ) =>
    setProjects((prev) =>
      prev.map((p) =>
        p.id !== projectId
          ? p
          : {
              ...p,
              microservices: p.microservices.flatMap((s) => {
                if (s.id !== serviceId) return [s];
                const next = updater(s);
                return next ? [next] : [];
              }),
            }
      )
    );

  const withSpecs = (svc: Microservice, nextSpecs: ApiSpecEntry[]): Microservice => ({
    ...svc,
    openApiSpecs: nextSpecs,
    openApiYaml: nextSpecs[0]?.yaml || '',
  });

  /* ---------- mutations ---------- */

  const handleCreateProject = async (newProj: Project) => {
    setProjects((prev) => [...prev, newProj]);
    navigate({ projectId: newProj.id, section: 'overview' });
    try {
      await docsApi.createProject(newProj);
      markConnected();
      showToast('success', `"${newProj.name}" loyihasi yaratildi`);
    } catch (err) {
      handleMutationError(err, 'Loyiha yaratilmadi');
    }
  };

  const handleCreateService = async (newSvc: Microservice) => {
    if (!project) return;
    const pid = project.id;
    setProjects((prev) =>
      prev.map((p) => (p.id === pid ? { ...p, microservices: [...p.microservices, newSvc] } : p))
    );
    navigate({ projectId: pid, serviceId: newSvc.id, section: 'yaml-studio' });
    try {
      await docsApi.createService(pid, newSvc);
      markConnected();
      showToast('success', `"${newSvc.name}" mikroservisi qo‘shildi`);
    } catch (err) {
      handleMutationError(err, 'Mikroservis yaratilmadi');
    }
  };

  const handleUpdateService = async (serviceId: string, payload: Partial<Pick<Microservice, 'version' | 'status'>>) => {
    if (!project) return;
    const pid = project.id;
    patchService(pid, serviceId, (svc) => ({ ...svc, ...payload }));
    try {
      const updated = await docsApi.updateService(pid, serviceId, payload);
      patchService(pid, serviceId, () => updated);
      markConnected();
    } catch (err) {
      handleMutationError(err, 'Mikroservis yangilanmadi');
    }
  };

  const handleDeleteService = async (serviceId: string) => {
    if (!project) return;
    const pid = project.id;
    patchService(pid, serviceId, () => null);
    if (service?.id === serviceId) navigate({ projectId: pid, section: 'overview' });
    try {
      await docsApi.deleteService(pid, serviceId);
      markConnected();
      showToast('success', 'Mikroservis o‘chirildi');
    } catch (err) {
      handleMutationError(err, 'Mikroservis o‘chirilmadi');
    }
  };

  const handleCreateSpec = async (payload: SpecPayload) => {
    if (!project || !service) return;
    const pid = project.id;
    const sid = service.id;
    const newSpec: ApiSpecEntry = { id: `spec-${uniqueSuffix()}`, ...payload, updatedAt: todayIso() };
    patchService(pid, sid, (svc) => withSpecs(svc, [...getServiceSpecs(svc), newSpec]));
    navigate({ projectId: pid, serviceId: sid, section: 'yaml-studio', itemId: newSpec.id }, { replace: true });
    try {
      const res = await docsApi.createSpec(pid, sid, { id: newSpec.id, ...payload });
      patchService(pid, sid, () => res.service);
      if (res.spec.id !== newSpec.id && routeRef.current.itemId === newSpec.id) {
        navigate({ ...routeRef.current, itemId: res.spec.id }, { replace: true });
      }
      markConnected();
      showToast('success', `"${payload.name}" YAML spetsifikatsiyasi yaratildi`);
    } catch (err) {
      handleMutationError(err, 'YAML yaratilmadi');
    }
  };

  const handleUpdateSpec = async (specId: string, payload: SpecPayload) => {
    if (!project || !service) return;
    const pid = project.id;
    const sid = service.id;
    patchService(pid, sid, (svc) =>
      withSpecs(
        svc,
        getServiceSpecs(svc).map((sp) => (sp.id === specId ? { ...sp, ...payload, updatedAt: todayIso() } : sp))
      )
    );
    try {
      const res = await docsApi.updateSpec(pid, sid, specId, payload);
      patchService(pid, sid, () => res.service);
      markConnected();
    } catch (err) {
      handleMutationError(err, 'YAML saqlanmadi');
    }
  };

  const handleDeleteSpec = async (specId: string) => {
    if (!project || !service) return;
    const pid = project.id;
    const sid = service.id;
    patchService(pid, sid, (svc) => withSpecs(svc, getServiceSpecs(svc).filter((sp) => sp.id !== specId)));
    go({ section, itemId: undefined });
    try {
      const updated = await docsApi.deleteSpec(pid, sid, specId);
      patchService(pid, sid, () => updated);
      markConnected();
      showToast('success', 'YAML spetsifikatsiya o‘chirildi');
    } catch (err) {
      handleMutationError(err, 'YAML o‘chirilmadi');
    }
  };

  const handleCreateDoc = async (newDoc: DocPage) => {
    if (!project || !service) return;
    const pid = project.id;
    const sid = service.id;
    patchService(pid, sid, (svc) => ({ ...svc, docs: [...svc.docs, newDoc] }));
    navigate({ projectId: pid, serviceId: sid, section: 'docs', itemId: newDoc.id });
    try {
      const res = await docsApi.createDoc(pid, sid, newDoc);
      patchService(pid, sid, () => res.service);
      markConnected();
    } catch (err) {
      handleMutationError(err, 'Sahifa yaratilmadi');
    }
  };

  const handleUpdateDoc = async (docId: string, updated: Partial<DocPage>) => {
    if (!project || !service) return;
    const pid = project.id;
    const sid = service.id;
    patchService(pid, sid, (svc) => ({
      ...svc,
      docs: svc.docs.map((d) => (d.id === docId ? { ...d, ...updated, updatedAt: todayIso() } : d)),
    }));
    try {
      const res = await docsApi.updateDoc(pid, sid, docId, updated);
      patchService(pid, sid, () => res.service);
      markConnected();
      showToast('success', 'Sahifa saqlandi');
    } catch (err) {
      handleMutationError(err, 'Sahifa saqlanmadi');
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!project || !service) return;
    const pid = project.id;
    const sid = service.id;
    patchService(pid, sid, (svc) => ({ ...svc, docs: svc.docs.filter((d) => d.id !== docId) }));
    navigate({ projectId: pid, serviceId: sid, section: 'docs' });
    try {
      const updated = await docsApi.deleteDoc(pid, sid, docId);
      patchService(pid, sid, () => updated);
      markConnected();
      showToast('success', 'Sahifa o‘chirildi');
    } catch (err) {
      handleMutationError(err, 'Sahifa o‘chirilmadi');
    }
  };

  /* ---------- render ---------- */

  const banner = apiStatus === 'error' && (
    <div className="api-banner" role="alert">
      <AlertTriangle size={14} />
      <span>
        Backend bilan aloqa yo‘q ({apiError || 'ulanib bo‘lmadi'}).{' '}
        {projects.length > 0 && 'Oxirgi saqlangan nusxa ko‘rsatilmoqda.'}
      </span>
      <button type="button" className="btn btn-sm api-banner-btn" onClick={() => void loadFromBackend()}>
        <RefreshCw size={12} />
        <span>Qayta ulanish</span>
      </button>
    </div>
  );

  let body: React.ReactNode;
  if (!project) {
    body = (
      <main className="main-content empty-screen">
        {apiStatus === 'connecting' ? (
          <div className="empty-state">
            <Loader2 size={28} className="spin" />
            <p>Ma'lumotlar yuklanmoqda...</p>
          </div>
        ) : apiStatus === 'error' ? (
          <div className="empty-state">
            <AlertTriangle size={28} />
            <h2>Backendga ulanib bo‘lmadi</h2>
            <p>Backend serverni ishga tushiring (<code>npm run dev</code>) va qayta urinib ko‘ring.</p>
            <button className="btn btn-primary" onClick={() => void loadFromBackend()}>
              <RefreshCw size={14} />
              <span>Qayta ulanish</span>
            </button>
          </div>
        ) : (
          <div className="empty-state">
            <h2>Hali loyihalar yo‘q</h2>
            <p>Birinchi loyihangizni yarating — unga mikroservislar, hujjatlar va OpenAPI YAML qo‘shishingiz mumkin.</p>
            <button className="btn btn-primary" onClick={() => setModal('project')}>
              <Plus size={14} />
              <span>Yangi loyiha</span>
            </button>
          </div>
        )}
      </main>
    );
  } else {
    body = (
      <>
        {service && (
          <Sidebar
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            project={project}
            service={service}
            activeSection={section}
            selectedDocId={doc?.id || null}
            selectedEndpointId={endpoint?.id || null}
            selectedTag={apiTag}
            onSelectIntro={selectApiIntro}
            onSelectTag={selectApiTag}
            selectedDiagramId={diagramId || null}
            onSelectDiagram={(id) => selectDiagram(id)}
            parsedSpec={parsed.spec}
            specs={specs}
            selectedSpecId={spec?.id || null}
            onSelectSpec={selectSpec}
            onSelectDoc={selectDoc}
            onSelectEndpoint={section === 'yaml-studio' ? jumpInEditor : selectEndpoint}
            onSelectService={selectService}
            onOpenNewDoc={() => setModal('doc')}
            onOpenYamlStudio={() => selectSection('yaml-studio')}
          />
        )}

        {section === 'overview' && (
          <OverviewPage
            project={project}
            selectedService={service}
            onSelectService={selectService}
            onNavigate={(sec, serviceId) =>
              navigate({ projectId: project.id, serviceId: serviceId || service?.id, section: sec })
            }
            onOpenCreateService={() => setModal('service')}
            onUpdateService={handleUpdateService}
            onDeleteService={handleDeleteService}
          />
        )}

        {service && section === 'docs' && (
          <DocViewer
            key={`${service.id}:${doc?.id || ''}`}
            project={project}
            service={service}
            doc={doc}
            onSelectDoc={selectDoc}
            onUpdateDoc={handleUpdateDoc}
            onDeleteDoc={handleDeleteDoc}
            onOpenNewDoc={() => setModal('doc')}
            onNavigateOverview={() => selectSection('overview')}
          />
        )}

        {service && section === 'api' && (
          <ApiReferenceView
            project={project}
            service={service}
            parsedSpec={parsed.spec}
            parseError={parsed.error}
            selectedEndpoint={endpoint}
            selectedTag={apiTag}
            onOpenYamlStudio={() => selectSection('yaml-studio')}
            onNavigateOverview={() => selectSection('overview')}
            onSelectEndpoint={selectEndpoint}
            onSelectTag={selectApiTag}
            onSelectIntro={selectApiIntro}
          />
        )}

        {service && section === 'diagrams' && (
          <DiagramsView
            project={project}
            service={service}
            diagramId={diagramId}
            onNavigateDiagram={selectDiagram}
            onServiceChange={(svc) => {
              patchService(project.id, svc.id, () => svc);
              markConnected();
            }}
          />
        )}

        {service && section === 'yaml-studio' && (
          <YamlStudioView
            project={project}
            service={service}
            specs={specs}
            selectedSpec={spec}
            onSelectSpec={selectSpec}
            onCreateSpec={handleCreateSpec}
            onUpdateSpec={handleUpdateSpec}
            onDeleteSpec={handleDeleteSpec}
            jumpRequest={editorJump}
            onOpenApiReference={(epId) => go({ section: 'api', itemId: spec?.id, subId: epId })}
            onNavigateOverview={() => selectSection('overview')}
          />
        )}

        {service && section === 'changelog' && (
          <ChangelogView project={project} service={service} onNavigateOverview={() => selectSection('overview')} />
        )}
      </>
    );
  }

  if (isSharePage) {
    return (
      <div className="app-shell">
        <div className="docs-body">
          <DiagramSharePage hash={rawHash} />
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Navbar
        projects={projects}
        selectedProject={project}
        selectedService={service}
        activeSection={section}
        endpointCount={parsed.spec?.endpoints.length || 0}
        theme={theme}
        onSelectProject={selectProject}
        onSelectService={selectService}
        onSelectSection={selectSection}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onOpenSearch={() => setModal('search')}
        onOpenCreateProject={() => setModal('project')}
        onOpenCreateService={() => setModal('service')}
      />

      {banner}

      <div className="docs-body">{body}</div>

      {modal === 'search' && (
        <SearchModal
          projects={projects}
          selectedProject={project}
          onClose={() => setModal(null)}
          onJumpToDoc={(projectId, serviceId, docId) =>
            navigate({ projectId, serviceId, section: 'docs', itemId: docId })
          }
          onJumpToEndpoint={(projectId, serviceId, specId, endpointId) =>
            navigate({ projectId, serviceId, section: 'api', itemId: specId, subId: endpointId })
          }
        />
      )}

      {modal === 'project' && <CreateProjectModal onClose={() => setModal(null)} onCreate={handleCreateProject} />}

      {modal === 'service' && project && (
        <CreateServiceModal projectName={project.name} onClose={() => setModal(null)} onCreate={handleCreateService} />
      )}

      {modal === 'doc' && service && (
        <CreateDocModal
          serviceName={service.name}
          existingCategories={Array.from(new Set(service.docs.map((d) => d.category)))}
          onClose={() => setModal(null)}
          onCreate={handleCreateDoc}
        />
      )}

      {toast && (
        <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
          <span>{toast.text}</span>
          <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Yopish">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
