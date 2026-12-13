import type { ScriptSource } from '../types';

/** 출처 표시 (공공누리 출처표시 조건) */
export function SourceLine({ source }: { source: ScriptSource }) {
  return (
    <p class="source muted small">
      출처: {source.name}
      {source.title && <> 「{source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}」</>}
      {!source.title && source.url && <> (<a href={source.url} target="_blank" rel="noopener noreferrer">원문</a>)</>}
      {source.date && <> · {source.date}</>}
      {source.license && <> · {source.license}</>}
      {source.note && <><br />{source.note}</>}
    </p>
  );
}
