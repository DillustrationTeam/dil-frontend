'use client';

import { useEffect, useRef, useState } from 'react';
import { HubConnection, HubConnectionBuilder, HubConnectionState } from '@microsoft/signalr';
import { signalRLogger } from '@/lib/signalr-logger';
import { useAuthStore } from '@/store/use-auth-store';
import { ensureFreshAccessToken as getSignalRAccessToken } from '@/lib/api-client';
import { auctionHubUrl } from '../services/auction-hub';
import type {
  AuctionExtendedPayload,
  AuctionStatusChangedPayload,
  BidPlacedPayload,
  DeliveryUpdatedPayload,
} from '../types/auction.types';

export type AuctionHubStatus = 'connecting' | 'connected' | 'disconnected';

export interface AuctionHubCallbacks {
  onBidPlaced?: (payload: BidPlacedPayload) => void;
  onAuctionExtended?: (payload: AuctionExtendedPayload) => void;
  onStatusChanged?: (payload: AuctionStatusChangedPayload) => void;
  onAuctionStarted?: (payload: AuctionStatusChangedPayload) => void;
  onAuctionEnded?: (payload: AuctionStatusChangedPayload) => void;
  onAuctionSettled?: (payload: AuctionStatusChangedPayload) => void;
  /** Giao nhận tranh vật lý vừa đổi (địa chỉ nhận, vận đơn, xác nhận, khiếu nại...). */
  onDeliveryUpdated?: (payload: DeliveryUpdatedPayload) => void;
  /** Gọi đúng 1 lần sau khi reconnect thành công để refetch dữ liệu mới nhất */
  onReconnectedRefetch?: () => void;
}

interface InternalHubState {
  auctionId: string;
  status: AuctionHubStatus;
}

/**
 * SignalR mặc định chỉ thử reconnect 4 lần (~1 phút) rồi bỏ hẳn. Mất mạng lâu hơn
 * (hoặc server deploy ngủ/thức) là trang đứng im đến khi người dùng F5, nên giãn dần
 * tối đa 30 giây và thử tiếp trong 5 phút; sau đó hook tự dựng lại kết nối mới.
 */
const auctionHubRetryPolicy = {
  nextRetryDelayInMilliseconds: (ctx: { previousRetryCount: number; elapsedMilliseconds: number }) => {
    if (ctx.elapsedMilliseconds > 5 * 60 * 1000) return null;
    return Math.min(30_000, 1_000 * 2 ** Math.min(ctx.previousRetryCount, 5));
  },
};

export function useAuctionHub(
  auctionId: string | null | undefined,
  callbacks: AuctionHubCallbacks,
): { status: AuctionHubStatus } {
  const accessToken = useAuthStore((state) => state.accessToken);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const hasSession = Boolean(userId && accessToken);
  const [hubState, setHubState] = useState<InternalHubState>({
    auctionId: auctionId ?? '',
    status: 'connecting',
  });
  const [reconnectTick, setReconnectTick] = useState(0);

  const callbacksRef = useRef(callbacks);
  const processedBidIdsRef = useRef(new Set<string>());

  // Trạng thái suy ra (derived state) để tránh setState đồng bộ trong effect
  const status: AuctionHubStatus = !auctionId || !hasSession
    ? 'disconnected'
    : hubState.auctionId === auctionId
      ? hubState.status
      : 'connecting';

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  useEffect(() => {
    if (!auctionId || !hasSession) {
      return;
    }

    let active = true;
    let connection: HubConnection | null = null;
    let retryTimer: number | null = null;
    const updateStatus = (next: AuctionHubStatus) => {
      if (active) setHubState({ auctionId, status: next });
    };
    const scheduleRebuild = () => {
      if (!active || typeof window === 'undefined') return;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (active) setReconnectTick((n) => n + 1);
      }, 5000);
    };

    const startConnection = async () => {
      try {
        await getSignalRAccessToken();
        if (!active) return;

        const hubUrl = auctionHubUrl();
    // Chưa cấu hình NEXT_PUBLIC_SIGNALR_URL → bỏ qua, không spam 404 /hubs/...
    if (!hubUrl) {
      return;
    }

    const hubConnection: HubConnection = new HubConnectionBuilder()
          .withUrl(hubUrl, { accessTokenFactory: getSignalRAccessToken })
          .withAutomaticReconnect(auctionHubRetryPolicy)
          .configureLogging(signalRLogger)
          .build();
        connection = hubConnection;

        // 1. Lắng nghe BidPlaced với Deduplicate theo bidId
        hubConnection.on('BidPlaced', (payload: BidPlacedPayload) => {
          if (payload?.bid?.bidId) {
            if (processedBidIdsRef.current.has(payload.bid.bidId)) {
              return; // Skip duplicate event
            }
            processedBidIdsRef.current.add(payload.bid.bidId);
          }
          callbacksRef.current.onBidPlaced?.(payload);
        });

        // 2. Lắng nghe AuctionExtended
        hubConnection.on('AuctionExtended', (payload: AuctionExtendedPayload) => {
          callbacksRef.current.onAuctionExtended?.(payload);
        });

        // 3. Lắng nghe AuctionStatusChanged và Map sang 3 sub-event
        hubConnection.on('AuctionStatusChanged', (payload: AuctionStatusChangedPayload) => {
          callbacksRef.current.onStatusChanged?.(payload);

          if (payload?.status === 'Active') {
            callbacksRef.current.onAuctionStarted?.(payload);
          } else if (payload?.status === 'Ended') {
            callbacksRef.current.onAuctionEnded?.(payload);
          } else if (payload?.status === 'Settled') {
            callbacksRef.current.onAuctionSettled?.(payload);
          }
        });

        // 4. Lắng nghe DeliveryUpdated (giao nhận vật lý đổi từ phía đối phương)
        hubConnection.on('DeliveryUpdated', (payload: DeliveryUpdatedPayload) => {
          callbacksRef.current.onDeliveryUpdated?.(payload);
        });

        // Handle reconnect logic
        hubConnection.onreconnecting(() => updateStatus('connecting'));
        hubConnection.onreconnected(() => {
          updateStatus('connected');
          hubConnection
            .invoke('JoinAuction', auctionId)
            .then(() => callbacksRef.current.onReconnectedRefetch?.())
            .catch(() => undefined);
        });
        hubConnection.onclose(() => {
          updateStatus('disconnected');
          // Hết lượt tự reconnect của SignalR → dựng kết nối mới thay vì bỏ hẳn.
          scheduleRebuild();
        });

        await hubConnection.start();
        if (!active) return;
        await hubConnection.invoke('JoinAuction', auctionId);
        updateStatus('connected');
      } catch {
        updateStatus('disconnected');
        scheduleRebuild();
      }
    };

    const startPromise = startConnection();

    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      // Đợi kết nối khởi động xong trước khi đóng để giữ cách xử lý StrictMode của develop.
      void startPromise.finally(async () => {
        if (connection?.state === HubConnectionState.Connected) {
          await connection.invoke('LeaveAuction', auctionId).catch(() => undefined);
        }
        if (connection) await connection.stop().catch(() => undefined);
      });
    };
  }, [auctionId, userId, hasSession, reconnectTick]);

  return { status };
}
