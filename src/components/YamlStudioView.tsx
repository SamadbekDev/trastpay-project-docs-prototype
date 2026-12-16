import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  Download,
  Edit3,
  FilePlus2,
  FileUp,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ApiSpecEntry, Microservice, Project } from '../types/docs';
import { parseOpenApiYaml } from '../utils/openApiParser';
import { SAMPLE_YAML_TEMPLATES } from '../data/sampleYamlTemplates';

interface YamlStudioViewProps {
  project: Project;
  service: Microservice;
  specs: ApiSpecEntry[];
  selectedSpec: ApiSpecEntry | null;
  onSelectSpec: (specId: string) => void;
  onCreateSpec: (payload: { name: string; version: string; yaml: string }) => void;
  onUpdateSpec: (
    specId: string,
    payload: { name: string; version: string; yaml: string }
  ) => void;
  onDeleteSpec: (specId: string) => void;
  /** Sidebar'dan kelgan "editorda ko'rsat" so'rovi; nonce har bosishda yangilanadi. */
  jumpRequest?: { path: string; method: string; nonce: number } | null;
  onOpenApiReference: (endpointId?: string) => void;
  onNavigateOverview: () => void;
}

const STARTER_YAML = `openapi: 3.1.0
info:
  title: Yangi API Spetsifikatsiya
  version: "1.0.0"
servers:
  - url: https://api.trastpay.uz/v1
tags:
  - name: Default
paths:
  /health:
    get:
      tags: [Default]
      summary: Health check
      operationId: getHealth
      responses:
        "200":
          description: OK
`;

export const YamlStudioView: React.FC<YamlStudioViewProps> = ({
  project,
  service,
  specs,
  selectedSpec,
  onSelectSpec,
  onCreateSpec,
  onUpdateSpec,
  onDeleteSpec,
  jumpRequest,
  onOpenApiReference,
  onNavigateOverview,
}) => {
  const [mode, setMode] = useState<'edit' | 'create'>(selectedSpec ? 'edit' : 'create');
  const [draftName, setDraftName] = useState(selectedSpec?.name || `${service.name} API`);
  const [draftYaml, setDraftYaml] = useState(selectedSpec?.yaml || service.openApiYaml || STARTER_YAML);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (selectedSpec) {
      setMode('edit');
      setDraftName(selectedSpec.name);
      setDraftYaml(selectedSpec.yaml);
    } else {
      setMode('create');
      setDraftName('');
      setDraftYaml(STARTER_YAML);
    }
    setStatusMessage(null);
  }, [service.id, selectedSpec?.id]);

  const parsedResult = useMemo(() => parseOpenApiYaml(draftYaml), [draftYaml]);
  const hasUnsavedChanges =
    mode === 'create'
      ? draftYaml !== STARTER_YAML || draftName.trim() !== ''
      : draftYaml !== (selectedSpec?.yaml || '') || draftName.trim() !== (selectedSpec?.name || '');

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  const confirmDiscard = () =>
    !hasUnsavedChanges || window.confirm('Saqlanmagan o‘zgarishlar yo‘qoladi. Davom etilsinmi?');

  const startCreateMode = () => {
    if (!confirmDiscard()) return;
    setMode('create');
    setDraftName('');
    setDraftYaml(STARTER_YAML);
    setStatusMessage('Yangi YAML yaratish rejimi. Eski YAML fayllaringiz saqlanib qoladi.');
  };

  const handleSelectExistingSpec = (spec: ApiSpecEntry) => {
    if (mode === 'edit' && spec.id === selectedSpec?.id) return;
    if (!confirmDiscard()) return;
    setMode('edit');
    setDraftName(spec.name);
    setDraftYaml(spec.yaml);
    setStatusMessage(null);
    onSelectSpec(spec.id);
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setDraftYaml(content);
      if (mode === 'create' && !draftName.trim()) {
        setDraftName(file.name.replace(/\.(yaml|yml|json)$/i, ''));
      }
      setStatusMessage(`"${file.name}" fayli yuklandi. Saqlash tugmasini bosing.`);
    };
    reader.readAsText(file);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setDraftYaml(text);
        setStatusMessage('Clipboard dan YAML joylashtirildi.');
      }
    } catch {
      setStatusMessage('Brauzer clipboard ruxsat bermadi — matnni Ctrl+V bilan joylashtiring.');
    }
  };

  const handleDownloadYaml = () => {
    const blob = new Blob([draftYaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.slug}-${service.slug}-openapi.yaml`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDelete = () => {
    if (!selectedSpec) return;
    if (window.confirm(`"${selectedSpec.name}" YAML spetsifikatsiyasi o‘chirilsinmi? Bu amalni qaytarib bo‘lmaydi.`)) {
      onDeleteSpec(selectedSpec.id);
    }
  };

  /** Live Preview: tahrirlash rejimidan chiqmasdan, endpointni YAML editorda topib belgilaydi. */
  const jumpToEndpoint = (path: string, method: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const lines = draftYaml.split('\n');
    const pathRe = new RegExp(`^\\s*["']?${escapeRe(path)}["']?\\s*:`);
    const pathLine = lines.findIndex((l) => pathRe.test(l));
    if (pathLine < 0) return;

    const indentOf = (l: string) => (l.match(/^\s*/)?.[0].length ?? 0);
    const pathIndent = indentOf(lines[pathLine]);
    const methodRe = new RegExp(`^\\s*["']?${method.toLowerCase()}["']?\\s*:`);
    let target = pathLine;
    for (let i = pathLine + 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      if (indentOf(lines[i]) <= pathIndent) break;
      if (methodRe.test(lines[i])) {
        target = i;
        break;
      }
    }

    const start = lines.slice(0, target).reduce((n, l) => n + l.length + 1, 0);
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(start, start + lines[target].length);
    const taStyle = getComputedStyle(ta);
    const lineHeight = parseFloat(taStyle.lineHeight) || 20;
    ta.scrollTop = Math.max(0, target * lineHeight - ta.clientHeight / 3);

    // Sahifani faqat belgilangan qator ko'rinmasa suramiz — sticky navbar ostiga tushmasligi uchun
    // uning balandligini hisobga olamiz (aks holda sarlavha navbar ostida qolib ketadi).
    const navbarHeight =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--navbar-height')) || 60;
    const lineTop =
      ta.getBoundingClientRect().top +
      (parseFloat(taStyle.paddingTop) || 0) +
      target * lineHeight -
      ta.scrollTop;
    const visibleTop = navbarHeight + 8;
    const visibleBottom = window.innerHeight - lineHeight - 8;
    if (lineTop < visibleTop || lineTop > visibleBottom) {
      const viewportMiddle = visibleTop + (window.innerHeight - visibleTop) / 3;
      window.scrollBy({ top: lineTop - viewportMiddle, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (jumpRequest) jumpToEndpoint(jumpRequest.path, jumpRequest.method);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpRequest?.nonce]);

  const handleSaveAndPublish = () => {
    if (!parsedResult.spec) return;
    const resolvedName =
      draftName.trim() || parsedResult.spec.title || `API Spec ${specs.length + 1}`;
    const resolvedVersion = parsedResult.spec.version || '1.0.0';

    if (mode === 'create' || !selectedSpec) {
      onCreateSpec({
        name: resolvedName,
        version: resolvedVersion,
        yaml: draftYaml,
      });
      setMode('edit');
      setStatusMessage(
        `Yangi "${resolvedName}" YAML spetsifikatsiyasi yaratildi (${parsedResult.spec.endpoints.length} ta endpoint). Eski YAML saqlanib qoldi.`
      );
    } else {
      onUpdateSpec(selectedSpec.id, {
        name: resolvedName,
        version: resolvedVersion,
        yaml: draftYaml,
      });
      setStatusMessage(
        `"${resolvedName}" tahrirlandi va saqlandi (${parsedResult.spec.endpoints.length} ta endpoint).`
      );
    }
  };

  const handleSaveAsNew = () => {
    if (!parsedResult.spec) return;
    const resolvedName =
      (draftName.trim() && draftName.trim() !== selectedSpec?.name
        ? draftName.trim()
        : `${parsedResult.spec.title || 'API Spec'} (${specs.length + 1})`);
    onCreateSpec({
      name: resolvedName,
      version: parsedResult.spec.version || '1.0.0',
      yaml: draftYaml,
    });
    setMode('edit');
    setStatusMessage(
      `Yangi "${resolvedName}" YAML sifatida qo‘shildi. Oldingi YAML saqlanib qoldi.`
    );
  };

  return (
    <main className="main-content full-width">
      <div className="breadcrumbs">
        <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
          {project.name}
        </button>
        <ChevronRight size={13} />
        <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
          {service.name}
        </button>
        <ChevronRight size={13} />
        <span className="current">YAML Studio (Upload & Copy-Paste)</span>
      </div>

      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 26, fontWeight: 800 }}>
            OpenAPI YAML Studio — {service.name}
          </h1>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14 }}>
            Build-time generatsiyasiz: YAML/JSON faylni yuklang yoki copy-paste qiling — API hujjatlari
            shu zahoti generatsiya bo‘ladi.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={startCreateMode}>
            <Plus size={14} />
            <span>Yangi YAML yaratish</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handlePasteFromClipboard}>
            <ClipboardPaste size={14} />
            <span>Clipboard'dan Paste</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={handleDownloadYaml}>
            <Download size={14} />
            <span>YAML yuklab olish</span>
          </button>
          {mode === 'edit' && selectedSpec && hasUnsavedChanges && (
            <button
              className="btn btn-secondary btn-sm"
              disabled={!parsedResult.spec}
              onClick={handleSaveAsNew}
              title="Eski YAMLni saqlab qolib, yangi YAML sifatida qo'shish"
            >
              <FilePlus2 size={14} />
              <span>Yangi sifatida saqlash</span>
            </button>
          )}
          <button
            className="btn btn-primary"
            disabled={!parsedResult.spec || !hasUnsavedChanges}
            onClick={handleSaveAndPublish}
            title={!parsedResult.spec ? 'Avval YAML xatolarini tuzating' : undefined}
          >
            <Save size={15} />
            <span>
              {mode === 'create' || !selectedSpec
                ? 'Yangi YAML yaratish'
                : hasUnsavedChanges
                  ? 'Tahrirni saqlash'
                  : 'Saqlangan'}
            </span>
          </button>
        </div>
      </div>

      {/* Existing YAML Specs List + Mode Indicator */}
      <div
        className="card"
        style={{
          padding: 12,
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
            Saqlangan YAMLlar ({specs.length}):
          </span>
          {specs.map((sp) => {
            const isActive = mode === 'edit' && selectedSpec?.id === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleSelectExistingSpec(sp)}
              >
                <Edit3 size={12} />
                <span>{sp.name}</span>
                <span className="mono" style={{ fontSize: 11, opacity: 0.8 }}>
                  {sp.version}
                </span>
              </button>
            );
          })}
          {mode === 'create' && (
            <span
              className="tech-tag"
              style={{
                background: 'var(--accent-light)',
                color: 'var(--accent)',
                fontWeight: 700,
              }}
            >
              + Yangi YAML (Yaratish rejimi)
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="text"
            className="input-field"
            style={{ height: 32, width: 220, fontSize: 12.5 }}
            placeholder="YAML nomi (masalan: Admin API)"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
          />
          {mode === 'edit' && selectedSpec && (
            <button
              type="button"
              className="btn btn-secondary btn-sm btn-danger-text"
              onClick={handleDelete}
              title="Ushbu YAML spetsifikatsiyasini o‘chirish"
              aria-label="YAML spetsifikatsiyasini o‘chirish"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div
          style={{
            marginBottom: 16,
            padding: '10px 14px',
            borderRadius: 8,
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: 'var(--text-primary)',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{statusMessage}</span>
          {parsedResult.spec && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => onOpenApiReference(parsedResult.spec?.endpoints[0]?.id)}
            >
              <span>API Reference'da ko‘rish</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}

      {/* Drag & Drop File Upload + Quick Templates */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div
          className={`dropzone ${isDragging ? 'dragging' : ''}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".yaml,.yml,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = '';
            }}
          />
          <FileUp size={24} style={{ color: 'var(--accent)', marginBottom: 6 }} />
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            OpenAPI YAML / JSON faylini shu yerga tashlang
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            yoki kompyuterdan tanlash uchun bosing (.yaml, .yml, .json)
          </div>
        </div>

        <div className="card" style={{ padding: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              marginBottom: 10,
            }}
          >
            <Sparkles size={13} style={{ color: 'var(--accent)' }} />
            <span>Tezkor shablon yuklash (Test uchun)</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {SAMPLE_YAML_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                className="btn btn-secondary btn-sm"
                style={{ justifyContent: 'space-between', height: 'auto', padding: '8px 10px' }}
                onClick={() => {
                  setDraftYaml(tpl.yaml);
                  if (mode === 'create' && !draftName.trim()) {
                    setDraftName(tpl.name);
                  }
                  setStatusMessage(`"${tpl.name}" shabloni yuklandi.`);
                }}
              >
                <span style={{ textAlign: 'left' }}>
                  <strong style={{ display: 'block', fontSize: 12.5 }}>{tpl.name}</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                    {tpl.description}
                  </span>
                </span>
                <ArrowRight size={14} style={{ flexShrink: 0 }} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Editor + Live Parsed Preview */}
      <div className="yaml-studio-grid">
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <label className="field-label" style={{ margin: 0 }}>
              OpenAPI YAML / JSON Editor (Copy-Paste qiling)
            </label>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {draftYaml.split('\n').length} qator
            </span>
          </div>
          <textarea
            ref={textareaRef}
            className="yaml-editor-textarea"
            spellCheck={false}
            value={draftYaml}
            onChange={(e) => setDraftYaml(e.target.value)}
            placeholder="openapi: 3.1.0&#10;info:&#10;  title: My Microservice API&#10;  version: 1.0.0&#10;paths: ..."
          />
        </div>

        {/* Live Validation & Instant Endpoint Preview */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: 15 }}>Live Preview</strong>
            {parsedResult.spec ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#059669',
                }}
              >
                <CheckCircle2 size={15} />
                Valid OpenAPI {parsedResult.spec.openApiVersion}
              </span>
            ) : (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#dc2626',
                }}
              >
                <AlertCircle size={15} />
                Sintaksis xatosi
              </span>
            )}
          </div>

          {parsedResult.error ? (
            <div
              className="mono"
              style={{
                padding: 12,
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#dc2626',
                fontSize: 12.5,
                whiteSpace: 'pre-wrap',
              }}
            >
              {parsedResult.error}
            </div>
          ) : (
            parsedResult.spec && (
              <>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{parsedResult.spec.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    Versiya: <span className="mono">{parsedResult.spec.version}</span> ·{' '}
                    {parsedResult.spec.tags.length} tag · {parsedResult.spec.endpoints.length} endpoint
                  </div>
                </div>

                <div
                  style={{
                    maxHeight: 340,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  {parsedResult.spec.endpoints.map((ep) => (
                    <button
                      key={ep.id}
                      className="sidebar-item"
                      style={{
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-surface)',
                      }}
                      type="button"
                      title="YAML editorda ko‘rsatish"
                      onClick={() => jumpToEndpoint(ep.path, ep.method)}
                    >
                      <span className={`method-badge method-${ep.method}`}>{ep.method}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {ep.path}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--text-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ep.summary}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )
          )}
        </div>
      </div>
    </main>
  );
};
