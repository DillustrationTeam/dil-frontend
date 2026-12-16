'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Bookmark, FolderPlus, Globe2, Heart, Lock } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/use-auth-store';
import { extractErrorMessage } from '@/lib/api-client';
import { CollectionDto, marketplaceService, MarketplaceArtwork } from '../services/marketplace.service';
import { collectionNameSchema } from './artwork-actions';

function ArtworkGrid({ items, collectionId, busyItems, onRemove }: { items: MarketplaceArtwork[]; collectionId?: string; busyItems: string[]; onRemove: (artworkId: string, collectionId?: string) => Promise<void> }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
      {items.map((artwork) => (
        <article key={artwork.id} className="overflow-hidden rounded-xl border border-[#E7E9EE] bg-white transition hover:border-[#882221]/40">
          <Link href={`/artworks/${artwork.id}`} className="block">
            <div className="relative aspect-[4/5] bg-[#F9FAFB]">
              <Image src={artwork.thumbnailUrl || artwork.imageUrl} alt={artwork.title} fill unoptimized className="object-contain" />
            </div>
          </Link>
          <div className="flex items-center justify-between gap-2 border-t border-[#E7E9EE] px-3 py-2.5">
            <Link href={`/artworks/${artwork.id}`} className="truncate text-[13px] font-semibold text-[#0B0D12] hover:text-[#882221]">
              {artwork.title}
            </Link>
            <button
              type="button"
              disabled={busyItems.includes(`${collectionId || 'like'}:${artwork.id}`)}
              onClick={() => void onRemove(artwork.id, collectionId)}
              aria-label={collectionId ? `Gỡ ${artwork.title} khỏi album` : `Bỏ yêu thích ${artwork.title}`}
              title={collectionId ? 'Gỡ khỏi album' : 'Bỏ yêu thích'}
              className="rounded-lg p-1.5 text-[#882221] hover:bg-[#F9FAFB] disabled:opacity-40"
            >
              {collectionId ? <Bookmark className="h-4 w-4 fill-current" /> : <Heart className="h-4 w-4 fill-[#d989a7] text-[#d989a7]" />}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

export function Collections({ mode = 'all', embedded = false }: { mode?: 'all' | 'saved' | 'liked'; embedded?: boolean }) {
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id);
  const [favorites, setFavorites] = useState<MarketplaceArtwork[]>([]);
  const [albums, setAlbums] = useState<CollectionDto[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [artworks, setArtworks] = useState<MarketplaceArtwork[]>([]);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [publicAlbum, setPublicAlbum] = useState(false);
  const [loading, setLoading] = useState(true);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [error, setError] = useState('');
  const [albumError, setAlbumError] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyItems, setBusyItems] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  const locks = useRef(new Set<string>());
  const generation = useRef(0);
  const currentSelected = useRef(selected);
  useEffect(() => { currentSelected.current = selected; }, [selected]);

  useEffect(() => {
    const current = ++generation.current;
    const load = async () => {
      setLoading(true); setError(''); setFavorites([]); setAlbums([]); setSelected(null); setName(''); setBusyItems([]); setCreating(false);
      locks.current.clear();
      if (!authenticated) { setLoading(false); return; }
      try {
        const [liked, collections] = await Promise.all([marketplaceService.getMyFavorites(), marketplaceService.getMyCollections()]);
        if (generation.current === current) { setFavorites(liked); setAlbums(collections); }
      } catch (cause) {
        if (generation.current === current) setError(extractErrorMessage(cause, 'Không thể tải thư viện.'));
      } finally { if (generation.current === current) setLoading(false); }
    };
    void load();
    return () => { generation.current = current + 1; };
  }, [authenticated, userId, retry]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setArtworks([]); setAlbumError(''); setAlbumLoading(Boolean(selected));
      if (!selected || !authenticated) return;
      try {
        const items = await marketplaceService.getCollectionArtworks(selected);
        if (active) setArtworks(items);
      } catch (cause) { if (active) setAlbumError(extractErrorMessage(cause, 'Không thể tải nội dung album.')); }
      finally { if (active) setAlbumLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [selected, authenticated, userId]);

  const addAlbum = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = collectionNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0].message);
      return;
    }
    setNameError('');
    if (locks.current.has('create') || !authenticated) return;
    const current = generation.current;
    locks.current.add('create'); setCreating(true);
    try {
      const created = await marketplaceService.createCollection({ name: parsed.data, isPublic: publicAlbum });
      if (generation.current !== current) return;
      setAlbums((items) => [created, ...items]); setSelected(created.id); setName(''); setPublicAlbum(false);
      toast.success('Đã tạo album.');
    } catch (cause) { if (generation.current === current) toast.error(extractErrorMessage(cause, 'Không thể tạo album.')); }
    finally { if (generation.current === current) { locks.current.delete('create'); setCreating(false); } }
  };

  const remove = async (artworkId: string, collectionId?: string) => {
    const key = `${collectionId || 'like'}:${artworkId}`;
    if (locks.current.has(key) || !authenticated) return;
    const current = generation.current;
    locks.current.add(key); setBusyItems((items) => [...items, key]);
    try {
      if (collectionId) await marketplaceService.removeArtworkFromCollection(collectionId, artworkId);
      else await marketplaceService.setArtworkLiked(artworkId, false);
      if (generation.current !== current) return;
      if (collectionId) {
        if (currentSelected.current === collectionId) setArtworks((items) => items.filter((item) => item.id !== artworkId));
        setAlbums((items) => items.map((item) => item.id === collectionId ? { ...item, artworkCount: Math.max(0, item.artworkCount - 1) } : item));
      } else setFavorites((items) => items.filter((item) => item.id !== artworkId));
      toast.success(collectionId ? 'Đã gỡ tranh khỏi album.' : 'Đã bỏ yêu thích.');
    } catch (cause) { if (generation.current === current) toast.error(extractErrorMessage(cause, 'Không thể lưu thay đổi.')); }
    finally { if (generation.current === current) { locks.current.delete(key); setBusyItems((items) => items.filter((item) => item !== key)); } }
  };


  const album = albums.find((item) => item.id === selected);
  return (
    <div className={embedded ? 'text-[#0B0D12]' : 'min-h-screen bg-[#F9FAFB] px-4 py-10 text-[#0B0D12] sm:px-6'}>
      <div className="mx-auto max-w-6xl">
        {!embedded && (
          <div className="mb-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#882221]">Thư viện cá nhân</p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0B0D12]">Bộ sưu tập &amp; yêu thích</h1>
            <p className="mt-1.5 text-sm text-[#5C6578]">Tranh đã lưu được tổ chức trong album; tranh đã thích nằm ở danh sách riêng.</p>
          </div>
        )}
        {!authenticated ? (
          <div className="mt-6 rounded-xl border border-[#E7E9EE] bg-white p-8 text-center">
            <p className="text-sm text-[#5C6578]">Đăng nhập để xem thư viện của bạn.</p>
            <Link href="/login" className="mt-3 inline-block text-sm font-semibold text-[#882221] hover:underline">
              Đăng nhập
            </Link>
          </div>
        ) : loading ? (
          <p className="py-12 text-center text-sm text-[#5C6578]">Đang tải thư viện...</p>
        ) : error ? (
          <div role="alert" className="mt-6 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-5 text-sm text-[#B42318]">
            {error}{' '}
            <button type="button" onClick={() => setRetry((n) => n + 1)} className="font-semibold underline">
              Thử lại
            </button>
          </div>
        ) : (
          <>
            {mode !== 'liked' && (
              <section className={embedded ? '' : 'mt-6'}>
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="text-[15px] font-bold text-[#0B0D12]">Album của bạn</h2>
                  <span className="text-xs font-medium text-[#5C6578]">{albums.length} album</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                  <form
                    onSubmit={addAlbum}
                    noValidate
                    className="flex flex-col justify-between rounded-xl border border-[#E7E9EE] bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-[#882221]">
                        <FolderPlus className="h-5 w-5" />
                        <h3 className="text-[14px] font-bold text-[#0B0D12]">Tạo album mới</h3>
                      </div>
                      <input
                        aria-label="Tên album"
                        value={name}
                        maxLength={100}
                        disabled={creating}
                        onChange={(event) => {
                          setName(event.target.value);
                          if (nameError) setNameError('');
                        }}
                        placeholder="Nhập tên album..."
                        className={`mt-3 w-full rounded-lg border bg-[#F9FAFB] px-3 py-2 text-[13px] text-[#0B0D12] outline-none transition focus:bg-white ${
                          nameError ? 'border-[#D92D20] focus:border-[#D92D20]' : 'border-[#E7E9EE] focus:border-[#882221]'
                        }`}
                      />
                      {nameError && <p className="mt-1.5 text-[11.5px] font-medium text-[#B42318]">{nameError}</p>}
                      <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-[#5C6578]">
                        <input
                          checked={publicAlbum}
                          disabled={creating}
                          onChange={(event) => setPublicAlbum(event.target.checked)}
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded accent-[#882221]"
                        />
                        Công khai album
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={creating}
                      className="mt-4 w-full rounded-lg bg-[#882221] py-2 text-[13px] font-semibold text-white transition hover:bg-[#701A19] disabled:opacity-50"
                    >
                      {creating ? 'Đang tạo...' : 'Tạo album'}
                    </button>
                  </form>

                  {albums.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected === item.id}
                      onClick={() => setSelected(item.id)}
                      className={`flex min-h-[168px] flex-col justify-between rounded-xl border bg-white p-5 text-left transition ${
                        selected === item.id
                          ? 'border-[#882221] bg-[#FDF2F2]/40 ring-1 ring-[#882221]'
                          : 'border-[#E7E9EE] hover:border-[#882221]/40'
                      }`}
                    >
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] text-[#5C6578]">
                        {item.isPublic ? <Globe2 className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                      </span>
                      <span className="mt-4 min-w-0">
                        <span className="block break-words text-[15px] font-bold text-[#0B0D12]">{item.name}</span>
                        <span className="mt-1 block text-xs text-[#5C6578]">
                          {item.artworkCount} tác phẩm · {item.isPublic ? 'Công khai' : 'Riêng tư'}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {mode !== 'liked' && selected ? (
              <section className="mt-8">
                <h2 className="mb-3.5 text-[15px] font-bold text-[#0B0D12]">{album?.name || 'Album'}</h2>
                {albumLoading ? (
                  <p className="text-sm text-[#5C6578]">Đang tải tác phẩm...</p>
                ) : albumError ? (
                  <p role="alert" className="text-sm text-[#B42318]">
                    {albumError}{' '}
                    <button type="button" onClick={() => setRetry((n) => n + 1)} className="font-semibold underline">
                      Tải lại thư viện
                    </button>
                  </p>
                ) : artworks.length ? (
                  <ArtworkGrid items={artworks} collectionId={selected} busyItems={busyItems} onRemove={remove} />
                ) : (
                  <p className="rounded-xl border border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-8 text-center text-sm text-[#5C6578]">
                    Album chưa có tác phẩm. Dùng nút “Lưu tranh” khi xem chi tiết tranh.
                  </p>
                )}
              </section>
            ) : null}

            {mode !== 'saved' && (
              <section className={mode === 'liked' ? '' : 'mt-10'}>
                <div className="mb-3.5 flex items-center gap-2">
                  <Heart className="h-4 w-4 fill-[#d989a7] text-[#d989a7]" />
                  <h2 className="text-[15px] font-bold text-[#0B0D12]">Tác phẩm đã thích</h2>
                  <span className="text-xs font-medium text-[#5C6578]">({favorites.length})</span>
                </div>
                {favorites.length ? (
                  <ArtworkGrid items={favorites} busyItems={busyItems} onRemove={remove} />
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D0D5DD] bg-[#F9FAFB] p-8 text-center">
                    <p className="text-sm font-semibold text-[#0B0D12]">Chưa có tác phẩm yêu thích</p>
                    <Link href="/explore" className="mt-1.5 inline-block text-xs font-semibold text-[#882221] hover:underline">
                      Khám phá chợ tranh
                    </Link>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
