'use client';

import React, { useState } from 'react';
import { useUsers } from '@/features/admin/hooks/use-users';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import {
  UserHeader,
  UserTable,
  UserInspectionSection,
} from './components';

export function UserManagementConsole() {
  const {
    items,
    meta,
    filters,
    selectedUser,
    isUsersLoading,
    isDetailLoading,
    isSanctionSubmitting,
    isRolesSubmitting,
    usersError,
    loadUsers,
    inspectUser,
    clearSelectedUser,
    setSearchFilter,
    setRoleFilter,
    setStatusFilter,
    setPage,
    applySanction,
    updateUserRoles,
  } = useUsers();

  const [activeActionMode, setActiveActionMode] = useState<'sanction' | 'roles'>('sanction');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleInspect = (userId: string, targetMode?: 'sanction' | 'roles') => {
    void inspectUser(userId);
    setDrawerOpen(true);
    if (targetMode) {
      setActiveActionMode(targetMode);
    }
  };

  return (
    <div className="wrap">
      <UserHeader
        activeCount={meta.activeCount}
        lockedCount={meta.lockedCount}
        totalCount={meta.totalCount}
        activeStatus={filters.status}
        activeRole={filters.role}
        searchQuery={filters.search}
        isLoading={isUsersLoading}
        onStatusChange={setStatusFilter}
        onRoleChange={setRoleFilter}
        onSearchChange={setSearchFilter}
        onRefresh={() => void loadUsers()}
      />

      <UserTable
        items={items}
        meta={meta}
        selectedUserId={selectedUser?.id ?? null}
        isLoading={isUsersLoading}
        error={usersError}
        onInspect={handleInspect}
        onPageChange={setPage}
      />

      <AdminDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          clearSelectedUser();
        }}
        wide
        title={selectedUser ? `@${selectedUser.userName}` : ''}
        subtitle={selectedUser?.email}
      >
        <UserInspectionSection
          user={selectedUser}
          activeActionMode={activeActionMode}
          onActionModeChange={setActiveActionMode}
          isLoading={isDetailLoading}
          isSanctionSubmitting={isSanctionSubmitting}
          isRolesSubmitting={isRolesSubmitting}
          onApplySanction={applySanction}
          onUpdateRoles={updateUserRoles}
        />
      </AdminDrawer>
    </div>
  );
}

export default UserManagementConsole;
