'use client';

import React, { useState } from 'react';
import { useUsers } from '@/features/admin/hooks/use-users';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';
import { useLanguage } from '@/context/language-context';
import { UserSanctionActionType } from '@/features/admin/types/user-management.types';
import {
  UserHeader,
  UserTable,
  UserInspectionSection,
  UserSanctionModal,
  UserRolesModal,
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

  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sanctionDialog, setSanctionDialog] = useState<{ open: boolean; actionType: UserSanctionActionType }>({
    open: false,
    actionType: 'Suspend',
  });
  const [rolesDialogOpen, setRolesDialogOpen] = useState(false);

  const handleInspect = (userId: string, targetMode?: 'sanction' | 'roles') => {
    void inspectUser(userId);
    if (targetMode === 'roles') {
      setDrawerOpen(false);
      setRolesDialogOpen(true);
      return;
    }
    if (targetMode === 'sanction') {
      setDrawerOpen(false);
      setSanctionDialog({ open: true, actionType: 'Suspend' });
      return;
    }
    setDrawerOpen(true);
  };

  const openSanction = (actionType: UserSanctionActionType) => setSanctionDialog({ open: true, actionType });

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
        title={selectedUser?.fullName || (selectedUser ? `@${selectedUser.userName}` : '')}
        subtitle={selectedUser ? `@${selectedUser.userName} · ${selectedUser.email}` : ''}
        badge={
          selectedUser ? (
            <StatusBadge
              label={selectedUser.isLockedOut ? (isVie ? 'Đã khoá' : 'Locked') : isVie ? 'Hoạt động' : 'Active'}
              tone={selectedUser.isLockedOut ? 'r' : 'g'}
            />
          ) : undefined
        }
        actions={
          selectedUser
            ? [
                {
                  label: isVie ? 'Phân quyền' : 'Permissions',
                  onClick: () => setRolesDialogOpen(true),
                },
                {
                  label: selectedUser.isLockedOut
                    ? isVie
                      ? 'Gỡ phạt'
                      : 'Lift'
                    : isVie
                      ? 'Xử phạt'
                      : 'Sanction',
                  tone: selectedUser.isLockedOut ? 'primary' : 'dangerfill',
                  onClick: () => openSanction(selectedUser.isLockedOut ? 'Unban' : 'Suspend'),
                },
              ]
            : undefined
        }
      >
        <UserInspectionSection user={selectedUser} isLoading={isDetailLoading} />
      </AdminDrawer>

      <UserSanctionModal
        user={selectedUser}
        open={sanctionDialog.open}
        initialActionType={sanctionDialog.actionType}
        isSubmitting={isSanctionSubmitting}
        onClose={() => setSanctionDialog((prev) => ({ ...prev, open: false }))}
        onSubmit={applySanction}
      />

      <UserRolesModal
        user={selectedUser}
        open={rolesDialogOpen}
        isSubmitting={isRolesSubmitting}
        onClose={() => setRolesDialogOpen(false)}
        onSubmit={updateUserRoles}
      />
    </div>
  );
}

export default UserManagementConsole;
