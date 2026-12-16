'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Pencil,
  Plus,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatUniformDate } from '@/lib/date-utils';
import { getApiErrorMessage } from '@/lib/api-error';
import { creatorProfileService } from '../services/creator-profile.service';
import type { CreatorAssetDto } from '../types/creator-profile.types';
import { assetDetails, assetMessage, assetSchema, type AssetDraft } from '../utils/creator-assets';
import { SkeletonCardGrid } from '@/components/feedback/skeleton';

const types = [
  ['Pose', 'Pose mẫu'],
  ['Palette', 'Bảng màu'],
  ['Preset', 'Presets'],
  ['Ref', 'Tài liệu tham khảo'],
] as const;

function AssetPreview({ asset }: { asset: CreatorAssetDto }) {
  const { colors, notes } = assetDetails(asset);
  if (asset.assetType === 'Palette') {
    return (
      <div className="pal">
        {colors.length ? (
          colors.map((color, i) => (
            <button
              type="button"
              key={`${color}-${i}`}
              style={{
                backgroundColor: color,
                border: 0,
                cursor: 'pointer',
                padding: 0,
              }}
              title={`Sao chép ${color}`}
              aria-label={`Sao chép ${color}`}
              onClick={() => void copyText(color)}
            />
          ))
        ) : (
          <span style={{ margin: 'auto', fontSize: '12px', color: 'var(--muted)' }}>
            Chưa có màu — chọn sửa để bổ sung
          </span>
        )}
      </div>
    );
  }
  if (asset.assetUrl) {
    const url = asset.assetUrl;
    const isPdf = /\.pdf(\?|$)/i.test(url);
    const isImg =
      !isPdf &&
      (/\.(png|jpe?g|webp|gif|avif|bmp)(\?|$)/i.test(url) ||
        url.includes('res.cloudinary.com') ||
        url.includes('commissions/references'));
    if (isImg) {
      return (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            position: 'relative',
            display: 'block',
            height: '132px',
            borderRadius: '10px',
            overflow: 'hidden',
            background: 'var(--bg-muted)',
            border: '1px solid var(--line-soft)',
          }}
        >
          <Image src={url} alt={asset.name} fill unoptimized className="object-contain" />
        </a>
      );
    }
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          height: '132px',
          borderRadius: '10px',
          background: 'var(--bg-muted)',
          border: '1px solid var(--line-soft)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          padding: '12px',
          textAlign: 'center',
          fontSize: '12px',
          color: 'var(--muted)',
        }}
      >
        {isPdf ? <FileText size={24} style={{ color: 'var(--accent)' }} /> : <ExternalLink size={24} style={{ color: 'var(--accent)' }} />}
        <b style={{ color: 'var(--ink)' }}>
          {isPdf
            ? 'Tài liệu PDF'
            : url.includes('drive.google.com')
              ? 'Google Drive'
              : url.includes('pinterest.com')
                ? 'Pinterest'
                : 'Liên kết ngoài'}
        </b>
        <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '11px' }}>
          {url.replace(/^https?:\/\/(www\.)?/, '')}
        </span>
      </a>
    );
  }
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        minHeight: '88px',
        padding: '12px',
        borderRadius: '10px',
        background: 'var(--bg-muted)',
        border: '1px solid var(--line-soft)',
      }}
    >
      {asset.assetType === 'Preset' && (
        <span className="chipico" style={{ width: '36px', height: '36px' }}>
          <Sliders size={16} />
        </span>
      )}
      <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5 }}>
        {notes || 'Chưa có nội dung — chọn sửa để bổ sung'}
      </p>
    </div>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Đã sao chép.');
  } catch {
    toast.error('Không thể truy cập clipboard. Bạn có thể chọn và sao chép nội dung trực tiếp.');
  }
}

function AssetEditor({
  asset,
  type,
  onClose,
  onSaved,
}: {
  asset: CreatorAssetDto | null;
  type: AssetDraft['assetType'];
  onClose: () => void;
  onSaved: (asset: CreatorAssetDto) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const details = asset ? assetDetails(asset) : { colors: ['#882221', '#E5D8C2'], notes: '' };
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AssetDraft>({
    resolver: zodResolver(assetSchema),
    defaultValues: {
      assetType: type,
      name: asset?.name || '',
      assetUrl: asset?.assetUrl || '',
      notes: details.notes,
      colors: type === 'Palette' ? details.colors : [],
    },
  });
  const colors = useWatch({ control, name: 'colors' });
  const assetUrl = useWatch({ control, name: 'assetUrl' });
  const busy = uploading || isSubmitting;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const save = handleSubmit(async (value) => {
    setError('');
    try {
      const request = {
        assetType: value.assetType,
        name: value.name,
        assetUrl: value.assetUrl,
        metadataJson: JSON.stringify({
          notes: value.notes,
          ...(type === 'Palette' ? { colors: value.colors.map((c) => c.toUpperCase()) } : {}),
        }),
      };
      const result = asset
        ? await creatorProfileService.updateAsset(asset.id, request)
        : await creatorProfileService.saveAsset(request);
      onSaved(result);
      toast.success(asset ? 'Đã cập nhật tài nguyên.' : 'Đã lưu tài nguyên.');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể lưu tài nguyên.'));
    }
  });

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        if (busy) event.preventDefault();
        else onClose();
      }}
      aria-labelledby="asset-editor-title"
      className="m-auto max-h-[90vh] w-[min(94vw,620px)] overflow-y-auto rounded-[20px] border border-[#D0D5DD] bg-white p-6 text-[#101828] shadow-2xl backdrop:bg-[#101828]/45"
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
        <h2 id="asset-editor-title" style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>
          {asset ? 'Sửa' : 'Thêm'} {types.find((t) => t[0] === type)?.[1]}
        </h2>
        <button
          type="button"
          aria-label="Đóng"
          disabled={busy}
          onClick={onClose}
          className="btn sm icon"
          style={{ width: '32px', height: '32px', padding: 0, borderRadius: '8px', border: '1px solid #D0D5DD', background: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>Tên tài nguyên</label>
            <input
              {...register('name')}
              maxLength={120}
              className="inp w-full rounded-[10px] border border-[#D0D5DD] px-3 py-2 text-sm"
              autoFocus
            />
            {errors.name && (
              <p role="alert" style={{ margin: 0, fontSize: '12px', color: '#D92D20' }}>
                {errors.name.message}
              </p>
            )}
          </div>

          {type === 'Palette' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '13px', fontWeight: 600 }}>Màu sắc (2–16 màu)</label>
              {colors.map((color, index) => (
                <div key={index} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="color"
                    aria-label={`Chọn màu ${index + 1}`}
                    value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#FFFFFF'}
                    onChange={(e) => setValue(`colors.${index}`, e.target.value, { shouldValidate: true })}
                    style={{ width: '48px', height: '38px', border: '1px solid #D0D5DD', borderRadius: '8px', background: 'transparent' }}
                  />
                  <input
                    aria-label={`Mã HEX màu ${index + 1}`}
                    {...register(`colors.${index}`)}
                    maxLength={7}
                    className="inp w-full rounded-[10px] border border-[#D0D5DD] px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="button"
                    aria-label={`Xóa màu ${index + 1}`}
                    disabled={colors.length <= 2}
                    onClick={() =>
                      setValue(
                        'colors',
                        colors.filter((_, i) => i !== index),
                        { shouldValidate: true }
                      )
                    }
                    className="btn sm icon"
                    style={{ padding: '8px', border: '1px solid #D0D5DD', borderRadius: '8px', background: '#fff' }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={colors.length >= 16}
                onClick={() => setValue('colors', [...colors, '#FFFFFF'], { shouldValidate: true })}
                style={{ alignSelf: 'flex-start', background: 'none', border: 0, color: '#882221', fontWeight: 600, fontSize: '13px', cursor: 'pointer', padding: 0 }}
              >
                + Thêm màu
              </button>
              {errors.colors && (
                <p role="alert" style={{ margin: 0, fontSize: '12px', color: '#D92D20' }}>
                  {errors.colors.message || 'Kiểm tra mã màu, cần dạng #RRGGBB.'}
                </p>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600 }}>Ảnh tham chiếu</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="inp w-full rounded-[10px] border border-[#D0D5DD] px-3 py-2 text-sm"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    if (
                      !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) ||
                      file.size > 25 * 1024 * 1024
                    ) {
                      setError('Chọn ảnh PNG, JPEG, WebP hoặc GIF tối đa 25 MB.');
                      return;
                    }
                    setUploading(true);
                    setError('');
                    try {
                      setValue(
                        'assetUrl',
                        await creatorProfileService.uploadArtworkImage(file, 'Đang tải tài nguyên lên'),
                        { shouldValidate: true }
                      );
                    } catch (err) {
                      setError(getApiErrorMessage(err, 'Không thể tải ảnh.'));
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
                <span style={{ fontSize: '12px', color: '#667085' }}>
                  PNG, JPEG, WebP, GIF tối đa 25 MB.
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600 }}>Hoặc URL ảnh</label>
                <input
                  {...register('assetUrl')}
                  className="inp w-full rounded-[10px] border border-[#D0D5DD] px-3 py-2 text-sm"
                  placeholder="https://…"
                />
                {errors.assetUrl && (
                  <p role="alert" style={{ margin: 0, fontSize: '12px', color: '#D92D20' }}>
                    {errors.assetUrl.message}
                  </p>
                )}
              </div>
              {assetUrl && /^https?:\/\//.test(assetUrl) && (
                <div style={{ position: 'relative', height: '140px', borderRadius: '10px', overflow: 'hidden', background: '#F4F5F7' }}>
                  <Image src={assetUrl} alt="Ảnh tham chiếu" unoptimized fill className="object-contain" />
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600 }}>
              {type === 'Preset' ? 'Hướng dẫn / thông số preset' : 'Ghi chú'}
            </label>
            <textarea
              {...register('notes')}
              rows={4}
              maxLength={3000}
              className="inp w-full rounded-[10px] border border-[#D0D5DD] px-3 py-2 text-sm"
              placeholder={
                type === 'Preset'
                  ? 'Ví dụ: Brush opacity 40%, Multiply 25%, các bước tô bóng…'
                  : 'Mô tả cách dùng tài nguyên…'
              }
            />
            {errors.notes && (
              <p role="alert" style={{ margin: 0, fontSize: '12px', color: '#D92D20' }}>
                {errors.notes.message}
              </p>
            )}
          </div>
        </fieldset>

        {error && (
          <p role="alert" style={{ margin: 0, fontSize: '13px', color: '#D92D20' }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            style={{ padding: '8px 16px', borderRadius: '10px', border: '1px solid #D0D5DD', background: '#fff', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={busy}
            style={{ padding: '8px 18px', borderRadius: '10px', border: 0, background: '#882221', color: '#fff', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
          >
            {busy ? 'Đang lưu…' : 'Lưu tài nguyên'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function CreatorAssetLibrary({
  onSelect,
  commissionId,
}: {
  onSelect?: (body: string) => void;
  commissionId?: string | null;
}) {
  const [type, setType] = useState<AssetDraft['assetType']>('Pose');
  const [assets, setAssets] = useState<CreatorAssetDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<{ asset: CreatorAssetDto | null; type: AssetDraft['assetType'] } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    creatorProfileService
      .getAssets()
      .then((value) => {
        if (active) {
          setAssets(value);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Không thể tải thư viện.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  const matchesScope = (a: CreatorAssetDto, t: string) => {
    if (a.assetType !== t) return false;
    if (t === 'Ref' && commissionId) {
      const { commissionId: assetCommId } = assetDetails(a);
      return assetCommId?.toLowerCase() === commissionId.toLowerCase();
    }
    return true;
  };

  const visible = assets.filter((a) => matchesScope(a, type));
  const activeLabel = types.find((t) => t[0] === type)?.[1] ?? 'Tài nguyên';

  function download(asset: CreatorAssetDto) {
    const { colors, notes } = assetDetails(asset);
    const body = JSON.stringify(
      { name: asset.name, assetType: asset.assetType, assetUrl: asset.assetUrl, colors, notes },
      null,
      2
    );
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${asset.name.replace(/[^\p{L}\p{N}_-]/gu, '_') || 'asset'}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {onSelect && (
        <p style={{ margin: 0, fontSize: '13.5px', color: '#667085' }}>
          Chọn tài nguyên để chèn vào tin nhắn; bấm Gửi khi bạn sẵn sàng.
        </p>
      )}

      <div className="cpills" role="tablist" aria-label="Loại tài nguyên">
        {types.map(([value, label]) => (
          <button
            role="tab"
            aria-selected={type === value}
            key={value}
            onClick={() => {
              setType(value);
              setConfirmDelete(null);
            }}
            type="button"
            className={`cpill ${type === value ? 'on' : ''}`}
          >
            {label} ({assets.filter((a) => matchesScope(a, value)).length})
          </button>
        ))}
      </div>

      <section className={onSelect ? '' : 'card panel'}>
        <div className="sechd" style={{ marginBottom: '14px' }}>
          <b style={{ fontSize: '15px' }}>{activeLabel}</b>
          {!onSelect && (
            <button
              onClick={() => setEditor({ asset: null, type })}
              type="button"
              className="btn"
            >
              <Plus size={16} />
              Thêm {activeLabel}
            </button>
          )}
        </div>

        {loading ? (
          <div role="status" aria-busy="true">
            <span className="sr-only">Đang tải thư viện…</span>
            <SkeletonCardGrid count={6} className="xl:grid-cols-3" />
          </div>
        ) : error ? (
          <div role="alert" className="box warn">
            {error}{' '}
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setReload((n) => n + 1);
              }}
              className="lnk"
              style={{ border: 0, background: 'none', padding: 0 }}
            >
              Thử lại
            </button>
          </div>
        ) : !visible.length ? (
          <div className="empty" style={{ padding: '42px 20px' }}>
            <div className="ico">
              <ImageIcon size={22} />
            </div>
            <b>Chưa có tài nguyên trong mục này</b>
            <small>
              {onSelect
                ? 'Thêm tài nguyên trong xưởng vẽ để sử dụng lại.'
                : 'Tạo tài nguyên đầu tiên để sử dụng lại.'}
            </small>
          </div>
        ) : (
          <div
            className="asgrid"
            style={onSelect ? { gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' } : undefined}
          >
            {visible.map((asset) => {
              const details = assetDetails(asset);
              return (
                <article key={asset.id} className="asc">
                  <AssetPreview asset={asset} />
                  <b>{asset.name}</b>
                  <small>
                    {asset.assetType === 'Palette' && details.colors.length > 0
                      ? `${details.colors.length} màu · ${details.colors.join(' ')}`
                      : `Đã tạo ${formatUniformDate(asset.createdAt)}`}
                  </small>
                  {details.notes && (asset.assetType === 'Palette' || asset.assetUrl) && (
                    <small style={{ whiteSpace: 'pre-wrap' }}>{details.notes}</small>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: 'auto', paddingTop: '8px' }}>
                    {onSelect ? (
                      <button
                        type="button"
                        onClick={() => onSelect(assetMessage(asset))}
                        className="btn primary sm"
                      >
                        Chèn vào tin nhắn
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          title="Sửa tài nguyên"
                          aria-label={`Sửa ${asset.name}`}
                          onClick={() => setEditor({ asset, type })}
                          className="btn sm icon"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          title="Xuất tài nguyên JSON"
                          aria-label={`Xuất ${asset.name}`}
                          onClick={() => download(asset)}
                          className="btn sm icon"
                        >
                          <Download size={14} />
                        </button>
                        <button
                          type="button"
                          title="Xóa tài nguyên"
                          aria-label={`Xóa ${asset.name}`}
                          onClick={() => setConfirmDelete(asset.id)}
                          className="btn sm icon danger ghost"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      title="Sao chép nội dung"
                      aria-label={`Sao chép ${asset.name}`}
                      onClick={() => void copyText(assetMessage(asset))}
                      className="btn sm icon"
                    >
                      <Copy size={14} />
                    </button>
                    {asset.assetUrl && (
                      <a
                        href={asset.assetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Mở ${asset.name}`}
                        title="Mở ảnh gốc"
                        className="btn sm icon"
                      >
                        <FolderOpen size={14} />
                      </a>
                    )}
                  </div>

                  {confirmDelete === asset.id && (
                    <div className="box warn" style={{ marginTop: '8px', padding: '10px' }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 600, marginBottom: '6px' }}>
                        Xóa tài nguyên này khỏi thư viện?
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          disabled={deleting === asset.id}
                          className="btn sm danger"
                          onClick={async () => {
                            setDeleting(asset.id);
                            try {
                              await creatorProfileService.deleteAsset(asset.id);
                              setAssets((current) => current.filter((a) => a.id !== asset.id));
                              setConfirmDelete(null);
                              toast.success('Đã xóa tài nguyên.');
                            } catch (err) {
                              toast.error(getApiErrorMessage(err, 'Không thể xóa tài nguyên.'));
                            } finally {
                              setDeleting(null);
                            }
                          }}
                        >
                          {deleting === asset.id ? 'Đang xóa…' : 'Xác nhận xóa'}
                        </button>
                        <button
                          type="button"
                          disabled={deleting === asset.id}
                          className="btn sm"
                          onClick={() => setConfirmDelete(null)}
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {editor && (
        <AssetEditor
          asset={editor.asset}
          type={editor.type}
          onClose={() => setEditor(null)}
          onSaved={(saved) => {
            setAssets((current) => [saved, ...current.filter((a) => a.id !== saved.id)]);
            setEditor(null);
          }}
        />
      )}
    </div>
  );
}

export function CreatorAssetPicker({
  onSelect,
  onClose,
  commissionId,
}: {
  onSelect: (body: string) => void;
  onClose: () => void;
  commissionId?: string | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="asset-picker-title"
      className="m-auto max-h-[85vh] w-[min(95vw,850px)] overflow-y-auto rounded-[20px] border border-[#D0D5DD] bg-white p-6 text-[#101828] shadow-2xl backdrop:bg-[#101828]/45"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 id="asset-picker-title" style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>
          Thư viện tài nguyên
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thư viện"
          style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #D0D5DD', background: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
        >
          <X size={16} />
        </button>
      </div>
      <CreatorAssetLibrary onSelect={onSelect} commissionId={commissionId} />
    </dialog>
  );
}
