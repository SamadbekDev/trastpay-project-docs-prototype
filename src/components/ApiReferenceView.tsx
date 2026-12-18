import React from 'react';
import { FileCode2 } from 'lucide-react';
import { Microservice, ParsedEndpoint, ParsedOpenApiSpec, Project } from '../types/docs';
import { ApiEndpointPage } from './api/ApiEndpointPage';
import { ApiIntroPage, ApiTagPage } from './api/ApiIntroPage';

/**
 * API Reference in the style of docusaurus-openapi-docs:
 *  - no endpoint selected  -> intro page (info, servers, authentication, tags)
 *  - tag selected          -> tag page with endpoint cards
 *  - endpoint selected     -> endpoint page (Request / Responses + Try it panel)
 */
interface ApiReferenceViewProps {
  project: Project;
  service: Microservice;
  parsedSpec: ParsedOpenApiSpec | null;
  parseError: string | null;
  selectedEndpoint: ParsedEndpoint | null;
  selectedTag: string | null;
  onOpenYamlStudio: () => void;
  onNavigateOverview: () => void;
  onSelectEndpoint: (endpointId: string) => void;
  onSelectTag: (tag: string) => void;
  onSelectIntro: () => void;
}

export const ApiReferenceView: React.FC<ApiReferenceViewProps> = ({
  project,
  service,
  parsedSpec,
  parseError,
  selectedEndpoint,
  selectedTag,
  onOpenYamlStudio,
  onNavigateOverview,
  onSelectEndpoint,
  onSelectTag,
  onSelectIntro,
}) => {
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

  if (selectedEndpoint) {
    return (
      <ApiEndpointPage
        key={selectedEndpoint.id}
        project={project}
        service={service}
        spec={parsedSpec}
        endpoint={selectedEndpoint}
        onNavigateOverview={onNavigateOverview}
        onSelectIntro={onSelectIntro}
        onSelectTag={onSelectTag}
        onSelectEndpoint={onSelectEndpoint}
      />
    );
  }

  if (selectedTag) {
    return (
      <ApiTagPage
        project={project}
        spec={parsedSpec}
        tagName={selectedTag}
        onNavigateOverview={onNavigateOverview}
        onSelectIntro={onSelectIntro}
        onSelectEndpoint={onSelectEndpoint}
      />
    );
  }

  return (
    <ApiIntroPage
      project={project}
      service={service}
      spec={parsedSpec}
      onNavigateOverview={onNavigateOverview}
      onSelectTag={onSelectTag}
      onSelectEndpoint={onSelectEndpoint}
      onOpenYamlStudio={onOpenYamlStudio}
    />
  );
};
