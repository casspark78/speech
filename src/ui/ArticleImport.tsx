import { useMemo, useState } from 'preact/hooks';
import { cleanArticle } from '../text/article';
import { tokenizeScript } from '../text/normalize';
import type { Script } from '../types';

const minutes = (syl: number) => Math.max(0.1, Math.round((syl / 310) * 10) / 10);

/** 기사 붙여넣기: 정리 결과를 미리 보고 저장한다 */
export function ArticleImport({ onSave, onCancel }: { onSave: (s: Script) => void; onCancel: () => void }) {
  const [raw, setRaw] = useState('');
  const [title, setTitle] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [trim, setTrim] = useState(true);

  const cleaned = useMemo(() => (raw.trim() ? cleanArticle(raw, trim ? 1500 : Number.MAX_SAFE_INTEGER) : null), [raw, trim]);
  const lenient = useMemo(() => {
    if (!cleaned) return [];
    const t = tokenizeScript(cleaned.paragraphs.join(' '));
    return t.words.filter((_, i) => t.lenient[i]);
  }, [cleaned]);

  const save = () => {
    if (!cleaned || cleaned.paragraphs.length === 0) return;
    const fallback = cleaned.paragraphs[0].slice(0, 24) + (cleaned.paragraphs[0].length > 24 ? '…' : '');
    onSave({
      id: `custom-${Date.now()}`,
      title: title.trim() || fallback,
      paragraphs: cleaned.paragraphs,
      custom: true,
      createdAt: new Date().toISOString(),
      source: sourceName.trim() || sourceUrl.trim()
        ? { name: sourceName.trim() || '직접 입력', url: sourceUrl.trim() || undefined }
        : undefined,
    });
  };

  return (
    <div class="import">
      <p class="muted small">
        그날 읽은 기사 본문을 복사해 붙여 넣으세요. 기자 이름·이메일, 사진 설명, 저작권 문구, 관련 기사 링크는 자동으로 지웁니다.
        붙여넣은 글은 이 기기에만 저장되며, 개인 연습용으로만 쓰세요.
      </p>
      <textarea rows={8} placeholder="기사 본문 붙여넣기" value={raw} onInput={(e) => setRaw((e.target as HTMLTextAreaElement).value)} />
      <label class="check">
        <input type="checkbox" checked={trim} onChange={(e) => setTrim((e.target as HTMLInputElement).checked)} />
        <span>약 5분(1,500음절) 분량으로 자르기</span>
      </label>
      <div class="fields">
        <input placeholder="제목 (비우면 첫 문장)" value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} />
        <input placeholder="출처 (예: ○○일보)" value={sourceName} onInput={(e) => setSourceName((e.target as HTMLInputElement).value)} />
        <input placeholder="기사 주소 (선택)" type="url" value={sourceUrl} onInput={(e) => setSourceUrl((e.target as HTMLInputElement).value)} />
      </div>

      {cleaned && (
        <div class="preview">
          <p>
            <b>{cleaned.paragraphs.length}문단 · {cleaned.syllables.toLocaleString()}음절 · 약 {minutes(cleaned.syllables)}분</b>
            {cleaned.truncated && <span class="muted"> (뒷부분을 잘랐습니다)</span>}
          </p>
          {lenient.length > 0 && (
            <p class="muted small">
              숫자·영문 어절 {lenient.length}개({lenient.slice(0, 5).join(', ')}{lenient.length > 5 ? ' 등' : ''})는 음성 인식 표기가 달라질 수 있어 딕션 채점에서 뺍니다.
            </p>
          )}
          <div class="preview-text">{cleaned.paragraphs.map((p) => <p>{p}</p>)}</div>
          {cleaned.removed.length > 0 && (
            <details>
              <summary>지운 줄 {cleaned.removed.length}개 보기</summary>
              <ul class="removed">{cleaned.removed.map((r) => <li>{r}</li>)}</ul>
            </details>
          )}
        </div>
      )}

      <div class="row">
        <button class="primary" disabled={!cleaned || cleaned.paragraphs.length === 0} onClick={save}>저장하고 사용</button>
        <button class="ghost" onClick={onCancel}>취소</button>
      </div>
    </div>
  );
}
