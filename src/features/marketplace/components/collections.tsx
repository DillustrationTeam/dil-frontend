'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Bookmark, FolderPlus, Globe2, Heart, Lock } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { useAuthStore } from '@/store/use-auth-store';
import { extractErrorMessage } from '@/lib/api-client';
import { CollectionDto, marketplaceService, MarketplaceArtwork } from '../services/marketplace.service';
import { collectionNameSchema } from './artwork-actions';

function ArtworkGrid({
  items,
  collectionId,
  busyItems,
  isVie,
  onRemove,
}: {
  items: MarketplaceArtwork[];
  collectionId?: string;
  busyItems: string[];
  isVie: boolean;
  onRemove: (artworkId: string, collectionId?: string) => Promise<void>;
}) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
      {items.map((artwork) => (
        <article
          key={artwork.id}
          className="overflow-hidden rounded-xl border border-[#221E1A]/12 bg-[#FFFCF6] transition hover:border-[#882221]/40"
        >
          <Link href={`/artworks/${artwork.id}`} className="block">
            <div className="relative aspect-[4/5] bg-[#F7F2E9]">
              <Image src={artwork.thumbnailUrl || artwork.imageUrl} alt={artwork.title} fill unoptimized className="object-contain" />
            </div>
          </Link>
          <div className="flex items-center justify-between gap-2 border-t border-[#221E1A]/10 px-3 py-2.5">
            <Link href={`/artworks/${artwork.id}`} className="truncate text-[13px] font-semibold text-[#241F1A] hover:text-[#882221]">
              {artwork.title}
            </Link>
            <button
              type="button"
              disabled={busyItems.includes(`${collectionId || 'like'}:${artwork.id}`)}
              onClick={() => void onRemove(artwork.id, collectionId)}
              aria-label={
                collectionId
                  ? isVie
                    ? `Gỡ ${artwork.title} khỏi album`
                    : `Remove ${artwork.title} from album`
                  : isVie
                    ? `Bỏ yêu thích ${artwork.title}`
                    : `Unlike ${artwork.title}`
              }
              title={
                collectionId
                  ? isVie
                    ? 'Gỡ khỏi album'
                    : 'Remove from album'
                  : isVie
                    ? 'Bỏ yêu thích'
                    : 'Unlike'
              }
              className="rounded-lg p-1.5 text-[#882221] hover:bg-[#F7F2E9] disabled:opacity-40"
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
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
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
        if (generation.current === current) {
          setError(extractErrorMessage(cause, isVie ? 'Không thể tải thư viện.' : 'Failed to load library.'));
        }
      } finally { if (generation.current === current) setLoading(false); }
    };
    void load();
    return () => { generation.current = current + 1; };
  }, [authenticated, userId, retry, isVie]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setArtworks([]); setAlbumError(''); setAlbumLoading(Boolean(selected));
      if (!selected || !authenticated) return;
      try {
        const items = await marketplaceService.getCollectionArtworks(selected);
        if (active) setArtworks(items);
      } catch (cause) {
        if (active) {
          setAlbumError(
            extractErrorMessage(cause, isVie ? 'Không thể tải nội dung album.' : 'Failed to load album contents.'),
          );
        }
      }
      finally { if (active) setAlbumLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [selected, authenticated, userId, isVie]);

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
      toast.success(isVie ? 'Đã tạo album.' : 'Album created.');
    } catch (cause) {
      if (generation.current === current) {
        toast.error(extractErrorMessage(cause, isVie ? 'Không thể tạo album.' : 'Failed to create album.'));
      }
    }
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
      toast.success(
        collectionId
          ? isVie
            ? 'Đã gỡ tranh khỏi album.'
            : 'Removed artwork from album.'
          : isVie
            ? 'Đã bỏ yêu thích.'
            : 'Removed from liked artworks.',
      );
    } catch (cause) {
      if (generation.current === current) {
        toast.error(extractErrorMessage(cause, isVie ? 'Không thể lưu thay đổi.' : 'Failed to save changes.'));
      }
    }
    finally { if (generation.current === current) { locks.current.delete(key); setBusyItems((items) => items.filter((item) => item !== key)); } }
  };


  const album = albums.find((item) => item.id === selected);
  return (
    <div className={embedded ? 'text-[#241F1A]' : 'min-h-screen bg-[#F7F2E9] px-4 py-10 text-[#241F1A] sm:px-6'}>
      <div className="mx-auto max-w-6xl">
        {!embedded && (
          <div className="mb-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#882221]">
              {isVie ? 'Thư viện cá nhân' : 'Personal Library'}
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#241F1A]">
              {isVie ? 'Bộ sưu tập & yêu thích' : 'Collections & Liked Works'}
            </h1>
            <p className="mt-1.5 text-sm text-[#6E6459]">
              {isVie
                ? 'Tranh đã lưu được tổ chức trong album; tranh đã thích nằm ở danh sách riêng.'
                : 'Saved artworks are organized into albums; liked artworks appear in a dedicated list.'}
            </p>
          </div>
        )}
        {!authenticated ? (
          <div className="mt-6 rounded-xl border border-[#221E1A]/12 bg-[#FFFCF6] p-8 text-center">
            <p className="text-sm text-[#6E6459]">
              {isVie ? 'Đăng nhập để xem thư viện của bạn.' : 'Sign in to view your library.'}
            </p>
            <Link href="/login" className="mt-3 inline-block text-sm font-semibold text-[#882221] hover:underline">
              {isVie ? 'Đăng nhập' : 'Sign in'}
            </Link>
          </div>
        ) : loading ? (
          <p className="py-12 text-center text-sm text-[#6E6459]">
            {isVie ? 'Đang tải thư viện...' : 'Loading library...'}
          </p>
        ) : error ? (
          <div role="alert" className="mt-6 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-5 text-sm text-[#B42318]">
            {error}{' '}
            <button type="button" onClick={() => setRetry((n) => n + 1)} className="font-semibold underline">
              {isVie ? 'Thử lại' : 'Retry'}
            </button>
          </div>
        ) : (
          <>
            {mode !== 'liked' && (
              <section className={embedded ? '' : 'mt-6'}>
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="text-[15px] font-bold text-[#241F1A]">
                    {isVie ? 'Album của bạn' : 'Your Albums'}
                  </h2>
                  <span className="text-xs font-medium text-[#6E6459]">
                    {albums.length} {isVie ? 'album' : albums.length === 1 ? 'album' : 'albums'}
                  </span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                  <form
                    onSubmit={addAlbum}
                    noValidate
                    className="flex flex-col justify-between rounded-xl border border-[#221E1A]/12 bg-[#F7F2E9] p-5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-[#882221]">
                        <FolderPlus className="h-5 w-5" />
                        <h3 className="text-[14px] font-bold text-[#241F1A]">
                          {isVie ? 'Tạo album mới' : 'Create New Album'}
                        </h3>
                      </div>
                      <input
                        aria-label={isVie ? 'Tên album' : 'Album name'}
                        value={name}
                        maxLength={100}
                        disabled={creating}
                        onChange={(event) => {
                          setName(event.target.value);
                          if (nameError) setNameError('');
                        }}
                        placeholder={isVie ? 'Nhập tên album...' : 'Enter album name...'}
                        className={`mt-3 w-full rounded-lg border bg-[#FFFCF6] px-3 py-2 text-[13px] text-[#241F1A] placeholder:text-[#6E6459]/75 outline-none transition ${
                          nameError ? 'border-[#D92D20] focus:border-[#D92D20]' : 'border-[#221E1A]/15 focus:border-[#882221]'
                        }`}
                      />
                      {nameError && <p className="mt-1.5 text-[11.5px] font-medium text-[#B42318]">{nameError}</p>}
                      <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-[#6E6459]">
                        <input
                          checked={publicAlbum}
                          disabled={creating}
                          onChange={(event) => setPublicAlbum(event.target.checked)}
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded accent-[#882221]"
                        />
                        {isVie ? 'Công khai album' : 'Public Album'}
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={creating}
                      className="mt-4 w-full rounded-lg bg-[#882221] py-2 text-[13px] font-semibold text-white transition hover:bg-[#701A19] disabled:opacity-50"
                    >
                      {creating
                        ? isVie
                          ? 'Đang tạo...'
                          : 'Creating...'
                        : isVie
                          ? 'Tạo album'
                          : 'Create Album'}
                    </button>
                  </form>

                  {albums.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected === item.id}
                      onClick={() => setSelected(item.id)}
                      className={`flex min-h-[168px] flex-col justify-between rounded-xl border p-5 text-left transition ${
                        selected === item.id
                          ? 'border-[#882221] bg-[#FDF2F2]/60 ring-1 ring-[#882221]'
                          : 'border-[#221E1A]/12 bg-[#F7F2E9] hover:border-[#882221]/40'
                      }`}
                    >
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#221E1A]/12 bg-[#FFFCF6] text-[#6E6459]">
                        {item.isPublic ? <Globe2 className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                      </span>
                      <span className="mt-4 min-w-0">
                        <span className="block break-words text-[15px] font-bold text-[#241F1A]">{item.name}</span>
                        <span className="mt-1 block text-xs text-[#6E6459]">
                          {item.artworkCount}{' '}
                          {isVie ? 'tác phẩm' : item.artworkCount === 1 ? 'artwork' : 'artworks'} ·{' '}
                          {item.isPublic ? (isVie ? 'Công khai' : 'Public') : isVie ? 'Riêng tư' : 'Private'}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {mode !== 'liked' && selected ? (
              <section className="mt-8">
                <h2 className="mb-3.5 text-[15px] font-bold text-[#241F1A]">{album?.name || 'Album'}</h2>
                {albumLoading ? (
                  <p className="text-sm text-[#6E6459]">
                    {isVie ? 'Đang tải tác phẩm...' : 'Loading artworks...'}
                  </p>
                ) : albumError ? (
                  <p role="alert" className="text-sm text-[#B42318]">
                    {albumError}{' '}
                    <button type="button" onClick={() => setRetry((n) => n + 1)} className="font-semibold underline">
                      {isVie ? 'Tải lại thư viện' : 'Reload library'}
                    </button>
                  </p>
                ) : artworks.length ? (
                  <ArtworkGrid items={artworks} collectionId={selected} busyItems={busyItems} isVie={isVie} onRemove={remove} />
                ) : (
                  <p className="rounded-xl border border-dashed border-[#221E1A]/20 bg-[#F7F2E9] p-8 text-center text-sm text-[#6E6459]">
                    {isVie
                      ? 'Album chưa có tác phẩm. Dùng nút “Lưu tranh” khi xem chi tiết tranh.'
                      : 'This album has no artworks yet. Use the “Save Artwork” button on an artwork detail page.'}
                  </p>
                )}
              </section>
            ) : null}

            {mode !== 'saved' && (
              <section className={mode === 'liked' ? '' : 'mt-10'}>
                <div className="mb-3.5 flex items-center gap-2">
                  <Heart className="h-4 w-4 fill-[#d989a7] text-[#d989a7]" />
                  <h2 className="text-[15px] font-bold text-[#241F1A]">
                    {isVie ? 'Tác phẩm đã thích' : 'Liked Artworks'}
                  </h2>
                  <span className="text-xs font-medium text-[#6E6459]">({favorites.length})</span>
                </div>
                {favorites.length ? (
                  <ArtworkGrid items={favorites} busyItems={busyItems} isVie={isVie} onRemove={remove} />
                ) : (
                  <div className="rounded-xl border border-dashed border-[#221E1A]/20 bg-[#F7F2E9] p-8 text-center">
                    <p className="text-sm font-semibold text-[#241F1A]">
                      {isVie ? 'Chưa có tác phẩm yêu thích' : 'No liked artworks yet'}
                    </p>
                    <Link href="/explore" className="mt-1.5 inline-block text-xs font-semibold text-[#882221] hover:underline">
                      {isVie ? 'Khám phá chợ tranh' : 'Explore Marketplace'}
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
