'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Loader2, MessageSquare, Minus, Plus, X } from 'lucide-react';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { commissionService } from '@/services/commission.service';
import { useNotificationHub } from '@/features/notification/hooks/use-notification-hub';
import type { Commission, CommissionStatus } from '@/types/commission.types';
import { chatService } from '../../services/chat.service';
import {
  useWorkroomTabsStore,
  type WorkroomPopupMode,
} from '../../store/use-workroom-tabs-store';
import { WorkroomRoomView } from './workroom-room-view';

const NO_WORKROOM_STATUSES: CommissionStatus[] = ['PendingAcceptance', 'Negotiating'];

interface PickerItem {
  id: string;
  title: string;
  partnerName: string;
  isCreator: boolean;
  status: string;
  unreadCount: number;
}

function getStatusDotClass(status?: string): string {
  switch (status) {
    case 'Completed':
    case 'Delivered':
    case 'EscrowFunded':
      return 'sdot g';
    case 'Disputed':
    case 'Rejected':
      return 'sdot r';
    case 'Pending':
    case 'SubmittedFinal':
      return 'sdot o';
    case 'Cancelled':
      return 'sdot';
    default:
      return 'sdot b';
  }
}

export function WorkroomPopupHost() {
  const pathname = usePathname();
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const userId = useAuthStore((s) => s.user?.id ?? null);

  const hasHydrated = useWorkroomTabsStore((s) => s.hasHydrated);
  const openTabs = useWorkroomTabsStore((s) => s.openTabs);
  const activeTabId = useWorkroomTabsStore((s) => s.activeTabId);
  const popupOpen = useWorkroomTabsStore((s) => s.popupOpen);
  const popupMode = useWorkroomTabsStore((s) => s.popupMode);
  const tabMeta = useWorkroomTabsStore((s) => s.tabMeta);

  const openRoomTab = useWorkroomTabsStore((s) => s.openRoomTab);
  const switchRoomTab = useWorkroomTabsStore((s) => s.switchRoomTab);
  const closeRoomTab = useWorkroomTabsStore((s) => s.closeRoomTab);
  const minimizePopup = useWorkroomTabsStore((s) => s.minimizePopup);
  const restorePopup = useWorkroomTabsStore((s) => s.restorePopup);
  const closeAllTabs = useWorkroomTabsStore((s) => s.closeAllTabs);
  const setPopupMode = useWorkroomTabsStore((s) => s.setPopupMode);
  const upsertTabMeta = useWorkroomTabsStore((s) => s.upsertTabMeta);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerItems, setPickerItems] = useState<PickerItem[]>([]);
  const [pickerPos, setPickerPos] = useState<{ top: number; left: number }>({
    top: 52,
    left: 20,
  });

  const addBtnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isOnStandaloneActiveRoute = Boolean(
    activeTabId && pathname === `/workroom/${activeTabId}`,
  );
  const isPopupVisible = Boolean(
    hasHydrated && userId && popupOpen && activeTabId && !isOnStandaloneActiveRoute,
  );
  const isDockVisible = Boolean(
    hasHydrated && userId && !isPopupVisible && openTabs.length > 0,
  );

  // If popup was persisted open on a route that renders standalone for that active tab, do not double-mount SignalR.
  const syncBackgroundUnreads = useCallback(async () => {
    const state = useWorkroomTabsStore.getState();
    if (!state.hasHydrated || state.openTabs.length === 0 || !userId) return;
    try {
      const counts = await chatService.getUnreadCounts();
      const map = new Map<string, number>();
      for (const item of counts) {
        map.set(String(item.commissionId).toLowerCase(), item.unreadCount);
      }
      for (const tabId of state.openTabs) {
        if (state.popupOpen && tabId === state.activeTabId && !isOnStandaloneActiveRoute) {
          continue;
        }
        const unread = map.get(tabId.toLowerCase());
        if (typeof unread === 'number') {
          upsertTabMeta(tabId, { unreadCount: unread });
        }
      }
    } catch {
      // Ignore background unread fetch errors
    }
  }, [isOnStandaloneActiveRoute, upsertTabMeta, userId]);

  useEffect(() => {
    if (!hasHydrated || !userId || openTabs.length === 0) return;
    void Promise.resolve().then(() => {
      void syncBackgroundUnreads();
    });
  }, [hasHydrated, openTabs.length, syncBackgroundUnreads, userId]);

  useNotificationHub(
    () => undefined,
    (evt) => {
      if (!userId || (evt.senderId && evt.senderId.toLowerCase() === userId.toLowerCase())) {
        return;
      }
      if (useWorkroomTabsStore.getState().openTabs.length > 0) {
        void syncBackgroundUnreads();
      }
    },
  );

  // Load real commission rooms for the + room-picker popover
  const openRoomPicker = async () => {
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }

    const rect = addBtnRef.current?.getBoundingClientRect();
    if (rect && typeof window !== 'undefined') {
      const popWidth = 310;
      const clampedLeft = Math.min(
        Math.max(12, rect.left),
        Math.max(12, window.innerWidth - popWidth - 12),
      );
      setPickerPos({ top: rect.bottom + 6, left: clampedLeft });
    }
    setPickerOpen(true);
    setPickerLoading(true);

    try {
      const [asClient, asCreator, unreadRes] = await Promise.allSettled([
        commissionService.getByClient(),
        commissionService.getByCreator(),
        chatService.getUnreadCounts(),
      ]);

      const unreadMap = new Map<string, number>();
      if (unreadRes.status === 'fulfilled' && Array.isArray(unreadRes.value)) {
        for (const item of unreadRes.value) {
          unreadMap.set(String(item.commissionId).toLowerCase(), item.unreadCount);
        }
      }

      const collected = new Map<string, PickerItem>();
      const pushList = (list: Commission[], isCreatorRole: boolean) => {
        for (const c of list) {
          if (NO_WORKROOM_STATUSES.includes(c.status)) continue;
          const partnerName = isCreatorRole
            ? c.clientName || 'Khách hàng'
            : c.creatorName || 'Họa sĩ';
          if (!collected.has(c.id)) {
            collected.set(c.id, {
              id: c.id,
              title: c.title,
              partnerName,
              isCreator: isCreatorRole,
              status: c.status,
              unreadCount: unreadMap.get(c.id.toLowerCase()) ?? 0,
            });
          }
        }
      };

      if (asCreator.status === 'fulfilled') pushList(asCreator.value, true);
      if (asClient.status === 'fulfilled') pushList(asClient.value, false);

      setPickerItems(Array.from(collected.values()));
    } finally {
      setPickerLoading(false);
    }
  };

  // Close popover on click outside
  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        addBtnRef.current?.contains(target)
      ) {
        return;
      }
      setPickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [pickerOpen]);

  // Minimize popup on Escape (unless a dialog or lightbox is open)
  useEffect(() => {
    if (!isPopupVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pickerOpen) {
        setPickerOpen(false);
        return;
      }
      if (
        document.querySelector('dialog[open]') ||
        document.querySelector('.wr-lightbox')
      ) {
        return;
      }
      minimizePopup();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPopupVisible, minimizePopup, pickerOpen]);

  const totalBackgroundUnread = useMemo(
    () =>
      openTabs.reduce((sum, id) => {
        if (isPopupVisible && id === activeTabId) return sum;
        return sum + (tabMeta[id]?.unreadCount ?? 0);
      }, 0),
    [activeTabId, isPopupVisible, openTabs, tabMeta],
  );

  const handleMetaSync = useCallback(
    (patch: Parameters<typeof upsertTabMeta>[1]) => {
      if (!activeTabId) return;
      upsertTabMeta(activeTabId, patch);
    },
    [activeTabId, upsertTabMeta],
  );

  if (!hasHydrated || !userId || openTabs.length === 0) {
    return null;
  }

  return (
    <div className="artora-wr">
      {/* Backdrop */}
      <div
        className={`wr-backdrop ${isPopupVisible ? 'open' : ''}`}
        onClick={() => {
          setPickerOpen(false);
          minimizePopup();
        }}
        aria-hidden={!isPopupVisible}
      />

      {/* Side Popup Container */}
      <aside
        className={`wr-popup mode-${popupMode} ${isPopupVisible ? 'open' : ''}`}
        role="dialog"
        aria-modal="false"
        aria-label={isVie ? 'Phòng làm việc đa tab' : 'Multi-tab workroom'}
      >
        {/* Multi-Tab Bar */}
        <div className="popup-tabbar">
          <div className="tab-strip-wrap">
            <div className="tab-strip" role="tablist" aria-label={isVie ? 'Các phòng đang mở' : 'Open rooms'}>
              {openTabs.map((tabId) => {
                const meta = tabMeta[tabId];
                const isOn = tabId === activeTabId;
                const unread = !isOn ? meta?.unreadCount ?? 0 : 0;

                return (
                  <div
                    key={tabId}
                    role="tab"
                    tabIndex={0}
                    aria-selected={isOn}
                    className={`room-tab ${isOn ? 'on' : ''}`}
                    onClick={() => {
                      setPickerOpen(false);
                      switchRoomTab(tabId);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPickerOpen(false);
                        switchRoomTab(tabId);
                      }
                    }}
                    title={meta?.title || tabId}
                  >
                    <span className={getStatusDotClass(meta?.status)} aria-hidden="true" />
                    <span className="room-tab__name">
                      {meta?.title || `${isVie ? 'Phòng' : 'Room'} #${tabId.slice(0, 6).toUpperCase()}`}
                    </span>
                    {unread > 0 && <span className="room-tab__badge tnum">{unread}</span>}
                    <button
                      type="button"
                      className="tab-x"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeRoomTab(tabId);
                      }}
                      aria-label={isVie ? 'Đóng tab' : 'Close tab'}
                      title={isVie ? 'Đóng tab' : 'Close tab'}
                    >
                      <X className="ico xs" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              ref={addBtnRef}
              type="button"
              className="tab-add-btn"
              onClick={() => void openRoomPicker()}
              aria-label={isVie ? 'Mở thêm phòng làm việc' : 'Open another workroom'}
              title={isVie ? 'Mở thêm phòng làm việc' : 'Open another workroom'}
            >
              <Plus className="ico sm" />
            </button>
          </div>

          <div className="tabbar-controls">
            <div className="seg" role="group" aria-label={isVie ? 'Chế độ hiển thị popup' : 'Popup layout mode'}>
              {(
                [
                  { id: 'compact', label: isVie ? '1 cột' : '1 col' },
                  { id: 'split', label: isVie ? '2 cột' : '2 cols' },
                  { id: 'full', label: isVie ? 'Toàn màn' : 'Full' },
                ] as { id: WorkroomPopupMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={popupMode === m.id ? 'on' : ''}
                  onClick={() => setPopupMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="iconbtn bordered"
              onClick={() => {
                setPickerOpen(false);
                minimizePopup();
              }}
              title={isVie ? 'Thu nhỏ xuống thanh dock' : 'Minimize to dock'}
              aria-label={isVie ? 'Thu nhỏ xuống thanh dock' : 'Minimize to dock'}
            >
              <Minus className="ico sm" />
            </button>

            <button
              type="button"
              className="iconbtn bordered"
              onClick={() => {
                setPickerOpen(false);
                if (activeTabId) closeRoomTab(activeTabId);
              }}
              title={isVie ? 'Đóng tab hiện tại' : 'Close current tab'}
              aria-label={isVie ? 'Đóng tab hiện tại' : 'Close current tab'}
            >
              <X className="ico sm" />
            </button>
          </div>
        </div>

        {/* Active Room Body (only active tab mounts SignalR + WorkroomRoomView) */}
        {isPopupVisible && activeTabId && (
          <WorkroomRoomView
            key={activeTabId}
            roomId={activeTabId}
            userId={userId}
            mode="popup"
            popupMode={popupMode}
            onDismissRoom={() => closeRoomTab(activeTabId)}
            onMetaSync={handleMetaSync}
          />
        )}
      </aside>

      {/* Room Picker Popover */}
      {pickerOpen && isPopupVisible && (
        <div
          ref={popoverRef}
          className="wr-popover"
          style={{ top: pickerPos.top, left: pickerPos.left }}
          role="dialog"
          aria-label={isVie ? 'Chọn phòng làm việc để mở' : 'Choose a workroom to open'}
        >
          <h4>{isVie ? 'Mở phòng làm việc' : 'Open Workroom'}</h4>
          {pickerLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 12, fontSize: 12.5, color: 'var(--muted)' }}>
              <Loader2 className="ico sm animate-spin" />
              {isVie ? 'Đang tải danh sách phòng...' : 'Loading rooms...'}
            </div>
          ) : pickerItems.length === 0 ? (
            <div style={{ padding: 12, fontSize: 12.5, color: 'var(--muted)' }}>
              {isVie ? 'Không tìm thấy phòng làm việc nào khác.' : 'No other workrooms found.'}
            </div>
          ) : (
            pickerItems.map((item) => {
              const alreadyOpen = openTabs.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="pop-opt"
                  onClick={() => {
                    setPickerOpen(false);
                    openRoomTab(item.id, {
                      title: item.title,
                      partnerName: item.partnerName,
                      isCreator: item.isCreator,
                      status: item.status,
                      unreadCount: item.unreadCount,
                    });
                  }}
                >
                  <span className={getStatusDotClass(item.status)} aria-hidden="true" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </b>
                    <small>
                      {item.isCreator
                        ? isVie
                          ? 'Khách: '
                          : 'Client: '
                        : isVie
                          ? 'Họa sĩ: '
                          : 'Creator: '}
                      {item.partnerName}
                      {alreadyOpen ? (isVie ? ' · Đang mở' : ' · Open') : ''}
                    </small>
                  </div>
                  {item.unreadCount > 0 && (
                    <span className="room-tab__badge tnum">{item.unreadCount}</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Bottom-Right Minimized Dock */}
      {isDockVisible && (
        <div className="min-dock" role="region" aria-label={isVie ? 'Thanh phòng làm việc thu nhỏ' : 'Minimized workroom dock'}>
          <button
            type="button"
            className="btn xs soft"
            onClick={() => restorePopup(activeTabId ?? openTabs[0])}
            title={isVie ? 'Mở lại phòng làm việc' : 'Restore workroom'}
          >
            <MessageSquare className="ico xs" />
            <span>
              {isVie ? 'Phòng' : 'Rooms'} ({openTabs.length})
            </span>
            {totalBackgroundUnread > 0 && (
              <span className="room-tab__badge tnum">{totalBackgroundUnread}</span>
            )}
          </button>

          {openTabs.map((tabId) => {
            const meta = tabMeta[tabId];
            const isActive = tabId === activeTabId;
            const unread = meta?.unreadCount ?? 0;
            return (
              <div
                key={tabId}
                className={`dock-pill ${isActive ? 'active' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => restorePopup(tabId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    restorePopup(tabId);
                  }
                }}
                title={meta?.title || tabId}
              >
                <span className={getStatusDotClass(meta?.status)} aria-hidden="true" />
                <span className="dp-name">
                  {meta?.title || `#${tabId.slice(0, 6).toUpperCase()}`}
                </span>
                {unread > 0 && <span className="room-tab__badge tnum">{unread}</span>}
                <button
                  type="button"
                  className="tab-x"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeRoomTab(tabId);
                  }}
                  aria-label={isVie ? 'Đóng tab' : 'Close tab'}
                >
                  <X className="ico xs" />
                </button>
              </div>
            );
          })}

          {openTabs.length > 1 && (
            <button
              type="button"
              className="iconbtn"
              onClick={closeAllTabs}
              title={isVie ? 'Đóng tất cả các phòng' : 'Close all rooms'}
              aria-label={isVie ? 'Đóng tất cả các phòng' : 'Close all rooms'}
            >
              <X className="ico sm" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
