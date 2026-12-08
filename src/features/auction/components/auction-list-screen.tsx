'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Gavel, Plus, RefreshCw, Search } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { auctionService, auctionError } from '../services/auction.service';
import type { AuctionFilters, AuctionListItemDto } from '../types/auction.types';
import { Magnetic, Words } from '@/components/motion';
import { AuctionCard } from './auction-card';
import { RecommendationRail } from './recommendation-rail';

/**
 * Tab của chợ đấu giá.
 *
 * `apiStatus` là giá trị gửi lên `GET /auctions?status=`. Backend nhận DANH SÁCH ngăn cách
 * bằng dấu phẩy, nên một tab gom được nhiều trạng thái.
 *
 * Vì sao "Đã hoàn tất" không còn là `Settled` đơn lẻ: sau khi chốt, phiên còn đi tiếp qua
 * AwaitingPhysical → InTransit → Completed (hoặc Expired/Disputed). Chỉ lọc `Settled` khiến
 * những phiên đó biến mất khỏi tab dù vẫn nằm trong DB — đúng lỗi "tab hiển thị không khớp DB".
 *
 * Vì sao "Tất cả" liệt kê tường minh: khi không truyền `status`, backend cố ý chỉ trả
 * Scheduled|Active|Ended (ẩn phiên đã chốt khỏi chợ), nên tab "Tất cả" trước đây ít hơn cả
 * tab "Đã hoàn tất". Tab này liệt kê đủ vòng đời, chỉ trừ Cancelled (phiên huỷ không thuộc chợ).
 */
const AUCTION_TABS = [
  {
    key: 'active',
    label: 'Đang diễn ra',
    apiStatus: 'Active',
    heading: 'Đang diễn ra',
    statuses: ['Active'],
  },
  {
    key: 'scheduled',
    label: 'Sắp diễn ra',
    apiStatus: 'Scheduled',
    heading: 'Sắp mở',
    statuses: ['Scheduled'],
  },
  {
    key: 'finished',
    label: 'Đã hoàn tất',
    apiStatus: 'Settled,Completed,AwaitingPhysical,InTransit,Expired,Disputed',
    heading: 'Đã hoàn tất',
    statuses: ['Settled', 'Completed', 'AwaitingPhysical', 'InTransit', 'Expired', 'Disputed'],
  },
  {
    key: 'all',
    label: 'Tất cả',
    apiStatus:
      'Scheduled,Active,Ended,Settled,Completed,AwaitingPhysical,InTransit,Disputed,Expired',
    heading: 'Tất cả phiên',
    statuses: [
      'Scheduled',
      'Active',
      'Ended',
      'Settled',
      'Completed',
      'AwaitingPhysical',
      'InTransit',
      'Disputed',
      'Expired',
    ],
  },
] as const;

type AuctionTabKey = (typeof AUCTION_TABS)[number]['key'];

export function AuctionListScreen({ userId }: { userId: string | null }) {
  const { t } = useLanguage();
  const [auctions, setAuctions] = useState<AuctionListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  /** Tổng số phiên khớp bộ lọc do server trả (`meta.total`) — không phải số card đang render. */
  const [total, setTotal] = useState<number | null>(null);

  // Filters
  const [tab, setTab] = useState<AuctionTabKey>('active');
  const [sort, setSort] = useState<string>('ending_soon');
  const [keyword, setKeyword] = useState<string>('');

  const activeTab = AUCTION_TABS.find((item) => item.key === tab) ?? AUCTION_TABS[0];

  async function loadAuctions(reset = true) {
    if (reset) setLoading(true);
    setError(null);
    try {
      const filters: AuctionFilters = {
        status: activeTab.apiStatus || undefined,
        sort: sort || undefined,
      };
      const res = await auctionService.list(filters, reset ? undefined : nextCursor ?? undefined);
      if (reset) {
        setAuctions(res.items);
      } else {
        setAuctions((prev) => [...prev, ...res.items]);
      }
      setNextCursor(res.nextCursor);
      setTotal(res.total);
    } catch (err: unknown) {
      setError(t(auctionError(err) || 'Không tải được danh sách phiên đấu giá.'));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  const loadAuctionsRef = useRef(loadAuctions);
  useEffect(() => {
    loadAuctionsRef.current = loadAuctions;
  });

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await loadAuctionsRef.current(true);
    })();
  }, [tab, sort]);

  const filteredAuctions = keyword.trim()
    ? auctions.filter((a) => (a.artwork?.artworkTitle || '').toLowerCase().includes(keyword.trim().toLowerCase()))
    : auctions;

  // Shelf ids come from the recommendation rail. The grid hides exactly those, so one auction never
  // appears twice on the page. The rail also caps itself (`maxShelf`) to leave at least 2 for the grid.
  const [shelfIds, setShelfIds] = useState<string[]>([]);
  const gridItems = shelfIds.length
    ? filteredAuctions.filter((item) => !shelfIds.includes(item.auctionId))
    : filteredAuctions;

  return (
    <div className="wrap page">
      {/* Tiêu đề & Nút tạo */}
      <header className="page-head">
        <div>
          <p className="eyebrow">{t('Đấu giá tuyển chọn')}</p>
          <h1>
            <Words>{t('Đấu giá tác phẩm nghệ thuật')}</Words>
          </h1>
          <p className="page-head__sub">
            {t('Theo dõi phiên đấu giá, sở hữu tác phẩm độc bản.')}
          </p>
        </div>
        <div className="page-head__actions">
          {userId && (
            <Magnetic>
              <Link href="/auctions/create" className="btn btn--primary">
                <Plus size={17} aria-hidden /> {t('Đăng tác phẩm đấu giá')}
              </Link>
            </Magnetic>
          )}
          <button
            type="button"
            onClick={() => loadAuctions(true)}
            disabled={loading}
            className="icon-btn"
            title={t('Làm mới danh sách')}
            aria-label={t('Làm mới danh sách')}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </header>

      {/* Thanh công cụ: trạng thái + tìm kiếm + sắp xếp trên CÙNG một hàng, dính dưới header */}
      <div className="auc-tools">
        <div className="auc-seg" role="tablist" aria-label={t('Trạng thái phiên đấu giá')}>
          {AUCTION_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => {
                setTab(item.key);
                // "Tất cả" trộn phiên mới lẫn phiên đã chốt từ nhiều tháng trước: sắp xếp
                // "sắp kết thúc" đẩy phiên cũ nhất lên đầu nên đổi sang "mới nhất" cho dễ đọc.
                if (item.key === 'all' && sort === 'ending_soon') setSort('newest');
              }}
              className="auc-seg__item"
            >
              {t(item.label)}
            </button>
          ))}
        </div>

        <div className="auc-tools__right">
          <label className="auc-search">
            <Search size={15} aria-hidden />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t('Tìm theo tên tranh')}
              aria-label={t('Tìm theo tên tranh')}
            />
          </label>

          <label className="auc-sort">
            <span className="sr-only">{t('Sắp xếp')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('Sắp xếp')}>
              <option value="ending_soon">{t('Sắp kết thúc')}</option>
              <option value="price_desc">{t('Giá cao nhất')}</option>
              <option value="price_asc">{t('Giá thấp nhất')}</option>
              {/* Không có option "Nhiều lượt đặt giá": backend chưa hỗ trợ sort theo bidCount,
                  chọn xong thứ tự không đổi nên gây hiểu nhầm là bộ lọc hỏng. */}
              <option value="newest">{t('Mới nhất')}</option>
            </select>
          </label>
        </div>
      </div>

      {error && (
        <div role="alert" className="auc-alert">
          {error}
        </div>
      )}

      {/* Kệ gợi ý: kệ giữ các phiên của mình, lưới bên dưới bỏ qua đúng những phiên đó.
          `allowedStatuses` buộc kệ chỉ được trưng phiên thuộc tab đang mở — trước đây kệ
          gọi API gợi ý không kèm trạng thái nên tab "Đang diễn ra" vẫn hiện phiên "Sắp diễn ra".
          maxShelf giữ lại tối thiểu 2 phiên cho lưới để trang không bị "kệ nuốt hết". */}
      <RecommendationRail
        userId={userId}
        allowedStatuses={activeTab.statuses}
        onVisibleChange={setShelfIds}
        maxShelf={Math.max(0, Math.min(3, filteredAuctions.length - 2))}
      />

      <div className="auc-markethead">
        <h2 className="auc-markethead__title">{t(activeTab.heading)}</h2>
        <p className="auc-markethead__meta">
          {loading
            ? t('Đang tải…')
            : `${keyword.trim() ? filteredAuctions.length : total ?? gridItems.length} ${t('phiên')}`}
        </p>
      </div>

      {/* Lưới chợ */}
      {loading ? (
        <div className="auction-grid" aria-busy="true" aria-live="polite">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="skeleton h-[27rem] rounded-[24px]" />
          ))}
        </div>
      ) : gridItems.length === 0 ? (
        <div className="empty">
          <Gavel size={44} className="empty__art" aria-hidden />
          <h2>{t('Không tìm thấy phiên đấu giá nào')}</h2>
          <p>{t('Hãy thử thay đổi bộ lọc trạng thái hoặc mở phiên đấu giá mới ngay hôm nay.')}</p>
          <div className="empty__actions">
            <Link href="/auctions/create" className="btn btn--primary btn--sm">
              <Plus size={14} aria-hidden /> {t('Mở phiên đấu giá mới')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="auction-grid">
          {gridItems.map((item, index) => (
            <AuctionCard key={item.auctionId} item={item} index={index} />
          ))}
        </div>
      )}

      {/* Phân trang xem thêm */}
      {nextCursor && (
        <div className="loadmore">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => {
              setLoadingMore(true);
              loadAuctions(false);
            }}
            className="btn btn--outline"
          >
            {t(loadingMore ? 'Đang tải thêm...' : 'Tải thêm phiên đấu giá')}
          </button>
        </div>
      )}
    </div>
  );
}
