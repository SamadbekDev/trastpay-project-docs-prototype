import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { CIRCULAR, REF_NAME, schemaTypeLabel } from '../../utils/openApiParser';
import { DefaultAndExample, EnumTable, Md, PossibleValues, Tabs } from './apiUtils';

/**
 * Recursive schema viewer in the style of docusaurus-openapi-docs:
 * properties with type / required, "Array [ … ]" markers, collapsible nested objects,
 * oneOf / anyOf variant tabs, circular refs shown as `circular(Name)`.
 */

export type SchemaMode = 'request' | 'response';

const MAX_DEPTH = 12;

function mergeAllOf(schema: any): any {
  if (!schema?.allOf || !Array.isArray(schema.allOf)) return schema;
  const merged: any = { ...schema, properties: { ...(schema.properties || {}) }, required: [...(schema.required || [])] };
  delete merged.allOf;
  for (const part of schema.allOf) {
    const p = mergeAllOf(part);
    if (!p || typeof p !== 'object') continue;
    if (p.properties) Object.assign(merged.properties, p.properties);
    if (Array.isArray(p.required)) merged.required.push(...p.required);
    if (!merged.type && p.type) merged.type = p.type;
    if (!merged.description && p.description) merged.description = p.description;
    if (p.oneOf && !merged.oneOf) merged.oneOf = p.oneOf;
    if (p.anyOf && !merged.anyOf) merged.anyOf = p.anyOf;
  }
  if (!merged[REF_NAME] && schema.allOf.length === 1 && schema.allOf[0]?.[REF_NAME]) merged[REF_NAME] = schema.allOf[0][REF_NAME];
  return merged;
}

const isObjectLike = (s: any) =>
  !!s && !s[CIRCULAR] && (s.type === 'object' || s.properties || s.allOf || s.oneOf || s.anyOf || (s.additionalProperties && typeof s.additionalProperties === 'object'));

const isArrayLike = (s: any) => !!s && (s.type === 'array' || (!s.type && s.items));

/** Does this schema have children worth a collapsible block? */
function hasChildren(s: any): boolean {
  if (!s || s[CIRCULAR]) return false;
  if (isArrayLike(s)) return hasChildren(s.items) || isArrayLike(s.items);
  const m = mergeAllOf(s);
  return !!(
    (m.properties && Object.keys(m.properties).length) ||
    m.oneOf ||
    m.anyOf ||
    (m.additionalProperties && typeof m.additionalProperties === 'object')
  );
}

const Badges: React.FC<{ schema: any; required?: boolean }> = ({ schema, required }) => (
  <>
    {required && <span className="openapi-required">required</span>}
    {schema?.deprecated && <span className="openapi-deprecated-badge">deprecated</span>}
    {schema?.nullable && <span className="openapi-flag">nullable</span>}
    {schema?.readOnly && <span className="openapi-flag">read-only</span>}
    {schema?.writeOnly && <span className="openapi-flag">write-only</span>}
  </>
);

const Details: React.FC<{ schema: any; showDescription?: boolean }> = ({ schema, showDescription = true }) => (
  <>
    <PossibleValues schema={schema} />
    {showDescription && schema?.description && <Md className="openapi-schema-desc">{schema.description}</Md>}
    <EnumTable schema={schema} />
    <DefaultAndExample schema={schema} />
  </>
);

/** One property row; nested objects/arrays become collapsible. */
const PropertyRow: React.FC<{
  name: string;
  schema: any;
  required: boolean;
  depth: number;
  mode: SchemaMode;
}> = ({ name, schema, required, depth, mode }) => {
  const [open, setOpen] = useState(depth < 1);
  const nested = depth < MAX_DEPTH && hasChildren(schema);
  const type = schemaTypeLabel(schema);

  const header = (
    <span className="openapi-prop-head">
      <strong className="openapi-prop-name mono">{name}</strong>
      <span className="openapi-prop-type mono">{type}</span>
      <Badges schema={schema} required={required} />
    </span>
  );

  if (!nested) {
    return (
      <li className="openapi-prop">
        {header}
        <Details schema={isArrayLike(schema) ? { ...schema.items, ...schema, enum: schema.enum ?? schema.items?.enum } : schema} />
      </li>
    );
  }

  return (
    <li className="openapi-prop openapi-prop-nested">
      <button type="button" className="openapi-prop-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <ChevronRight size={14} className={`openapi-chevron ${open ? 'open' : ''}`} />
        {header}
      </button>
      {schema.description && <Md className="openapi-schema-desc">{schema.description}</Md>}
      {open && (
        <div className="openapi-nested">
          <SchemaBody schema={schema} depth={depth + 1} mode={mode} skipDescription />
        </div>
      )}
    </li>
  );
};

/** Properties list of an object schema. */
const ObjectProps: React.FC<{ schema: any; depth: number; mode: SchemaMode }> = ({ schema, depth, mode }) => {
  const required: string[] = Array.isArray(schema.required) ? schema.required : [];
  const entries = Object.entries<any>(schema.properties || {}).filter(([, p]) =>
    mode === 'request' ? !p?.readOnly : !p?.writeOnly
  );
  const additional = schema.additionalProperties;

  return (
    <ul className="openapi-props">
      {entries.map(([name, prop]) => (
        <PropertyRow key={name} name={name} schema={prop} required={required.includes(name)} depth={depth} mode={mode} />
      ))}
      {additional && typeof additional === 'object' && (
        <PropertyRow name="property name*" schema={additional} required={false} depth={depth} mode={mode} />
      )}
      {additional === true && entries.length === 0 && (
        <li className="openapi-prop">
          <span className="openapi-prop-head">
            <strong className="openapi-prop-name mono">property name*</strong>
            <span className="openapi-prop-type mono">any</span>
          </span>
        </li>
      )}
    </ul>
  );
};

const variantLabel = (s: any, i: number) => s?.title || s?.[REF_NAME] || (s?.type && s.type !== 'object' ? schemaTypeLabel(s) : `MOD${i + 1}`);

const Variants: React.FC<{ kind: 'oneOf' | 'anyOf'; variants: any[]; depth: number; mode: SchemaMode }> = ({
  kind,
  variants,
  depth,
  mode,
}) => {
  const [active, setActive] = useState('0');
  const current = variants[Number(active)] || variants[0];
  return (
    <div className="openapi-variants">
      <span className="openapi-variants-label">{kind}</span>
      <Tabs
        variant="underline"
        value={active}
        onChange={setActive}
        items={variants.map((v, i) => ({ id: String(i), label: variantLabel(v, i) }))}
      />
      <div className="openapi-nested">
        <SchemaBody schema={current} depth={depth + 1} mode={mode} />
      </div>
    </div>
  );
};

/** Body of a schema (object properties, array items, variants, or a primitive). */
const SchemaBody: React.FC<{ schema: any; depth: number; mode: SchemaMode; skipDescription?: boolean }> = ({
  schema: raw,
  depth,
  mode,
  skipDescription,
}) => {
  if (!raw) return null;
  if (raw[CIRCULAR]) {
    return <div className="openapi-schema-meta mono">circular({raw[CIRCULAR]})</div>;
  }
  if (depth > MAX_DEPTH) return <div className="openapi-schema-meta">…</div>;

  if (isArrayLike(raw)) {
    return (
      <div className="openapi-array">
        {!skipDescription && raw.description && <Md className="openapi-schema-desc">{raw.description}</Md>}
        <PossibleValues schema={{ minItems: raw.minItems, maxItems: raw.maxItems, uniqueItems: raw.uniqueItems }} />
        <div className="openapi-array-marker">Array [</div>
        <div className="openapi-array-body">
          {hasChildren(raw.items) || isArrayLike(raw.items) ? (
            <SchemaBody schema={raw.items} depth={depth + 1} mode={mode} />
          ) : (
            <ul className="openapi-props">
              <li className="openapi-prop">
                <span className="openapi-prop-head">
                  <span className="openapi-prop-type mono">{schemaTypeLabel(raw.items || {})}</span>
                </span>
                <Details schema={raw.items || {}} />
              </li>
            </ul>
          )}
        </div>
        <div className="openapi-array-marker">]</div>
      </div>
    );
  }

  const schema = mergeAllOf(raw);

  if (isObjectLike(schema)) {
    return (
      <>
        {!skipDescription && schema.description && <Md className="openapi-schema-desc">{schema.description}</Md>}
        {schema.properties && <ObjectProps schema={schema} depth={depth} mode={mode} />}
        {!schema.properties && schema.additionalProperties && <ObjectProps schema={schema} depth={depth} mode={mode} />}
        {Array.isArray(schema.oneOf) && <Variants kind="oneOf" variants={schema.oneOf} depth={depth} mode={mode} />}
        {Array.isArray(schema.anyOf) && <Variants kind="anyOf" variants={schema.anyOf} depth={depth} mode={mode} />}
      </>
    );
  }

  return (
    <ul className="openapi-props">
      <li className="openapi-prop">
        <span className="openapi-prop-head">
          <span className="openapi-prop-type mono">{schemaTypeLabel(schema)}</span>
          <Badges schema={schema} />
        </span>
        <Details schema={schema} showDescription={!skipDescription} />
      </li>
    </ul>
  );
};

/** Top-level block: "Schema" title line + body. */
export const SchemaTree: React.FC<{
  schema: any;
  mode: SchemaMode;
  title?: React.ReactNode;
  required?: boolean;
}> = ({ schema, mode, title, required }) => {
  if (!schema) {
    return <div className="openapi-empty-schema">Schema ko‘rsatilmagan</div>;
  }
  return (
    <div className="openapi-schema">
      <div className="openapi-schema-title">
        <strong>{title ?? 'Schema'}</strong>
        <span className="openapi-prop-type mono">{schemaTypeLabel(schema)}</span>
        {required && <span className="openapi-required">required</span>}
      </div>
      <SchemaBody schema={schema} depth={0} mode={mode} />
    </div>
  );
};
