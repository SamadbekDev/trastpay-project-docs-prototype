import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Copy, ExternalLink, Lock, Play, Server, Trash2 } from 'lucide-react';
import { Microservice, ParsedEndpoint, ParsedOpenApiSpec, ParsedParameter, ParsedResponse, Project } from '../../types/docs';
import {
  buildRequest,
  CODE_LANGUAGES,
  CodeLanguage,
  generateCodeSnippet,
  paramKey,
  placeholderAuthHeaders,
} from '../../utils/openApiParser';
import { safeHttpUrl } from '../../utils/text';
import { DefaultAndExample, EnumTable, MethodBadge, Md, PossibleValues, statusClass, Tabs } from './apiUtils';
import { SchemaTree } from './SchemaTree';

interface Props {
  project: Project;
  service: Microservice;
  spec: ParsedOpenApiSpec;
  endpoint: ParsedEndpoint;
  onNavigateOverview: () => void;
  onSelectIntro: () => void;
  onSelectTag: (tag: string) => void;
  onSelectEndpoint: (endpointId: string) => void;
}

const LANG_KEY = 'trastpay_devdocs_code_lang_v1';
const AUTH_KEY = 'trastpay_devdocs_auth_v1';

const PARAM_GROUPS: { in: ParsedParameter['in']; title: string }[] = [
  { in: 'path', title: 'Path Parameters' },
  { in: 'query', title: 'Query Parameters' },
  { in: 'header', title: 'Header Parameters' },
  { in: 'cookie', title: 'Cookie Parameters' },
];

type Credentials = Record<string, { token?: string; username?: string; password?: string }>;

function loadCredentials(): Credentials {
  try {
    return JSON.parse(sessionStorage.getItem(AUTH_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

/** Builds auth headers / query params from what the user typed in the Authorization panel. */
function authFromCredentials(endpoint: ParsedEndpoint, schemes: Record<string, any>, creds: Credentials) {
  const headers: Record<string, string> = {};
  const query: [string, string][] = [];
  let filled = false;
  for (const req of endpoint.securityRequirements?.[0] || []) {
    const scheme = schemes?.[req.name] || { type: 'http', scheme: 'bearer' };
    const c = creds[req.name] || {};
    if (scheme.type === 'apiKey' && c.token) {
      filled = true;
      if (scheme.in === 'query') query.push([scheme.name, c.token]);
      else if (scheme.in === 'header') headers[scheme.name] = c.token;
    } else if ((scheme.type === 'basic' || (scheme.type === 'http' && /basic/i.test(scheme.scheme))) && (c.username || c.password)) {
      filled = true;
      headers.Authorization = `Basic ${btoa(`${c.username || ''}:${c.password || ''}`)}`;
    } else if (c.token) {
      filled = true;
      headers.Authorization = `Bearer ${c.token}`;
    }
  }
  return { headers, query, filled };
}

function describeScheme(scheme: any): string {
  if (!scheme) return 'Bearer';
  if (scheme.type === 'apiKey') return `API Key (${scheme.in}: ${scheme.name})`;
  if (scheme.type === 'http') return `HTTP ${scheme.scheme || ''}`.trim();
  if (scheme.type === 'basic') return 'HTTP Basic';
  if (scheme.type === 'oauth2') return 'OAuth 2.0';
  if (scheme.type === 'openIdConnect') return 'OpenID Connect';
  return scheme.type || '';
}

/* ---------------- left column pieces ---------------- */

const ParamItem: React.FC<{ param: ParsedParameter }> = ({ param }) => (
  <li className="openapi-param">
    <span className="openapi-prop-head">
      <strong className="openapi-prop-name mono">{param.name}</strong>
      <span className="openapi-prop-type mono">{param.schemaType}</span>
      {param.required && <span className="openapi-required">required</span>}
      {param.deprecated && <span className="openapi-deprecated-badge">deprecated</span>}
    </span>
    <PossibleValues schema={param.schema} />
    {param.description && <Md className="openapi-schema-desc">{param.description}</Md>}
    <EnumTable schema={param.schema} />
    <DefaultAndExample schema={param.schema} example={param.example} defaultValue={param.defaultValue} />
  </li>
);

const ResponseBlock: React.FC<{ response: ParsedResponse }> = ({ response }) => {
  const [ct, setCt] = useState(response.contents[0]?.contentType || '');
  const media = response.contents.find((c) => c.contentType === ct) || response.contents[0];
  const exampleTabs = useMemo(() => {
    if (!media) return [];
    if (media.examples?.length) return media.examples.map((e) => ({ id: `ex:${e.name}`, label: e.summary || e.name, value: e.value }));
    if (media.example !== undefined)
      return [{ id: 'ex:auto', label: media.exampleIsGenerated ? 'Example (auto)' : 'Example', value: media.example }];
    return [];
  }, [media]);
  // Without a schema, open the example right away.
  const defaultView = media?.schema || !exampleTabs.length ? 'schema' : exampleTabs[0].id;
  const [view, setView] = useState(defaultView);
  const shown = exampleTabs.find((t) => t.id === view);

  useEffect(() => setView(defaultView), [ct, defaultView]);

  return (
    <div className="openapi-response">
      {response.description && <Md className="openapi-response-desc">{response.description}</Md>}

      {response.headers.length > 0 && (
        <details className="openapi-collapsible">
          <summary>Response Headers</summary>
          <ul className="openapi-props">
            {response.headers.map((h) => (
              <li key={h.name} className="openapi-prop">
                <span className="openapi-prop-head">
                  <strong className="openapi-prop-name mono">{h.name}</strong>
                  <span className="openapi-prop-type mono">{h.schema?.type || 'string'}</span>
                  {h.required && <span className="openapi-required">required</span>}
                </span>
                {h.description && <Md className="openapi-schema-desc">{h.description}</Md>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {response.contents.length === 0 ? (
        <div className="openapi-empty-schema">Javob tanasi (body) yo‘q</div>
      ) : (
        <>
          {response.contents.length > 1 ? (
            <Tabs
              variant="underline"
              label="Content type"
              value={media?.contentType || ''}
              onChange={setCt}
              items={response.contents.map((c) => ({ id: c.contentType, label: c.contentType }))}
            />
          ) : (
            <div className="openapi-content-type mono">{media?.contentType}</div>
          )}
          <Tabs
            variant="pill"
            label="Schema / Example"
            value={view}
            onChange={setView}
            items={[{ id: 'schema', label: 'Schema' }, ...exampleTabs.map((t) => ({ id: t.id, label: t.label }))]}
          />
          {view === 'schema' || !shown ? (
            <SchemaTree schema={media?.schema} mode="response" />
          ) : (
            <pre className="openapi-example mono">
              {typeof shown.value === 'string' ? shown.value : JSON.stringify(shown.value, null, 2)}
            </pre>
          )}
        </>
      )}
    </div>
  );
};

/* ---------------- right column pieces ---------------- */

const Panel: React.FC<{ title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }> = ({
  title,
  right,
  children,
  defaultOpen = true,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="openapi-panel">
      <div className="openapi-panel-head">
        <button type="button" className="openapi-panel-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span>{title}</span>
        </button>
        {right}
      </div>
      {open && <div className="openapi-panel-body">{children}</div>}
    </section>
  );
};

/* ---------------- page ---------------- */

export const ApiEndpointPage: React.FC<Props> = ({
  project,
  service,
  spec,
  endpoint,
  onNavigateOverview,
  onSelectIntro,
  onSelectTag,
  onSelectEndpoint,
}) => {
  const [server, setServer] = useState(spec.servers[0]?.url || service.baseUrl);
  const [lang, setLang] = useState<CodeLanguage>(() => {
    const saved = localStorage.getItem(LANG_KEY) as CodeLanguage | null;
    return saved && CODE_LANGUAGES.some((l) => l.id === saved) ? saved : 'curl';
  });
  const [copied, setCopied] = useState(false);
  const [activeStatus, setActiveStatus] = useState(endpoint.responses[0]?.statusCode || '');
  const [bodyCt, setBodyCt] = useState(endpoint.requestBody?.contentType || '');

  // Try-it state
  const [credentials, setCredentials] = useState<Credentials>(loadCredentials);
  const [values, setValues] = useState<Record<string, string>>({});
  const [bodyDraft, setBodyDraft] = useState('');
  const [accept, setAccept] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    status: string;
    durationMs: number;
    body: string;
    simulated?: boolean;
  } | null>(null);

  useEffect(() => {
    setServer((cur) => (spec.servers.some((s) => s.url === cur) ? cur : spec.servers[0]?.url || service.baseUrl));
  }, [spec, service.baseUrl]);

  // reset per endpoint
  useEffect(() => {
    setActiveStatus(endpoint.responses[0]?.statusCode || '');
    setBodyCt(endpoint.requestBody?.contentType || '');
    setValues({});
    setResult(null);
    const accepts = Array.from(new Set(endpoint.responses.flatMap((r) => r.contents.map((c) => c.contentType))));
    setAccept(accepts.find((a) => /json/.test(a)) || accepts[0] || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint.id]);

  // body draft follows selected content type
  useEffect(() => {
    const media = endpoint.requestBody?.contents.find((c) => c.contentType === bodyCt) || endpoint.requestBody?.contents[0];
    const ex = media?.example;
    setBodyDraft(ex === undefined ? '' : typeof ex === 'string' ? ex : JSON.stringify(ex, null, 2));
  }, [endpoint.id, endpoint.requestBody, bodyCt]);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    try {
      sessionStorage.setItem(AUTH_KEY, JSON.stringify(credentials));
    } catch {
      // storage unavailable
    }
  }, [credentials]);

  const auth = useMemo(
    () => authFromCredentials(endpoint, spec.securitySchemes, credentials),
    [endpoint, spec.securitySchemes, credentials]
  );

  const snippetHeaders = auth.filled ? auth.headers : placeholderAuthHeaders(endpoint, spec.securitySchemes);
  const accepts = Array.from(new Set(endpoint.responses.flatMap((r) => r.contents.map((c) => c.contentType))));

  const snippet = useMemo(
    () =>
      generateCodeSnippet(endpoint, server || service.baseUrl, lang, {
        query: auth.query,
        values,
        body: endpoint.requestBody ? bodyDraft : undefined,
        contentType: bodyCt || undefined,
        headers: snippetHeaders,
        accept: accept || undefined,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [endpoint, server, service.baseUrl, lang, values, bodyDraft, bodyCt, accept, JSON.stringify(snippetHeaders), auth.query]
  );

  const flatEndpoints = useMemo(() => spec.tags.flatMap((t) => t.endpoints), [spec]);
  const idx = flatEndpoints.findIndex((e) => e.id === endpoint.id);
  const prev = idx > 0 ? flatEndpoints[idx - 1] : null;
  const next = idx >= 0 && idx < flatEndpoints.length - 1 ? flatEndpoints[idx + 1] : null;

  const activeResponse = endpoint.responses.find((r) => r.statusCode === activeStatus) || endpoint.responses[0];
  const bodyMedia = endpoint.requestBody?.contents.find((c) => c.contentType === bodyCt) || endpoint.requestBody?.contents[0];
  const tagName = endpoint.tags[0];
  const missingRequired = endpoint.parameters.filter(
    (p) => p.required && !(values[paramKey(p)] || p.example || p.defaultValue)
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable on insecure origins
    }
  };

  const handleSend = async () => {
    setSending(true);
    const start = performance.now();
    const req = buildRequest(endpoint, server || service.baseUrl, {
      query: auth.query,
      values,
      body: endpoint.requestBody ? bodyDraft : undefined,
      contentType: bodyCt || undefined,
      headers: auth.headers,
      accept: accept || undefined,
    });
    let body: BodyInit | undefined;
    if (req.formFields) {
      const fd = new FormData();
      for (const [k, v] of req.formFields) fd.append(k, v);
      body = fd;
    } else if (req.body !== null) {
      body = req.body;
    }
    try {
      const res = await fetch(req.url, {
        method: req.method,
        headers: Object.fromEntries(req.headers.filter(([k]) => k.toLowerCase() !== 'cookie')),
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
      });
      const text = await res.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // not JSON
      }
      setResult({
        ok: res.ok,
        status: `${res.status} ${res.statusText}`.trim(),
        durationMs: Math.round(performance.now() - start),
        body: formatted || '(Javob tanasi bo‘sh)',
      });
    } catch {
      const sample = endpoint.responses.find((r) => r.statusCode.startsWith('2')) || endpoint.responses[0];
      setResult({
        ok: true,
        status: `${sample?.statusCode || '200'} (namuna javob)`,
        durationMs: Math.round(performance.now() - start),
        body:
          sample?.example !== undefined
            ? JSON.stringify(sample.example, null, 2)
            : JSON.stringify({ status: 'ok', simulated: true, targetUrl: req.url }, null, 2),
        simulated: true,
      });
    } finally {
      setSending(false);
    }
  };

  const setCred = (name: string, patch: Partial<Credentials[string]>) =>
    setCredentials((c) => ({ ...c, [name]: { ...c[name], ...patch } }));

  const securityReqs = endpoint.securityRequirements?.[0] || [];

  return (
    <main className="main-content full-width openapi-page">
      <div className="api-grid">
        {/* ============ Left: documentation ============ */}
        <article className="openapi-left">
          <nav className="breadcrumbs" aria-label="Breadcrumbs">
            <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
              {project.name}
            </button>
            <ChevronRight size={13} />
            <button type="button" className="breadcrumb-link" onClick={onSelectIntro}>
              {service.name}
            </button>
            {tagName && (
              <>
                <ChevronRight size={13} />
                <button type="button" className="breadcrumb-link" onClick={() => onSelectTag(tagName)}>
                  {tagName}
                </button>
              </>
            )}
            <ChevronRight size={13} />
            <span className="current">{endpoint.summary}</span>
          </nav>

          <h1 className="openapi-title">{endpoint.summary}</h1>

          {endpoint.deprecated && (
            <div className="openapi-admonition warning">
              <AlertTriangle size={15} />
              <div>
                <strong>deprecated</strong>
                <div>Bu endpoint eskirgan va kelajakda olib tashlanishi mumkin.</div>
              </div>
            </div>
          )}

          <div className="openapi-method-endpoint">
            <MethodBadge method={endpoint.method} size="lg" />
            <code className="openapi-path mono">{endpoint.path}</code>
          </div>

          <Md className="openapi-description">{endpoint.description}</Md>

          {endpoint.externalDocs && safeHttpUrl(endpoint.externalDocs.url) && (
            <a className="openapi-external" href={safeHttpUrl(endpoint.externalDocs.url)!} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={13} /> {endpoint.externalDocs.description || 'Qo‘shimcha hujjat'}
            </a>
          )}

          {/* ---- Request ---- */}
          {(endpoint.parameters.length > 0 || endpoint.requestBody) && (
            <section>
              <h2 className="openapi-h2">Request</h2>

              {PARAM_GROUPS.map((group) => {
                const params = endpoint.parameters.filter((p) => p.in === group.in);
                if (!params.length) return null;
                return (
                  <details key={group.in} className="openapi-group" open>
                    <summary>{group.title}</summary>
                    <ul className="openapi-props">
                      {params.map((p) => (
                        <ParamItem key={paramKey(p)} param={p} />
                      ))}
                    </ul>
                  </details>
                );
              })}

              {endpoint.requestBody && (
                <details className="openapi-group" open>
                  <summary>
                    Body
                    {endpoint.requestBody.required && <span className="openapi-required">required</span>}
                  </summary>
                  {endpoint.requestBody.contents.length > 1 ? (
                    <Tabs
                      variant="underline"
                      label="Content type"
                      value={bodyMedia?.contentType || ''}
                      onChange={setBodyCt}
                      items={endpoint.requestBody.contents.map((c) => ({ id: c.contentType, label: c.contentType }))}
                    />
                  ) : (
                    <div className="openapi-content-type mono">{bodyMedia?.contentType}</div>
                  )}
                  <Md className="openapi-schema-desc">{endpoint.requestBody.description}</Md>
                  <SchemaTree schema={bodyMedia?.schema} mode="request" />
                </details>
              )}
            </section>
          )}

          {/* ---- Responses ---- */}
          <section>
            <h2 className="openapi-h2">Responses</h2>
            {endpoint.responses.length === 0 ? (
              <div className="openapi-empty-schema">Javoblar ko‘rsatilmagan</div>
            ) : (
              <>
                <Tabs
                  variant="status"
                  label="Status code"
                  value={activeResponse?.statusCode || ''}
                  onChange={setActiveStatus}
                  items={endpoint.responses.map((r) => ({
                    id: r.statusCode,
                    label: r.statusCode,
                    className: statusClass(r.statusCode),
                  }))}
                />
                {activeResponse && <ResponseBlock key={`${endpoint.id}:${activeResponse.statusCode}`} response={activeResponse} />}
              </>
            )}
          </section>

          {(prev || next) && (
            <div className="doc-pagination">
              {prev ? (
                <button className="pagination-card" onClick={() => onSelectEndpoint(prev.id)}>
                  <div className="pagination-label">← Oldingi</div>
                  <div className="pagination-title">{prev.summary}</div>
                </button>
              ) : (
                <div />
              )}
              {next ? (
                <button className="pagination-card next" onClick={() => onSelectEndpoint(next.id)}>
                  <div className="pagination-label">Keyingi →</div>
                  <div className="pagination-title">{next.summary}</div>
                </button>
              ) : (
                <div />
              )}
            </div>
          )}
        </article>

        {/* ============ Right: try it ============ */}
        <aside className="openapi-right">
          {securityReqs.length > 0 && (
            <Panel
              title={
                <>
                  <Lock size={13} /> Authorization: {securityReqs.map((r) => r.name).join(' + ')}
                </>
              }
            >
              {securityReqs.map((req) => {
                const scheme = spec.securitySchemes?.[req.name];
                const isBasic = scheme?.type === 'basic' || (scheme?.type === 'http' && /basic/i.test(scheme?.scheme));
                const c = credentials[req.name] || {};
                return (
                  <div key={req.name} className="openapi-form-field">
                    <label className="openapi-form-label">
                      {req.name} <span className="openapi-form-hint">{describeScheme(scheme)}</span>
                    </label>
                    {isBasic ? (
                      <div className="openapi-form-row">
                        <input
                          className="input-field mono"
                          placeholder="Username"
                          autoComplete="off"
                          value={c.username || ''}
                          onChange={(e) => setCred(req.name, { username: e.target.value })}
                        />
                        <input
                          className="input-field mono"
                          type="password"
                          placeholder="Password"
                          autoComplete="off"
                          value={c.password || ''}
                          onChange={(e) => setCred(req.name, { password: e.target.value })}
                        />
                      </div>
                    ) : (
                      <input
                        className="input-field mono"
                        type="password"
                        autoComplete="off"
                        placeholder={scheme?.type === 'apiKey' ? scheme.name || 'API key' : 'Bearer token'}
                        value={c.token || ''}
                        onChange={(e) => setCred(req.name, { token: e.target.value })}
                      />
                    )}
                    {req.scopes.length > 0 && (
                      <div className="openapi-form-hint">
                        Scopes: {req.scopes.map((s) => <code key={s}>{s}</code>)}
                      </div>
                    )}
                  </div>
                );
              })}
            </Panel>
          )}

          <div className="api-code-panel openapi-code">
            <div className="openapi-lang-tabs" role="tablist" aria-label="Til">
              {CODE_LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="tab"
                  aria-selected={lang === l.id}
                  className={`lang-tab ${lang === l.id ? 'active' : ''}`}
                  onClick={() => setLang(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <div className="openapi-code-head">
              <span>Request</span>
              <button type="button" className="lang-tab openapi-copy" onClick={handleCopy}>
                {copied ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
                <span>{copied ? 'Nusxalandi' : 'Copy'}</span>
              </button>
            </div>
            <pre className="api-code-pre mono">{snippet}</pre>
          </div>

          <Panel title="Base URL">
            <div className="openapi-form-row">
              <Server size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <select className="select-field mono" aria-label="Server" value={server} onChange={(e) => setServer(e.target.value)}>
                {spec.servers.map((s) => (
                  <option key={s.url} value={s.url}>
                    {s.url}
                    {s.description ? ` — ${s.description}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </Panel>

          {endpoint.parameters.length > 0 && (
            <Panel title="Parameters">
              {endpoint.parameters.map((p) => {
                const key = paramKey(p);
                const placeholder = p.example || p.defaultValue || p.schemaType;
                return (
                  <div key={key} className="openapi-form-field">
                    <label className="openapi-form-label" htmlFor={`param-${key}`}>
                      <span className="mono">{p.name}</span>
                      {p.required && <span className="openapi-required">required</span>}
                      <span className="openapi-form-hint">{p.in}</span>
                    </label>
                    {p.enumValues && p.schema?.type !== 'array' ? (
                      <select
                        id={`param-${key}`}
                        className="select-field mono"
                        value={values[key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                      >
                        <option value="">---</option>
                        {p.enumValues.map((ev) => (
                          <option key={ev} value={ev}>
                            {ev}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={`param-${key}`}
                        className="input-field mono"
                        placeholder={p.schema?.type === 'array' ? `${placeholder} (vergul bilan)` : placeholder}
                        value={values[key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                      />
                    )}
                  </div>
                );
              })}
            </Panel>
          )}

          {endpoint.requestBody && !['GET', 'HEAD'].includes(endpoint.method) && (
            <Panel
              title={
                <>
                  Body {endpoint.requestBody.required && <span className="openapi-required">required</span>}
                </>
              }
              right={
                endpoint.requestBody.contents.length > 1 ? (
                  <select className="select-field mono openapi-mini-select" value={bodyCt} onChange={(e) => setBodyCt(e.target.value)}>
                    {endpoint.requestBody.contents.map((c) => (
                      <option key={c.contentType}>{c.contentType}</option>
                    ))}
                  </select>
                ) : (
                  <span className="openapi-form-hint mono">{bodyCt}</span>
                )
              }
            >
              <textarea
                className="textarea-field mono openapi-body-editor"
                rows={Math.min(16, Math.max(6, bodyDraft.split('\n').length + 1))}
                spellCheck={false}
                value={bodyDraft}
                onChange={(e) => setBodyDraft(e.target.value)}
              />
              {/form/i.test(bodyCt) && (
                <div className="openapi-form-hint">Form maydonlari JSON obyekt ko‘rinishida kiritiladi.</div>
              )}
            </Panel>
          )}

          {accepts.length > 1 && (
            <Panel title="Accept">
              <select className="select-field mono" value={accept} onChange={(e) => setAccept(e.target.value)}>
                {accepts.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Panel>
          )}

          {missingRequired.length > 0 && (
            <div className="openapi-form-hint openapi-warning">
              Majburiy parametrlar to‘ldirilmagan: {missingRequired.map((p) => p.name).join(', ')}
            </div>
          )}
          <button type="button" className="btn btn-primary openapi-send" onClick={handleSend} disabled={sending}>
            <Play size={14} />
            <span>{sending ? 'Yuborilmoqda...' : 'Send API Request'}</span>
          </button>

          <Panel
            title="Response"
            right={
              result && (
                <button type="button" className="icon-btn" onClick={() => setResult(null)} title="Tozalash">
                  <Trash2 size={13} />
                </button>
              )
            }
          >
            {!result ? (
              <div className="openapi-form-hint">
                So‘rovni yuborish uchun <strong>Send API Request</strong> tugmasini bosing — javob shu yerda chiqadi.
              </div>
            ) : (
              <div className="openapi-result">
                <div className="openapi-result-head">
                  <span className={`openapi-status-chip ${result.ok ? 'ok' : 'fail'}`}>{result.status}</span>
                  <span className="openapi-form-hint">{result.durationMs} ms</span>
                </div>
                {result.simulated && (
                  <div className="openapi-form-hint openapi-warning">
                    Serverga ulanib bo‘lmadi (CORS yoki offline) — OpenAPI dagi namuna javob ko‘rsatilmoqda.
                  </div>
                )}
                <pre className="openapi-example mono">{result.body}</pre>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </main>
  );
};
