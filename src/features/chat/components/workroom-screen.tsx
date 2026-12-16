'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useWorkroomTabsStore } from '../store/use-workroom-tabs-store';
import { WorkroomRoomView } from './workroom/workroom-room-view';

interface WorkroomScreenProps {
  roomId: string;
  userId?: string | null;
}

export function WorkroomScreen({ roomId, userId }: WorkroomScreenProps) {
  const router = useRouter();
  const openRoomTab = useWorkroomTabsStore((s) => s.openRoomTab);

  return (
    <div className="artora-wr">
      <div className="wr-standalone">
        <WorkroomRoomView
          key={roomId}
          roomId={roomId}
          userId={userId}
          mode="standalone"
          onOpenPopupView={() => {
            openRoomTab(roomId);
            router.push('/workroom');
          }}
        />
      </div>
    </div>
  );
}
