import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  FileCode2,
  Lock,
  Play,
  Server,
} from 'lucide-react';
import {
  Microservice,
  ParsedEndpoint,
  ParsedOpenApiSpec,
  Project,
} from '../types/docs';
import { CodeLanguage, generateCodeSnippet } from '../utils/openApiParser';

interface ApiReferenceViewProps {
  project: Project;
  service: Microservice;
  parsedSpec: ParsedOpenApiSpec | null;
  parseError: string | null;
  selectedEndpoint: ParsedEndpoint | null;
  onOpenYamlStudio: () => void;
  onNavigateOverview: () => void;
  onSelectEndpoint: (endpointId: string) => void;
}

const LANGUAGES: { id: CodeLanguage; label: string }[] = [
  { id: 'curl', label: 'cURL' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'java', label: 'Java' },
];

export const ApiReferenceView: React.FC<ApiReferenceViewProps> = ({
  project,
  service,
  parsedSpec,
  parseError,
  selectedEndpoint,
  onOpenYamlStudio,
  onNavigateOverview,
  onSelectEndpoint,
}) => {
  const [selectedServer, setSelectedServer] = useState('');
  const [lang, setLang] = useState<CodeLanguage>('curl');
  const [copied, setCopied] = useState(false);
  const [activeRespCode, setActiveRespCode] = useState<string>('');
  const [rightTab, setRightTab] = useState<'code' | 'try'>('code');

  // Try-it-out state
  const [bearerToken, setBearerToken] = useState('');
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [bodyDraft, setBodyDraft] = useState('');
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResult, setTryResult] = useState<{
    ok: boolean;
    status: string;
    durationMs: number;
    body: string;
    isSimulated?: boolean;
  } | null>(null);

  useEffect(() => {
    if (parsedSpec?.servers?.[0]?.url) {
      setSelectedServer(parsedSpec.servers[0].url);
    } else {
      setSelectedServer(service.baseUrl);
    }
  }, [parsedSpec, service.baseUrl]);

  useEffect(() => {
    if (!selectedEndpoint) return;
    setActiveRespCode(selectedEndpoint.responses[0]?.statusCode || '');
    const initialParams: Record<string, string> = {};
    for (const p of selectedEndpoint.parameters) {
      initialParams[p.name] = p.example || '';
    }
    setParamValues(initialParams);
    setBodyDraft(
      selectedEndpoint.requestBody?.example
        ? JSON.stringify(selectedEndpoint.requestBody.example, null, 2)
        : ''
    );
    setTryResult(null);
  }, [selectedEndpoint?.id]);

  const codeSnippet = useMemo(() => {
    if (!selectedEndpoint) return '';
    return generateCodeSnippet(selectedEndpoint, selectedServer || service.baseUrl, lang);
  }, [selectedEndpoint, selectedServer, service.baseUrl, lang]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard is unavailable on insecure (http) origins — the text can still be selected
    }
  };

  const handleSendRequest = async () => {
    if (!selectedEndpoint) return;
    setTryLoading(true);
    const start = performance.now();

    let resolvedPath = selectedEndpoint.path;
    const query: string[] = [];
    const headers: Record<string, string> = {};

    if (bearerToken.trim()) {
      headers['Authorization'] = `Bearer ${bearerToken.trim()}`;
    }
    if (selectedEndpoint.requestBody) {
      headers['Content-Type'] = selectedEndpoint.requestBody.contentType || 'application/json';
    }

    for (const p of selectedEndpoint.parameters) {
      const val = paramValues[p.name] || p.example || '';
      if (p.in === 'path') {
        resolvedPath = resolvedPath.replace(`{${p.name}}`, encodeURIComponent(val));
      } else if (p.in === 'query' && val) {
        query.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(val)}`);
      } else if (p.in === 'header' && val) {
        headers[p.name] = val;
      }
    }

    const url = `${(selectedServer || service.baseUrl).replace(/\/$/, '')}${resolvedPath}${
      query.length ? `?${query.join('&')}` : ''
    }`;

    try {
      const res = await fetch(url, {
        method: selectedEndpoint.method,
        headers,
        body:
          selectedEndpoint.requestBody && !['GET', 'HEAD'].includes(selectedEndpoint.method)
            ? bodyDraft
            : undefined,
      });
      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // plain text
      }
      setTryResult({
        ok: res.ok,
        status: `${res.status} ${res.statusText}`,
        durationMs: Math.round(performance.now() - start),
        body: formatted || '(Empty response body)',
      });
    } catch {
      // Fallback simulated response for offline/CORS prototype testing
      const firstSuccess =
        selectedEndpoint.responses.find((r) => r.statusCode.startsWith('2')) ||
        selectedEndpoint.responses[0];
      setTryResult({
        ok: true,
        status: `${firstSuccess?.statusCode || '200'} (namuna javob)`,
        durationMs: Math.round(performance.now() - start) + 38,
        body: firstSuccess?.example
          ? JSON.stringify(firstSuccess.example, null, 2)
          : JSON.stringify({ status: 'ok', simulated: true, targetUrl: url }, null, 2),
        isSimulated: true,
      });
    } finally {
      setTryLoading(false);
    }
  };

  if (parseError || !parsedSpec) {
    return (
      <main className="main-content full-width">
        <div className="empty-state card">
          <h2>{parseError ? 'OpenAPI spetsifikatsiyada xato bor' : 'OpenAPI spetsifikatsiya yuklanmagan'}</h2>
          <p className={parseError ? 'text-danger mono' : undefined}>
            {parseError || `${service.name} uchun hali OpenAPI YAML yuklanmagan.`}
          </p>
          <button className="btn btn-primary" onClick={onOpenYamlStudio}>
            <FileCode2 size={15} />
            <span>YAML Studio'da yuklash / tuzatish</span>
          </button>
        </div>
      </main>
    );
  }

  if (!selectedEndpoint) {
    return (
      <main className="main-content full-width">
        <div className="empty-state card">
          <h2>Bu spetsifikatsiyada endpointlar yo‘q</h2>
          <p>
            YAML faylning <code>paths</code> bo‘limiga endpointlar qo‘shing.
          </p>
          <button className="btn btn-primary" onClick={onOpenYamlStudio}>
            <FileCode2 size={15} />
            <span>YAML Studio'da tahrirlash</span>
          </button>
        </div>
      </main>
    );
  }

  const activeResponse =
    selectedEndpoint.responses.find((r) => r.statusCode === activeRespCode) ||
    selectedEndpoint.responses[0];

  const schemaProps = selectedEndpoint.requestBody?.schema?.properties
    ? Object.entries<any>(selectedEndpoint.requestBody.schema.properties)
    : [];
  const requiredFields: string[] = selectedEndpoint.requestBody?.schema?.required || [];

  return (
    <main className="main-content full-width">
      {/* Breadcrumbs + Server Selector */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 18,
        }}
      >
        <div className="breadcrumbs" style={{ marginBottom: 0 }}>
          <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
            {project.name}
          </button>
          <ChevronRight size={13} />
          <button
            type="button"
            className="breadcrumb-link"
            onClick={onNavigateOverview}
          >
            {service.name}
          </button>
          <ChevronRight size={13} />
          <button
            type="button"
            className="breadcrumb-link"
            onClick={() => {
              const tagName = selectedEndpoint.tags[0];
              const tagGroup = parsedSpec.tags.find((t) => t.name === tagName);
              const first = tagGroup?.endpoints[0];
              if (first && first.id !== selectedEndpoint.id) {
                onSelectEndpoint(first.id);
              }
              // Sidebar'dagi tag guruhini ko'rsatish va qisqa belgilash
              const el = document.querySelector<HTMLElement>(
                `[data-tag-group="${CSS.escape(tagName || '')}"]`
              );
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                el.classList.remove('tag-group-flash');
                void el.offsetWidth;
                el.classList.add('tag-group-flash');
              }
            }}
          >
            {selectedEndpoint.tags[0]}
          </button>
          <ChevronRight size={13} />
          <span className="current mono">{selectedEndpoint.path}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Server size={14} style={{ color: 'var(--text-muted)' }} />
            <select
              className="select-field mono"
              aria-label="Server"
              style={{ height: 32, padding: '0 10px', fontSize: 12, width: 'auto', maxWidth: 320 }}
              value={selectedServer}
              onChange={(e) => setSelectedServer(e.target.value)}
            >
              {parsedSpec.servers.map((s) => (
                <option key={s.url} value={s.url}>
                  {s.url} {s.description ? `(${s.description})` : ''}
                </option>
              ))}
            </select>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onOpenYamlStudio}>
            <FileCode2 size={13} />
            <span>YAML tahrirlash</span>
          </button>
        </div>
      </div>

      {/* 2-Column Interactive API Layout */}
      <div className="api-grid">
        {/* Left: Endpoint Specification */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <span className={`method-badge lg method-${selectedEndpoint.method}`}>
                {selectedEndpoint.method}
              </span>
              <code
                className="mono"
                style={{
                  fontSize: 15.5,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 6,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                }}
              >
                {selectedEndpoint.path}
              </code>
              {selectedEndpoint.deprecated && <span className="status-pill status-deprecated">deprecated</span>}
              {selectedEndpoint.security && (
                <span
                  className="tech-tag"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Lock size={11} />
                  {selectedEndpoint.security.join(', ')}
                </span>
              )}
            </div>

            <h1 style={{ margin: '0 0 8px', fontSize: 24, fontWeight: 800 }}>
              {selectedEndpoint.summary}
            </h1>
            {selectedEndpoint.description && (
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14.5, lineHeight: 1.6 }}>
                {selectedEndpoint.description}
              </p>
            )}
          </div>

          {/* Parameters */}
          {selectedEndpoint.parameters.length > 0 && (
            <section className="card">
              <h3 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700 }}>Parameters</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {selectedEndpoint.parameters.map((param) => (
                  <div
                    key={`${param.in}-${param.name}`}
                    style={{
                      paddingBottom: 12,
                      borderBottom: '1px solid var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <code className="mono" style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {param.name}
                      </code>
                      <span className="tech-tag">{param.in}</span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {param.schemaType}
                      </span>
                      {param.required && (
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: '#dc2626',
                            textTransform: 'uppercase',
                          }}
                        >
                          required
                        </span>
                      )}
                    </div>
                    {param.description && (
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {param.description}
                      </div>
                    )}
                    {param.enumValues && (
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                        {param.enumValues.map((v) => (
                          <code key={v} className="tech-tag mono">
                            {v}
                          </code>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Request Body */}
          {selectedEndpoint.requestBody && (
            <section className="card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                }}
              >
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Request Body</h3>
                <span className="tech-tag mono">{selectedEndpoint.requestBody.contentType}</span>
              </div>

              {selectedEndpoint.requestBody.description && (
                <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>
                  {selectedEndpoint.requestBody.description}
                </p>
              )}

              {schemaProps.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                  {schemaProps.map(([key, prop]) => (
                    <div
                      key={key}
                      style={{
                        paddingBottom: 10,
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <code className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
                          {key}
                        </code>
                        <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {prop.type || 'object'}
                          {prop.format ? ` (${prop.format})` : ''}
                        </span>
                        {requiredFields.includes(key) && (
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#dc2626' }}>
                            REQUIRED
                          </span>
                        )}
                      </div>
                      {prop.description && (
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                          {prop.description}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {selectedEndpoint.requestBody.example && (
                <pre
                  className="api-code-pre mono"
                  style={{
                    background: 'var(--bg-code)',
                    color: '#e2e8f0',
                    borderRadius: 8,
                  }}
                >
                  {JSON.stringify(selectedEndpoint.requestBody.example, null, 2)}
                </pre>
              )}
            </section>
          )}

          {/* Responses */}
          <section className="card">
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>Responses</h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              {selectedEndpoint.responses.map((r) => {
                const isOk = r.statusCode.startsWith('2');
                const active = activeResponse?.statusCode === r.statusCode;
                return (
                  <button
                    key={r.statusCode}
                    className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      fontFamily: 'JetBrains Mono, monospace',
                      borderColor: !active && isOk ? 'rgba(16,185,129,0.4)' : undefined,
                    }}
                    onClick={() => setActiveRespCode(r.statusCode)}
                  >
                    {r.statusCode}
                  </button>
                );
              })}
            </div>

            {activeResponse && (
              <div>
                <p style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  {activeResponse.description || 'Javob tavsifi kiritilmagan'}
                </p>
                {activeResponse.example !== undefined && (
                  <pre
                    className="api-code-pre mono"
                    style={{
                      background: 'var(--bg-code)',
                      color: '#e2e8f0',
                      borderRadius: 8,
                    }}
                  >
                    {JSON.stringify(activeResponse.example, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Panel: Code Snippets + Try It Out */}
        <div className="api-code-panel">
          <div className="api-code-tabs">
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className={`lang-tab ${rightTab === 'code' ? 'active' : ''}`}
                onClick={() => setRightTab('code')}
              >
                Code Examples
              </button>
              <button
                className={`lang-tab ${rightTab === 'try' ? 'active' : ''}`}
                onClick={() => setRightTab('try')}
              >
                Try It Out
              </button>
            </div>

            {rightTab === 'code' && (
              <button
                className="lang-tab"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#cbd5e1' }}
                onClick={handleCopy}
              >
                {copied ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
                <span>{copied ? 'Nusxalandi' : 'Copy'}</span>
              </button>
            )}
          </div>

          {rightTab === 'code' ? (
            <>
              <div
                style={{
                  display: 'flex',
                  gap: 4,
                  padding: '8px 12px',
                  borderBottom: '1px solid #1e293b',
                  flexWrap: 'wrap',
                }}
              >
                {LANGUAGES.map((l) => (
                  <button
                    key={l.id}
                    className={`lang-tab ${lang === l.id ? 'active' : ''}`}
                    onClick={() => setLang(l.id)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <pre className="api-code-pre mono">{codeSnippet}</pre>
            </>
          ) : (
            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {selectedEndpoint.security && (
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#94a3b8', marginBottom: 4 }}>
                    Bearer Token
                  </label>
                  <input
                    className="input-field mono"
                    style={{
                      background: '#020617',
                      borderColor: '#334155',
                      color: '#f1f5f9',
                      fontSize: 12,
                    }}
                    placeholder="eyJhbGciOi..."
                    value={bearerToken}
                    onChange={(e) => setBearerToken(e.target.value)}
                  />
                </div>
              )}

              {selectedEndpoint.parameters.map((p) => (
                <div key={`${p.in}-${p.name}`}>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#94a3b8', marginBottom: 4 }}>
                    {p.name} ({p.in})
                  </label>
                  <input
                    className="input-field mono"
                    style={{
                      background: '#020617',
                      borderColor: '#334155',
                      color: '#f1f5f9',
                      fontSize: 12,
                    }}
                    value={paramValues[p.name] || ''}
                    onChange={(e) =>
                      setParamValues((prev) => ({ ...prev, [p.name]: e.target.value }))
                    }
                  />
                </div>
              ))}

              {selectedEndpoint.requestBody && (
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#94a3b8', marginBottom: 4 }}>
                    JSON Body
                  </label>
                  <textarea
                    className="textarea-field mono"
                    rows={7}
                    style={{
                      background: '#020617',
                      borderColor: '#334155',
                      color: '#f1f5f9',
                      fontSize: 12,
                    }}
                    value={bodyDraft}
                    onChange={(e) => setBodyDraft(e.target.value)}
                  />
                </div>
              )}

              <button
                className="btn btn-primary"
                onClick={handleSendRequest}
                disabled={tryLoading}
                style={{ width: '100%' }}
              >
                <Play size={14} />
                <span>{tryLoading ? 'Yuborilmoqda...' : 'Send Request'}</span>
              </button>

              {tryResult && (
                <div
                  style={{
                    borderTop: '1px solid #1e293b',
                    paddingTop: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: tryResult.ok ? '#34d399' : '#f87171', fontWeight: 700 }}>
                      {tryResult.status}
                    </span>
                    <span style={{ color: '#94a3b8' }}>{tryResult.durationMs} ms</span>
                  </div>
                  {tryResult.isSimulated && (
                    <div style={{ fontSize: 11, color: '#fbbf24' }}>
                      Live serverga ulanib bo‘lmadi (CORS/offline) — OpenAPI example javobi ko‘rsatilmoqda.
                    </div>
                  )}
                  <pre
                    className="api-code-pre mono"
                    style={{
                      background: '#020617',
                      borderRadius: 6,
                      maxHeight: 220,
                      padding: 10,
                    }}
                  >
                    {tryResult.body}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
