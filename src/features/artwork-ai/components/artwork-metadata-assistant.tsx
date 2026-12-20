 'use client';
import { useEffect, useRef, useState } from 'react';
import { artworkAiService, type MetadataSuggestion } from '../services/artwork-ai.service';
import { extractErrorMessage } from '@/lib/api-client';
import { useLanguage } from '@/context/language-context';

export function ArtworkMetadataAssistant({ file, onApply }: { file: File | null; onApply: (value: MetadataSuggestion) => void }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [suggestion, setSuggestion] = useState<{ file: File; value: MetadataSuggestion } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const currentFile = useRef(file);
  useEffect(() => { currentFile.current = file; return () => { controller.current?.abort(); }; }, [file]);
  return <section className="space-y-3 rounded-2xl border border-[#882221]/30 bg-[#882221]/5 p-4">
    <button type="button" disabled={!file || busy} className="rounded-xl bg-[#7A1D1C] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5E1615] disabled:cursor-not-allowed disabled:opacity-65" onClick={async () => {
      if (!file) return; setBusy(true); setError(''); controller.current?.abort(); const abort = new AbortController(); controller.current = abort;
      try { const value = await artworkAiService.suggest(file, abort.signal); if (currentFile.current === file) setSuggestion({ file, value }); }
      catch (cause) { if (!abort.signal.aborted) setError(extractErrorMessage(cause, isVie ? 'Không tạo được gợi ý. Bạn vẫn có thể nhập thủ công.' : 'Could not generate suggestions. You can still enter them manually.')); }
      finally { setBusy(false); }
    }}>{busy ? (isVie ? 'AI đang đọc ảnh…' : 'AI is reading image…') : (isVie ? '✨ Gợi ý tag & mô tả bằng AI' : '✨ Suggest tags & description with AI')}</button>
    <p className="text-xs text-[#5E5449]">{isVie ? 'Gửi ảnh đã chọn cho Gemini để gợi ý. Bạn xem và xác nhận trước khi áp dụng.' : 'Send the selected image to Gemini for suggestions. Review and confirm before applying.'}</p>
    {error && <p role="alert" className="text-sm text-[#A8321C]">{error}</p>}
    {suggestion?.file === file && suggestion && <div className="space-y-2 text-sm text-[#5E5449]"><p className="font-semibold text-[#241F1A]">{suggestion.value.title}</p><p>{suggestion.value.description}</p><p>{suggestion.value.tags.map(t => `#${t}`).join(' · ')}</p><p className="text-xs text-[#7A1D1C]">{isVie ? 'Danh mục đề xuất:' : 'Suggested category:'} <strong>{suggestion.value.categoryName || suggestion.value.style}</strong></p><button type="button" className="rounded-xl border border-[#7A1D1C]/60 bg-[#7A1D1C]/10 px-4 py-2 font-medium text-[#7A1D1C] transition hover:bg-[#7A1D1C]/15" onClick={() => { onApply(suggestion.value); setSuggestion(null); }}>{isVie ? 'Áp dụng vào biểu mẫu' : 'Apply to form'}</button></div>}
  </section>;
}
