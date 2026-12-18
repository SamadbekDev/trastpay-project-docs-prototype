import React, { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronRight, Maximize2, Minus, Plus, X } from 'lucide-react';

/**
 * ```mermaid code blocks in Markdown docs — same UX as the Docusaurus Mermaid wrapper
 * in trastpay-project-docs: collapsed preview, expand, fullscreen with zoom & pan.
 */

type MermaidApi = typeof import('mermaid').default;
let mermaidPromise: Promise<MermaidApi> | null = null;
let initializedTheme: string | null = null;

function loadMermaid(theme: 'dark' | 'default'): Promise<MermaidApi> {
  if (!mermaidPromise) mermaidPromise = import('mermaid').then((m) => m.default);
  return mermaidPromise.then((mermaid) => {
    if (initializedTheme !== theme) {
      // securityLevel "strict" encodes HTML in labels and disables click handlers.
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme });
      initializedTheme = theme;
    }
    return mermaid;
  });
}

function currentTheme(): 'dark' | 'default' {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'default';
}

/** Re-render when the app theme toggles. */
function useThemeAttr(): 'dark' | 'default' {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {
    const obs = new MutationObserver(() => setTheme(currentTheme()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return theme;
}

export function extractMermaidTitle(value: string): string {
  const firstLine = value.trim().split('\n')[0] || '';
  const titleMatch = firstLine.match(/%%\s*(?:title:\s*)?(.+?)\s*%%/);
  if (titleMatch) return titleMatch[1].trim();
  const checks: [RegExp, string][] = [
    [/^\s*(flowchart|graph)\b/m, 'Flow Diagram'],
    [/^\s*sequenceDiagram\b/m, 'Sequence Diagram'],
    [/^\s*classDiagram\b/m, 'Class Diagram'],
    [/^\s*erDiagram\b/m, 'ER Diagram'],
    [/^\s*gantt\b/m, 'Gantt Chart'],
    [/^\s*pie\b/m, 'Pie Chart'],
    [/^\s*stateDiagram/m, 'State Diagram'],
  ];
  return checks.find(([re]) => re.test(value))?.[1] || 'Diagram';
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 20;
const ZOOM_STEP = 0.25;

export const MermaidBlock: React.FC<{ code: string }> = ({ code }) => {
  const theme = useThemeAttr();
  const reactId = useId();
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);

  const title = extractMermaidTitle(code);

  useEffect(() => {
    let cancelled = false;
    const id = `mmd-${reactId.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now().toString(36)}`;
    loadMermaid(theme)
      .then((mermaid) => mermaid.render(id, code))
      .then(({ svg: out }) => {
        if (!cancelled) {
          setSvg(out);
          setError(null);
        }
      })
      .catch((err) => {
        // mermaid leaves an error element behind in <body> on failure
        document.getElementById(`d${id}`)?.remove();
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [code, theme, reactId]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeFullscreen();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const openFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoom(1);
    setPos({ x: 0, y: 0 });
    setFullscreen(true);
  };
  const closeFullscreen = () => {
    setFullscreen(false);
    setZoom(1);
    setPos({ x: 0, y: 0 });
  };
  const clampZoom = (z: number) => Math.min(Math.max(z, MIN_ZOOM), MAX_ZOOM);

  // Ctrl/Cmd + wheel zoom. Needs a non-passive listener, otherwise the browser zooms the whole page.
  const [wheelTarget, setWheelTarget] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!wheelTarget) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom((z) => clampZoom(z + (e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP)));
    };
    wheelTarget.addEventListener('wheel', onWheel, { passive: false });
    return () => wheelTarget.removeEventListener('wheel', onWheel);
  }, [wheelTarget]);

  if (error) {
    return (
      <div className="mermaid-block">
        <div className="mermaid-block-header">
          <span className="mermaid-block-title">{title}</span>
          <span className="mermaid-block-actions">Mermaid sintaksis xatosi</span>
        </div>
        <div className="mermaid-block-error">{error}</div>
        <pre className="mono" style={{ margin: 0, padding: 12, fontSize: 12 }}>
          {code}
        </pre>
      </div>
    );
  }

  const svgNode = <div dangerouslySetInnerHTML={{ __html: svg }} />;

  return (
    <>
      <div className="mermaid-block">
        <div className="mermaid-block-header" onClick={() => setExpanded((v) => !v)}>
          <span className="mermaid-block-title">
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {title}
          </span>
          <span className="mermaid-block-actions">
            {expanded && (
              <button type="button" className="icon-btn" onClick={openFullscreen} title="To‘liq ekranda ko‘rish">
                <Maximize2 size={14} />
              </button>
            )}
            <span>{expanded ? 'Yig‘ish uchun bosing' : 'Ochish uchun bosing'}</span>
          </span>
        </div>
        {!svg ? (
          <div className="mermaid-block-body" style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
            Diagramma chizilmoqda...
          </div>
        ) : expanded ? (
          <div className="mermaid-block-body">{svgNode}</div>
        ) : (
          <div className="mermaid-block-body mermaid-block-preview" onClick={() => setExpanded(true)}>
            {svgNode}
          </div>
        )}
      </div>

      {fullscreen && (
        <div className="mermaid-modal" onClick={closeFullscreen}>
          <div className="mermaid-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="mermaid-modal-header">
              <h3>{title}</h3>
              <div className="mermaid-zoom-controls">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
                  disabled={zoom <= MIN_ZOOM}
                  title="Kichiklashtirish"
                >
                  <Minus size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm mono"
                  onClick={() => {
                    setZoom(1);
                    setPos({ x: 0, y: 0 });
                  }}
                  title="Asl o‘lcham"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
                  disabled={zoom >= MAX_ZOOM}
                  title="Kattalashtirish"
                >
                  <Plus size={13} />
                </button>
              </div>
              <button type="button" className="icon-btn" onClick={closeFullscreen} aria-label="Yopish">
                <X size={16} />
              </button>
            </div>
            <div
              className="mermaid-modal-body"
              ref={setWheelTarget}
              onMouseDown={(e) => zoom > 1 && setDrag({ x: e.clientX - pos.x, y: e.clientY - pos.y })}
              onMouseMove={(e) => drag && setPos({ x: e.clientX - drag.x, y: e.clientY - drag.y })}
              onMouseUp={() => setDrag(null)}
              onMouseLeave={() => setDrag(null)}
              style={{ cursor: zoom > 1 ? (drag ? 'grabbing' : 'grab') : 'default' }}
            >
              <div
                className="mermaid-zoom-container"
                style={{ transform: `scale(${zoom}) translate(${pos.x / zoom}px, ${pos.y / zoom}px)` }}
              >
                {svgNode}
              </div>
            </div>
            <div className="mermaid-modal-footer">
              <span>Ctrl/Cmd + g‘ildirak — zoom · Kattalashtirilganda sudrab siljitish · Esc — yopish</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
