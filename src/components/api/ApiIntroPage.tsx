import React from 'react';
import { ChevronRight, FileCode2, Lock, Server } from 'lucide-react';
import { Microservice, ParsedOpenApiSpec, Project } from '../../types/docs';
import { safeHttpUrl } from '../../utils/text';
import { MethodBadge, Md } from './apiUtils';

interface IntroProps {
  project: Project;
  service: Microservice;
  spec: ParsedOpenApiSpec;
  onNavigateOverview: () => void;
  onSelectTag: (tag: string) => void;
  onSelectEndpoint: (endpointId: string) => void;
  onOpenYamlStudio: () => void;
}

const SafeLink: React.FC<{ href?: string; children: React.ReactNode }> = ({ href, children }) => {
  const safe = safeHttpUrl(href);
  return safe ? (
    <a href={safe} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );
};

function schemeRows(scheme: any): [string, React.ReactNode][] {
  const rows: [string, React.ReactNode][] = [];
  const typeLabel =
    scheme.type === 'apiKey'
      ? 'apiKey'
      : scheme.type === 'http'
      ? 'http'
      : scheme.type === 'oauth2'
      ? 'oauth2'
      : scheme.type === 'openIdConnect'
      ? 'openIdConnect'
      : scheme.type || '—';
  rows.push(['Security Scheme Type:', typeLabel]);
  if (scheme.type === 'apiKey') {
    const where = scheme.in === 'query' ? 'Query' : scheme.in === 'cookie' ? 'Cookie' : 'Header';
    rows.push([`${where} parameter name:`, <code key="n">{scheme.name}</code>]);
  }
  if (scheme.type === 'http' || scheme.type === 'basic') rows.push(['HTTP Authorization Scheme:', scheme.scheme || 'basic']);
  if (scheme.bearerFormat) rows.push(['Bearer format:', scheme.bearerFormat]);
  if (scheme.openIdConnectUrl)
    rows.push(['OpenID Connect URL:', <SafeLink key="o" href={scheme.openIdConnectUrl}>{scheme.openIdConnectUrl}</SafeLink>]);
  if (scheme.type === 'oauth2' && scheme.flows && typeof scheme.flows === 'object') {
    rows.push([
      'OAuth Flow(s):',
      <div key="f" className="openapi-flows">
        {Object.entries<any>(scheme.flows).map(([flowName, flow]) => (
          <div key={flowName} className="openapi-flow">
            <strong>{flowName}</strong>
            {flow?.authorizationUrl && (
              <div>
                Authorization URL: <SafeLink href={flow.authorizationUrl}>{flow.authorizationUrl}</SafeLink>
              </div>
            )}
            {flow?.tokenUrl && (
              <div>
                Token URL: <SafeLink href={flow.tokenUrl}>{flow.tokenUrl}</SafeLink>
              </div>
            )}
            {flow?.refreshUrl && (
              <div>
                Refresh URL: <SafeLink href={flow.refreshUrl}>{flow.refreshUrl}</SafeLink>
              </div>
            )}
            {flow?.scopes && Object.keys(flow.scopes).length > 0 && (
              <div>
                Scopes:
                <ul>
                  {Object.entries<string>(flow.scopes).map(([s, d]) => (
                    <li key={s}>
                      <code>{s}</code>: {d}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>,
    ]);
  }
  // Swagger 2.0 oauth2
  if (scheme.type === 'oauth2' && !scheme.flows && scheme.flow) rows.push(['OAuth Flow:', scheme.flow]);
  return rows;
}

export const ApiIntroPage: React.FC<IntroProps> = ({
  project,
  service,
  spec,
  onNavigateOverview,
  onSelectTag,
  onSelectEndpoint,
  onOpenYamlStudio,
}) => {
  const schemes = Object.entries<any>(spec.securitySchemes || {});
  const logo = spec.logo && safeHttpUrl(spec.logo.url);

  return (
    <main className="main-content openapi-page openapi-intro">
      <nav className="breadcrumbs" aria-label="Breadcrumbs">
        <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
          {project.name}
        </button>
        <ChevronRight size={13} />
        <span className="current">{spec.title}</span>
      </nav>

      <div className="openapi-intro-top">
        <span className="openapi-version-badge">Version: {spec.version}</span>
        <span className="openapi-form-hint">OpenAPI {spec.openApiVersion}</span>
        <button className="btn btn-secondary btn-sm" onClick={onOpenYamlStudio} style={{ marginLeft: 'auto' }}>
          <FileCode2 size={13} />
          <span>YAML tahrirlash</span>
        </button>
      </div>

      <h1 className="openapi-title">{spec.title}</h1>
      {logo && <img className="openapi-logo" src={logo} alt={spec.logo?.altText || `${spec.title} logo`} />}

      <Md className="openapi-description markdown-body">{spec.description}</Md>

      <h2 className="openapi-h2">
        <Server size={17} /> Servers
      </h2>
      <ul className="openapi-server-list">
        {spec.servers.map((s) => (
          <li key={s.url}>
            <code>{s.url}</code>
            {s.description && <span className="openapi-form-hint"> — {s.description}</span>}
          </li>
        ))}
      </ul>

      {schemes.length > 0 && (
        <>
          <h2 className="openapi-h2">
            <Lock size={17} /> Authentication
          </h2>
          <div className="openapi-auth-list">
            {schemes.map(([name, scheme]) => (
              <div key={name} className="openapi-auth-item">
                <h3>{name}</h3>
                {scheme?.description && <Md>{scheme.description}</Md>}
                <table className="openapi-kv-table">
                  <tbody>
                    {schemeRows(scheme || {}).map(([k, v]) => (
                      <tr key={k}>
                        <th>{k}</th>
                        <td>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </>
      )}

      <h2 className="openapi-h2">Endpoints</h2>
      <div className="openapi-tag-cards">
        {spec.tags.map((tag) => (
          <div key={tag.name} className="openapi-tag-card card">
            <button type="button" className="openapi-tag-card-title" onClick={() => onSelectTag(tag.name)}>
              {tag.name}
              <span className="openapi-form-hint">{tag.endpoints.length} ta endpoint</span>
            </button>
            {tag.description && <Md className="openapi-schema-desc">{tag.description}</Md>}
            <ul className="openapi-endpoint-mini">
              {tag.endpoints.slice(0, 6).map((ep) => (
                <li key={ep.id}>
                  <button type="button" onClick={() => onSelectEndpoint(ep.id)} title={ep.summary}>
                    <MethodBadge method={ep.method} />
                    <span className="mono truncate">{ep.path}</span>
                  </button>
                </li>
              ))}
              {tag.endpoints.length > 6 && (
                <li>
                  <button type="button" className="openapi-more" onClick={() => onSelectTag(tag.name)}>
                    yana {tag.endpoints.length - 6} ta →
                  </button>
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>

      {(spec.contact || spec.termsOfService || spec.license || spec.externalDocs) && (
        <div className="openapi-info-footer">
          {spec.contact && (
            <section>
              <h3>Contact</h3>
              <div>
                {spec.contact.name && <span>{spec.contact.name}: </span>}
                {spec.contact.email && /^[^\s@<>]+@[^\s@<>]+$/.test(spec.contact.email) && (
                  <a href={`mailto:${spec.contact.email}`}>{spec.contact.email}</a>
                )}
              </div>
              {spec.contact.url && (
                <div>
                  URL: <SafeLink href={spec.contact.url}>{spec.contact.url}</SafeLink>
                </div>
              )}
            </section>
          )}
          {spec.termsOfService && (
            <section>
              <h3>Terms of Service</h3>
              <SafeLink href={spec.termsOfService}>{spec.termsOfService}</SafeLink>
            </section>
          )}
          {spec.license && (
            <section>
              <h3>License</h3>
              <SafeLink href={spec.license.url}>{spec.license.name || spec.license.url}</SafeLink>
            </section>
          )}
          {spec.externalDocs && (
            <section>
              <h3>External Docs</h3>
              <SafeLink href={spec.externalDocs.url}>{spec.externalDocs.description || spec.externalDocs.url}</SafeLink>
            </section>
          )}
        </div>
      )}
    </main>
  );
};

interface TagProps {
  project: Project;
  spec: ParsedOpenApiSpec;
  tagName: string;
  onNavigateOverview: () => void;
  onSelectIntro: () => void;
  onSelectEndpoint: (endpointId: string) => void;
}

export const ApiTagPage: React.FC<TagProps> = ({ project, spec, tagName, onNavigateOverview, onSelectIntro, onSelectEndpoint }) => {
  const tag = spec.tags.find((t) => t.name === tagName);
  if (!tag) {
    return (
      <main className="main-content">
        <div className="empty-state card">
          <h2>“{tagName}” tegi topilmadi</h2>
          <button className="btn btn-primary" onClick={onSelectIntro}>
            API kirish sahifasiga qaytish
          </button>
        </div>
      </main>
    );
  }
  return (
    <main className="main-content openapi-page">
      <nav className="breadcrumbs" aria-label="Breadcrumbs">
        <button type="button" className="breadcrumb-link" onClick={onNavigateOverview}>
          {project.name}
        </button>
        <ChevronRight size={13} />
        <button type="button" className="breadcrumb-link" onClick={onSelectIntro}>
          {spec.title}
        </button>
        <ChevronRight size={13} />
        <span className="current">{tag.name}</span>
      </nav>
      <h1 className="openapi-title">{tag.name}</h1>
      <Md className="openapi-description">{tag.description}</Md>

      <div className="openapi-endpoint-cards">
        {tag.endpoints.map((ep) => (
          <button key={ep.id} type="button" className={`openapi-endpoint-card card ${ep.deprecated ? 'deprecated' : ''}`} onClick={() => onSelectEndpoint(ep.id)}>
            <div className="openapi-endpoint-card-top">
              <MethodBadge method={ep.method} />
              <span className="openapi-endpoint-card-title">{ep.summary}</span>
              {ep.deprecated && <span className="openapi-deprecated-badge">deprecated</span>}
            </div>
            <code className="mono openapi-endpoint-card-path">{ep.path}</code>
            {ep.description && <p className="openapi-endpoint-card-desc">{ep.description.split('\n')[0].slice(0, 180)}</p>}
          </button>
        ))}
      </div>
    </main>
  );
};
