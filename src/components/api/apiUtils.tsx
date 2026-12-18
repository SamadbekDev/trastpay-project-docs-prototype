import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { safeHttpUrl } from '../../utils/text';

/** Markdown for descriptions coming from the spec (raw HTML is not rendered). */
export const Md: React.FC<{ children?: string; className?: string }> = ({ children, className }) => {
  if (!children) return null;
  return (
    <div className={`openapi-md ${className || ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: c }) => {
            const safe = safeHttpUrl(href);
            return safe ? (
              <a href={safe} target="_blank" rel="noopener noreferrer">
                {c}
              </a>
            ) : (
              <span>{c}</span>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
};

export const MethodBadge: React.FC<{ method: string; size?: 'sm' | 'lg' }> = ({ method, size }) => (
  <span className={`method-badge ${size === 'lg' ? 'lg' : ''} method-${method.toUpperCase()}`}>{method.toUpperCase()}</span>
);

/** Inline code list: [`a`, `b`] */
const codeList = (values: unknown[]) => (
  <>
    [
    {values.map((v, i) => (
      <React.Fragment key={i}>
        {i > 0 && ', '}
        <code>{String(v)}</code>
      </React.Fragment>
    ))}
    ]
  </>
);

/** "Possible values" line like docusaurus-openapi: enum, length, range, items, pattern. */
export function constraintParts(schema: any): React.ReactNode[] {
  if (!schema || typeof schema !== 'object') return [];
  const s = schema.type === 'array' && schema.items && !schema.minItems && !schema.maxItems ? { ...schema.items, ...schema } : schema;
  const parts: React.ReactNode[] = [];
  const enumValues = Array.isArray(schema.enum) ? schema.enum : Array.isArray(schema.items?.enum) ? schema.items.enum : null;
  if (enumValues) parts.push(codeList(enumValues));

  if (s.minLength === 1 && s.maxLength === undefined) parts.push(<code>non-empty</code>);
  else {
    if (typeof s.minLength === 'number') parts.push(<code>{`>= ${s.minLength} characters`}</code>);
    if (typeof s.maxLength === 'number') parts.push(<code>{`<= ${s.maxLength} characters`}</code>);
  }
  if (typeof s.minimum === 'number') parts.push(<code>{`${s.exclusiveMinimum === true ? '>' : '>='} ${s.minimum}`}</code>);
  if (typeof s.exclusiveMinimum === 'number') parts.push(<code>{`> ${s.exclusiveMinimum}`}</code>);
  if (typeof s.maximum === 'number') parts.push(<code>{`${s.exclusiveMaximum === true ? '<' : '<='} ${s.maximum}`}</code>);
  if (typeof s.exclusiveMaximum === 'number') parts.push(<code>{`< ${s.exclusiveMaximum}`}</code>);
  if (typeof schema.minItems === 'number') parts.push(<code>{`>= ${schema.minItems}`}</code>);
  if (typeof schema.maxItems === 'number') parts.push(<code>{`<= ${schema.maxItems}`}</code>);
  if (schema.uniqueItems) parts.push(<code>unique items</code>);
  if (typeof s.multipleOf === 'number') parts.push(<code>{`multiple of ${s.multipleOf}`}</code>);
  if (typeof s.pattern === 'string')
    parts.push(
      <>
        Value must match regular expression <code>{s.pattern}</code>
      </>
    );
  return parts;
}

export const PossibleValues: React.FC<{ schema: any }> = ({ schema }) => {
  const parts = constraintParts(schema);
  if (!parts.length) return null;
  return (
    <div className="openapi-schema-meta">
      <strong>Possible values:</strong>{' '}
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          {i > 0 && ', '}
          {p}
        </React.Fragment>
      ))}
    </div>
  );
};

const fmt = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

export const DefaultAndExample: React.FC<{ schema: any; example?: unknown; defaultValue?: unknown }> = ({
  schema,
  example,
  defaultValue,
}) => {
  const def = defaultValue ?? schema?.default;
  const ex = example ?? schema?.example;
  return (
    <>
      {def !== undefined && (
        <div className="openapi-schema-meta">
          <strong>Default value:</strong> <code>{fmt(def)}</code>
        </div>
      )}
      {ex !== undefined && typeof ex !== 'object' && (
        <div className="openapi-schema-meta">
          <strong>Example:</strong> <code>{fmt(ex)}</code>
        </div>
      )}
    </>
  );
};

/** Enum table with descriptions (x-enumDescriptions / x-enum-descriptions / x-enum-varnames). */
export const EnumTable: React.FC<{ schema: any }> = ({ schema }) => {
  const src = schema?.enum ? schema : schema?.items?.enum ? schema.items : null;
  if (!src) return null;
  const desc: Record<string, string> | string[] | undefined = src['x-enumDescriptions'] || src['x-enum-descriptions'];
  if (!desc) return null;
  const values: unknown[] = src.enum;
  const lookup = (v: unknown, i: number) => (Array.isArray(desc) ? desc[i] : desc[String(v)]);
  return (
    <table className="openapi-enum-table">
      <thead>
        <tr>
          <th>Enum Value</th>
          <th>Description</th>
        </tr>
      </thead>
      <tbody>
        {values.map((v, i) => (
          <tr key={String(v)}>
            <td>
              <code>{String(v)}</code>
            </td>
            <td>
              <Md>{lookup(v, i) || ''}</Md>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export function statusClass(code: string): string {
  if (code.startsWith('2')) return 'status-2xx';
  if (code.startsWith('3')) return 'status-3xx';
  if (code.startsWith('4')) return 'status-4xx';
  if (code.startsWith('5')) return 'status-5xx';
  return 'status-default';
}

/** Simple tab strip used for status codes, content types and Schema/Example. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  variant = 'pill',
  label,
}: {
  items: { id: T; label: React.ReactNode; className?: string }[];
  value: T;
  onChange: (id: T) => void;
  variant?: 'pill' | 'underline' | 'status';
  label?: string;
}) {
  return (
    <div className={`openapi-tabs openapi-tabs-${variant}`} role="tablist" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          className={`openapi-tab ${value === it.id ? 'active' : ''} ${it.className || ''}`}
          onClick={() => onChange(it.id)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
