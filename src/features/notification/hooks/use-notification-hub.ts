'use client';

import { useEffect, useRef, useState } from 'react';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { signalRLogger } from '@/lib/signalr-logger';
import { useAuthStore } from '@/store/use-auth-store';
import { ensureFreshAccessToken } from '@/lib/api-client';
import type { NotificationDto } from '../types/notification.types';
import { notificationHubUrl } from '../services/notification-hub';

/**
 * Nhận thông báo real-time qua `/hubs/notifications` (UC45).
 *
 * Trước đây badge chỉ làm mới mỗi 60 giây; hook này bổ sung đường đẩy tức thời.
 * Polling vẫn giữ làm lưới an toàn khi WebSocket bị chặn (proxy/mạng công ty).
 *
 * Server đẩy vào group `user-{userId}` nên client phải gọi `Subscribe` sau khi nối.
 */
export interface WorkroomMessageEvent {
  roomId: string;
  senderId: string;
  sentAt: string;
}

export interface EventSubmissionChangedEvent {
  eventId: string;
  submissionId: string;
  action: string;
}

/** Giao nhận tranh vật lý của một phiên vừa đổi (địa chỉ nhận, vận đơn, xác nhận...). */
export interface DeliveryUpdatedEvent {
  auctionId: string;
  auctionStatus?: string | null;
  delivery?: unknown;
}

export function useNotificationHub(
  onNotification: (notification: NotificationDto) => void,
  onWorkroomMessage?: (event: WorkroomMessageEvent) => void,
  onEventSubmissionChanged?: (event: EventSubmissionChangedEvent) => void,
  onDeliveryUpdated?: (event: DeliveryUpdatedEvent) => void,
): { connected: boolean } {
  const accessToken = useAuthStore((state) => state.accessToken);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [hubConnected, setHubConnected] = useState(false);

  const handlerRef = useRef(onNotification);
  const workroomHandlerRef = useRef(onWorkroomMessage);
  const submissionHandlerRef = useRef(onEventSubmissionChanged);
  const deliveryHandlerRef = useRef(onDeliveryUpdated);

  // Trạng thái suy ra: chưa đăng nhập thì chắc chắn không có kết nối hub.
  const connected = Boolean(userId && accessToken) && hubConnected;

  useEffect(() => {
    handlerRef.current = onNotification;
  }, [onNotification]);

  useEffect(() => {
    workroomHandlerRef.current = onWorkroomMessage;
  }, [onWorkroomMessage]);

  useEffect(() => {
    submissionHandlerRef.current = onEventSubmissionChanged;
  }, [onEventSubmissionChanged]);

  useEffect(() => {
    deliveryHandlerRef.current = onDeliveryUpdated;
  }, [onDeliveryUpdated]);

  useEffect(() => {
    if (!userId || !accessToken) {
      return;
    }

    const hubUrl = notificationHubUrl();
    if (!hubUrl) return;
    // Chưa cấu hình NEXT_PUBLIC_SIGNALR_URL → bỏ qua, không spam 404 /hubs/...
    if (!hubUrl) {
      return;
    }

    const connection: HubConnection = new HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => ensureFreshAccessToken() })
      .withAutomaticReconnect()
      .configureLogging(signalRLogger)
      .build();

    connection.on('ReceiveNotification', (notification: NotificationDto) => {
      handlerRef.current(notification);
    });

    connection.on('WorkroomMessageReceived', (payload: WorkroomMessageEvent) => {
      workroomHandlerRef.current?.(payload);
    });

    connection.on('EventSubmissionChanged', (payload: EventSubmissionChangedEvent) => {
      submissionHandlerRef.current?.(payload);
    });

    connection.on('DeliveryUpdated', (payload: DeliveryUpdatedEvent) => {
      deliveryHandlerRef.current?.(payload);
    });

    // Cùng group user-{userId} còn nhận cả sự kiện AiReferenceSketchProgress (xử lý bởi
    // kết nối hub riêng trong CreateCommissionModal) — đăng ký no-op ở đây để tránh
    // SignalR log "No client method with the name ... found" trên kết nối này.
    connection.on('AiReferenceSketchProgress', () => {});

    connection.onreconnected(() => {
      setHubConnected(true);
      void connection.invoke('Subscribe').catch(() => undefined);
    });
    connection.onreconnecting(() => setHubConnected(false));
    connection.onclose(() => setHubConnected(false));

    let active = true;
    const startPromise = connection
      .start()
      .then(() => connection.invoke('Subscribe'))
      .then(() => {
        if (active) setHubConnected(true);
      })
      .catch(() => {
        // Không nối được hub thì badge vẫn chạy bằng polling — không làm phiền người dùng.
        if (active) setHubConnected(false);
      });

    return () => {
      active = false;
      // Đợi start() xong rồi mới stop() — gọi stop() khi đang negotiate (StrictMode
      // double-invoke effect ở dev) làm SignalR log lỗi "stopped during negotiation".
      void startPromise.finally(() => connection.stop().catch(() => undefined));
    };
  }, [userId, accessToken]);

  return { connected };
}
