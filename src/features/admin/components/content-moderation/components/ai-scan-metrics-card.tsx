'use client';
import type { ArtworkInspectionDetailDto } from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';

export function AiScanMetricsCard({ artwork }: { artwork: ArtworkInspectionDetailDto }) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const rows = [
    [isVie ? 'Nội dung an toàn' : 'Safe Content', artwork.safeScore],
    [isVie ? 'Nội dung người lớn' : 'Adult Content', artwork.adultScore],
    [isVie ? 'Bạo lực' : 'Violence', artwork.violenceScore],
  ] as const;
  return (
    <section className="box space-y-2 text-sm" style={{ color: 'var(--muted)' }}>
      <h4 style={{ margin: 0, marginBottom: 6 }}>{isVie ? 'Chỉ số kiểm duyệt nội dung' : 'Content Moderation Scores'}</h4>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between">
          <span>{label}</span>
          <b style={{ color: 'var(--ink)' }}>
            {value == null ? (isVie ? 'Chưa có kết quả' : 'No result yet') : `${(value * 100).toFixed(1)}%`}
          </b>
        </div>
      ))}
      <p className="muted" style={{ fontSize: 12, margin: 0, paddingTop: 4 }}>
        {isVie
          ? 'Các chỉ số nội dung tách biệt với phát hiện ảnh AI.'
          : 'Content moderation scores separate from AI image detection.'}
      </p>
    </section>
  );
}
