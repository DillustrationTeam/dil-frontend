import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type WorkroomPopupMode = 'compact' | 'split' | 'full';
export type WorkroomRightTab = 'canvas' | 'brief' | 'timeline';
export type WorkroomCompactTab = 'chat' | 'canvas' | 'brief' | 'timeline';
export type WorkroomCollapseMode = 'split' | 'full-chat' | 'full-right';

export interface WorkroomTabMeta {
  roomId: string;
  title: string;
  code?: string;
  partnerName?: string;
  isCreator?: boolean;
  status?: string;
  milestoneLabel?: string;
  dueText?: string;
  unreadCount?: number;
  hasActionNeeded?: boolean;
  updatedAt?: number;
}

export interface WorkroomUiState {
  rightTab: WorkroomRightTab;
  compactTab: WorkroomCompactTab;
  collapse: WorkroomCollapseMode;
  privacyShield: boolean;
  notesVisible: boolean;
  bannerDismissed: boolean;
  noticeFolded: boolean;
  selectedMilestoneIndex?: number;
}

export const DEFAULT_WORKROOM_UI: WorkroomUiState = {
  rightTab: 'canvas',
  compactTab: 'chat',
  collapse: 'split',
  privacyShield: false,
  notesVisible: true,
  bannerDismissed: false,
  noticeFolded: false,
};

interface OpenRoomTabOptions {
  focus?: boolean;
  mode?: WorkroomPopupMode;
}

interface WorkroomTabsState {
  openTabs: string[];
  activeTabId: string | null;
  popupOpen: boolean;
  popupMode: WorkroomPopupMode;
  tabMeta: Record<string, WorkroomTabMeta>;
  draftByRoom: Record<string, string>;
  uiByRoom: Record<string, WorkroomUiState>;
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  openRoomTab: (
    roomId: string,
    initialMeta?: Partial<WorkroomTabMeta>,
    options?: OpenRoomTabOptions,
  ) => void;
  switchRoomTab: (roomId: string) => void;
  closeRoomTab: (roomId: string) => void;
  minimizePopup: () => void;
  restorePopup: (roomId?: string) => void;
  closeAllTabs: () => void;
  setPopupMode: (mode: WorkroomPopupMode) => void;
  upsertTabMeta: (roomId: string, patch: Partial<WorkroomTabMeta>) => void;
  setDraft: (roomId: string, text: string) => void;
  patchRoomUi: (roomId: string, patch: Partial<WorkroomUiState>) => void;
  resetRoomUi: (roomId: string) => void;
}

const MAX_OPEN_TABS = 8;

const mergeTabMeta = (
  existing: WorkroomTabMeta | undefined,
  roomId: string,
  patch?: Partial<WorkroomTabMeta>,
): WorkroomTabMeta => ({
  roomId,
  title: patch?.title ?? existing?.title ?? `Phòng #${roomId.slice(0, 8).toUpperCase()}`,
  code: patch?.code ?? existing?.code ?? `#CMD-${roomId.slice(0, 6).toUpperCase()}`,
  partnerName: patch?.partnerName ?? existing?.partnerName,
  isCreator: patch?.isCreator ?? existing?.isCreator,
  status: patch?.status ?? existing?.status,
  milestoneLabel: patch?.milestoneLabel ?? existing?.milestoneLabel,
  dueText: patch?.dueText ?? existing?.dueText,
  unreadCount: patch?.unreadCount ?? existing?.unreadCount ?? 0,
  hasActionNeeded: patch?.hasActionNeeded ?? existing?.hasActionNeeded ?? false,
  updatedAt: patch?.updatedAt ?? Date.now(),
});

export const useWorkroomTabsStore = create<WorkroomTabsState>()(
  persist(
    (set) => ({
      openTabs: [],
      activeTabId: null,
      popupOpen: false,
      popupMode: 'split',
      tabMeta: {},
      draftByRoom: {},
      uiByRoom: {},
      hasHydrated: false,

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),

      openRoomTab: (roomId, initialMeta, options) =>
        set((state) => {
          if (!roomId) return state;
          const exists = state.openTabs.includes(roomId);
          let nextTabs = exists ? state.openTabs : [...state.openTabs, roomId];

          if (!exists && nextTabs.length > MAX_OPEN_TABS) {
            const evictIdx = nextTabs.findIndex((id) => id !== state.activeTabId && id !== roomId);
            if (evictIdx >= 0) {
              nextTabs = nextTabs.filter((_, idx) => idx !== evictIdx);
            } else {
              nextTabs = nextTabs.slice(-MAX_OPEN_TABS);
            }
          }

          const shouldFocus = options?.focus ?? true;
          const nextMeta = {
            ...state.tabMeta,
            [roomId]: mergeTabMeta(state.tabMeta[roomId], roomId, initialMeta),
          };

          return {
            openTabs: nextTabs,
            activeTabId: shouldFocus ? roomId : (state.activeTabId ?? roomId),
            popupOpen: shouldFocus ? true : state.popupOpen,
            popupMode: options?.mode ?? state.popupMode,
            tabMeta: nextMeta,
          };
        }),

      switchRoomTab: (roomId) =>
        set((state) => {
          if (!roomId) return state;
          const nextTabs = state.openTabs.includes(roomId)
            ? state.openTabs
            : [...state.openTabs, roomId];
          const existingMeta = state.tabMeta[roomId];
          return {
            openTabs: nextTabs,
            activeTabId: roomId,
            popupOpen: true,
            tabMeta: existingMeta
              ? {
                  ...state.tabMeta,
                  [roomId]: { ...existingMeta, unreadCount: 0, updatedAt: Date.now() },
                }
              : state.tabMeta,
          };
        }),

      closeRoomTab: (roomId) =>
        set((state) => {
          const idx = state.openTabs.indexOf(roomId);
          if (idx === -1) return state;
          const nextTabs = state.openTabs.filter((id) => id !== roomId);
          let nextActive = state.activeTabId;
          if (state.activeTabId === roomId) {
            if (nextTabs.length === 0) {
              nextActive = null;
            } else {
              const fallbackIdx = Math.min(idx, nextTabs.length - 1);
              nextActive = nextTabs[fallbackIdx];
            }
          }

          const nextDrafts = { ...state.draftByRoom };
          delete nextDrafts[roomId];
          const nextUi = { ...state.uiByRoom };
          delete nextUi[roomId];

          return {
            openTabs: nextTabs,
            activeTabId: nextActive,
            popupOpen: nextTabs.length > 0 ? state.popupOpen : false,
            draftByRoom: nextDrafts,
            uiByRoom: nextUi,
          };
        }),

      minimizePopup: () =>
        set((state) => (state.openTabs.length > 0 ? { popupOpen: false } : state)),

      restorePopup: (roomId) =>
        set((state) => {
          const targetId =
            roomId && state.openTabs.includes(roomId)
              ? roomId
              : (state.activeTabId ?? state.openTabs[0] ?? null);
          if (!targetId) return state;
          return {
            activeTabId: targetId,
            popupOpen: true,
          };
        }),

      closeAllTabs: () =>
        set({
          openTabs: [],
          activeTabId: null,
          popupOpen: false,
          draftByRoom: {},
          uiByRoom: {},
        }),

      setPopupMode: (mode) => set({ popupMode: mode }),

      upsertTabMeta: (roomId, patch) =>
        set((state) => {
          if (!roomId) return state;
          const existing = state.tabMeta[roomId];
          const merged = mergeTabMeta(existing, roomId, patch);
          if (
            existing &&
            existing.title === merged.title &&
            existing.code === merged.code &&
            existing.partnerName === merged.partnerName &&
            existing.isCreator === merged.isCreator &&
            existing.status === merged.status &&
            existing.milestoneLabel === merged.milestoneLabel &&
            existing.dueText === merged.dueText &&
            existing.unreadCount === merged.unreadCount &&
            existing.hasActionNeeded === merged.hasActionNeeded
          ) {
            return state;
          }
          return {
            tabMeta: {
              ...state.tabMeta,
              [roomId]: merged,
            },
          };
        }),

      setDraft: (roomId, text) =>
        set((state) => {
          if (state.draftByRoom[roomId] === text) return state;
          if (!text && !(roomId in state.draftByRoom)) return state;
          const nextDrafts = { ...state.draftByRoom };
          if (!text) {
            delete nextDrafts[roomId];
          } else {
            nextDrafts[roomId] = text;
          }
          return { draftByRoom: nextDrafts };
        }),

      patchRoomUi: (roomId, patch) =>
        set((state) => {
          const current = state.uiByRoom[roomId] ?? DEFAULT_WORKROOM_UI;
          const next = { ...current, ...patch };
          return {
            uiByRoom: {
              ...state.uiByRoom,
              [roomId]: next,
            },
          };
        }),

      resetRoomUi: (roomId) =>
        set((state) => {
          if (!(roomId in state.uiByRoom)) return state;
          const nextUi = { ...state.uiByRoom };
          delete nextUi[roomId];
          return { uiByRoom: nextUi };
        }),
    }),
    {
      name: 'artora-workroom-tabs-v1',
      storage: createJSONStorage(() => window.sessionStorage),
      partialize: (state) => ({
        openTabs: state.openTabs,
        activeTabId: state.activeTabId,
        popupOpen: state.popupOpen,
        popupMode: state.popupMode,
        tabMeta: state.tabMeta,
        draftByRoom: state.draftByRoom,
        uiByRoom: state.uiByRoom,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
