'use client';

import React, { useMemo, useState } from 'react';
import { ShieldCheck, Clock, Crown, UserCheck, Edit2, UserX, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import {
  AdminDataTable,
  AdminModal,
  StatusBadge,
  type AdminDataTableLabels,
  type AdminTableColumn,
  type AdminTableTab,
} from '@/features/admin/components/shared';

export interface JuryPermissionMember {
  id: string;
  name: string;
  role: 'Head Jury' | 'Jury';
  status: 'Confirmed' | 'Pending';
  email?: string;
}

interface PermissionsTableProps {
  members: JuryPermissionMember[];
  onUpdateRole?: (memberId: string, newRole: 'Head Jury' | 'Jury') => void;
  onRemoveMember?: (memberId: string) => void;
  isJudgingPhaseActive?: boolean;
  loading?: boolean;
}

export function PermissionsTable({
  members,
  onUpdateRole,
  onRemoveMember,
  isJudgingPhaseActive = false,
  loading = false,
}: PermissionsTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | 'Head Jury' | 'Jury'>('All');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [editingMember, setEditingMember] = useState<JuryPermissionMember | null>(null);
  const [editRole, setEditRole] = useState<'Head Jury' | 'Jury'>('Jury');
  const [replacementHeadJuryId, setReplacementHeadJuryId] = useState<string>('');
  const [replacementSearch, setReplacementSearch] = useState<string>('');
  const [replacementDropdownOpen, setReplacementDropdownOpen] = useState<boolean>(false);
  const [memberToRemove, setMemberToRemove] = useState<JuryPermissionMember | null>(null);

  const headJuryCount = useMemo(() => members.filter((m) => m.role === 'Head Jury').length, [members]);

  const replacementCandidates = useMemo(
    () =>
      members.filter(
        (m) => m.status === 'Confirmed' && m.id !== editingMember?.id && m.role !== 'Head Jury'
      ),
    [members, editingMember]
  );

  const filteredReplacementCandidates = useMemo(() => {
    const q = replacementSearch.trim().toLowerCase();
    if (!q) return replacementCandidates;
    return replacementCandidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [replacementCandidates, replacementSearch]);

  const selectedReplacement = useMemo(
    () => replacementCandidates.find((c) => c.id === replacementHeadJuryId) ?? null,
    [replacementCandidates, replacementHeadJuryId]
  );

  const isDemotingSoleHeadJury =
    editingMember?.role === 'Head Jury' && editRole === 'Jury' && headJuryCount <= 1;

  const handleOpenEdit = (member: JuryPermissionMember) => {
    if (isJudgingPhaseActive) {
      toast.error(
        isVie
          ? 'Không thể chỉnh sửa vai trò giám khảo sau khi giai đoạn chấm thi đã bắt đầu.'
          : 'Cannot edit jury role once the judging phase has started.'
      );
      return;
    }
    setEditingMember(member);
    setEditRole(member.role);
    setReplacementHeadJuryId('');
    setReplacementSearch('');
    setReplacementDropdownOpen(false);
  };

  const handleOpenRemove = (member: JuryPermissionMember) => {
    if (isJudgingPhaseActive) {
      toast.error(
        isVie
          ? 'Không thể xóa thành viên ban giám khảo sau khi giai đoạn chấm thi đã bắt đầu.'
          : 'Cannot remove jury member once the judging phase has started.'
      );
      return;
    }
    setMemberToRemove(member);
  };

  const handleSaveRole = () => {
    if (editingMember && onUpdateRole) {
      if (isDemotingSoleHeadJury) {
        if (!replacementHeadJuryId) return;
        onUpdateRole(replacementHeadJuryId, 'Head Jury');
      } else {
        onUpdateRole(editingMember.id, editRole);
      }
    }
    setEditingMember(null);
  };

  const handleConfirmRemove = () => {
    if (memberToRemove && onRemoveMember) {
      onRemoveMember(memberToRemove.id);
    }
    setMemberToRemove(null);
  };
  const juryCount = useMemo(() => members.filter((m) => m.role === 'Jury').length, [members]);

  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      if (roleFilter !== 'All' && member.role !== roleFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = member.name.toLowerCase().includes(q);
        const matchEmail = (member.email || '').toLowerCase().includes(q);
        return matchName || matchEmail;
      }
      return true;
    });
  }, [members, roleFilter, searchQuery]);

  const paginatedMembers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredMembers.slice(start, start + pageSize);
  }, [filteredMembers, page, pageSize]);

  const tabs: AdminTableTab[] = [
    { key: 'All', label: isVie ? 'Tất cả' : 'All', count: members.length },
    { key: 'Head Jury', label: isVie ? 'Trưởng ban' : 'Head Jury', count: headJuryCount },
    { key: 'Jury', label: isVie ? 'Giám khảo' : 'Jury', count: juryCount },
  ];

  const tableLabels: Partial<AdminDataTableLabels> = isVie
    ? {
      results: 'thành viên',
      noResults: '0 thành viên',
      loading: 'Đang tải…',
      prevPage: 'Trang trước',
      nextPage: 'Trang sau',
      range: (from, to, total) => `${from}–${to} trên ${total.toLocaleString('vi-VN')}`,
      page: (p, total) => `Trang ${p} / ${total}`,
    }
    : {
      results: 'members',
      noResults: '0 members',
      loading: 'Loading…',
      prevPage: 'Previous',
      nextPage: 'Next',
      range: (from, to, total) => `${from}–${to} of ${total.toLocaleString('en-US')}`,
      page: (p, total) => `Page ${p} of ${total}`,
    };

  const columns: AdminTableColumn<JuryPermissionMember>[] = [
    {
      key: 'member',
      label: isVie ? 'Thành viên' : 'Member',
      render: (member) => (
        <div>
          <div className="t-main">{member.name}</div>
          {member.email ? <div className="t-sub">{member.email}</div> : null}
        </div>
      ),
    },
    {
      key: 'role',
      label: isVie ? 'Vai trò' : 'Role',
      render: (member) => (
        <StatusBadge
          tone={member.role === 'Head Jury' ? 'o' : 'b'}
          label={
            <span className="inline-flex items-center gap-1">
              {member.role === 'Head Jury' ? <Crown size={11} /> : <UserCheck size={11} />}
              {member.role === 'Head Jury' ? (isVie ? 'Trưởng ban' : 'Head Jury') : (isVie ? 'Giám khảo' : 'Jury')}
            </span>
          }
        />
      ),
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (member) => (
        <StatusBadge
          tone={member.status === 'Confirmed' ? 'g' : 'o'}
          label={
            <span className="inline-flex items-center gap-1">
              {member.status === 'Confirmed' ? <ShieldCheck size={11} /> : <Clock size={11} />}
              {member.status === 'Confirmed' ? (isVie ? 'Đã xác nhận' : 'Confirmed') : (isVie ? 'Chờ chấp nhận' : 'Pending')}
            </span>
          }
        />
      ),
    },
    {
      key: 'actions',
      label: isVie ? 'Thao tác' : 'Actions',
      render: (member) => (
        <div className="flex items-center justify-end gap-2">
          {member.status === 'Confirmed' ? (
            <button
              type="button"
              className="btn sm"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenEdit(member);
              }}
            >
              <Edit2 size={12} />
              {isVie ? 'Đổi vai trò' : 'Edit Role'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn sm danger"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenRemove(member);
            }}
            title={
              member.status === 'Pending'
                ? isVie
                  ? 'Hủy lời mời'
                  : 'Cancel Invitation'
                : isVie
                  ? 'Xóa thành viên'
                  : 'Remove Member'
            }
          >
            <UserX size={12} />
            {member.status === 'Pending'
              ? isVie
                ? 'Hủy mời'
                : 'Cancel Invite'
              : isVie
                ? 'Xóa'
                : 'Remove'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <AdminDataTable<JuryPermissionMember>
        title={isVie ? 'Quyền hạn Ban giám khảo' : 'Jury Panel Permissions'}
        rows={paginatedMembers}
        rowKey={(m) => m.id}
        columns={columns}
        totalCount={filteredMembers.length}
        tabs={tabs}
        activeTab={roleFilter}
        onTabChange={(k) => {
          setRoleFilter(k as 'All' | 'Head Jury' | 'Jury');
          setPage(1);
        }}
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPage(1);
        }}
        searchPlaceholder={isVie ? 'Tìm giám khảo theo tên hoặc email…' : 'Search jury member by name or email…'}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        loading={loading}
        emptyTitle={
          members.length === 0
            ? isVie
              ? 'Chưa có thành viên ban giám khảo nào được phân công.'
              : 'No jury members assigned yet.'
            : isVie
              ? 'Không tìm thấy giám khảo phù hợp.'
              : 'No jury members found.'
        }
        emptyHint={
          isVie
            ? 'Sử dụng bảng mời bên cạnh để thêm thành viên vào ban giám khảo.'
            : 'Use the invite panel on the right to add members to the jury panel.'
        }
        labels={tableLabels}
      />

      {/* Edit Role Modal */}
      <AdminModal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={isVie ? 'Chỉnh sửa vai trò Giám khảo' : 'Edit Jury Role'}
        description={
          editingMember ? (
            isVie ? (
              <>
                Thay đổi quyền hạn cho <strong>{editingMember.name}</strong> ({editingMember.email || 'Không có email'}).
              </>
            ) : (
              <>
                Change permissions for <strong>{editingMember.name}</strong> ({editingMember.email || 'No email'}).
              </>
            )
          ) : undefined
        }
        cancelLabel={isVie ? 'Hủy' : 'Cancel'}
        confirmLabel={isVie ? 'Lưu thay đổi' : 'Save Changes'}
        confirmTone="primary"
        confirmDisabled={isDemotingSoleHeadJury && !replacementHeadJuryId}
        onConfirm={handleSaveRole}
      >
        <div className="space-y-4">
          <div className="box soft">
            <div className="flex items-start gap-2">
              <Info size={14} style={{ marginTop: 2, flexShrink: 0, color: 'var(--accent)' }} />
              <span className="text-xs" style={{ color: 'var(--muted)', lineHeight: 1.5 }}>
                {isVie
                  ? 'Chỉ được phép thay đổi vai trò trước khi giai đoạn chấm thi bắt đầu (JudgingStartAt).'
                  : 'Role changes are allowed only before the judging phase starts (JudgingStartAt).'}
              </span>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>{isVie ? 'Chọn vai trò' : 'Select Role'}</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEditRole('Jury')}
                className={`btn ${editRole === 'Jury' ? 'primary' : ''}`}
                style={{ justifyContent: 'center' }}
              >
                <UserCheck size={14} />
                {isVie ? 'Giám khảo' : 'Jury'}
              </button>
              <button
                type="button"
                onClick={() => setEditRole('Head Jury')}
                className={`btn ${editRole === 'Head Jury' ? 'primary' : ''}`}
                style={{ justifyContent: 'center' }}
              >
                <Crown size={14} />
                {isVie ? 'Trưởng ban' : 'Head Jury'}
              </button>
            </div>
          </div>

          {isDemotingSoleHeadJury && (
            <div className="field" style={{ marginBottom: 0 }}>
              <label>{isVie ? 'Chọn Trưởng ban mới thay thế' : 'Select Replacement Head Jury'}</label>
              {replacementCandidates.length > 0 ? (
                <div className="relative">
                  <input
                    type="text"
                    className="inp"
                    style={{ width: '100%' }}
                    placeholder={
                      isVie
                        ? 'Tìm giám khảo theo tên hoặc email…'
                        : 'Search confirmed jury by name or email…'
                    }
                    value={
                      selectedReplacement && !replacementDropdownOpen
                        ? `${selectedReplacement.name}${selectedReplacement.email ? ` (${selectedReplacement.email})` : ''}`
                        : replacementSearch
                    }
                    onFocus={() => {
                      setReplacementDropdownOpen(true);
                      if (selectedReplacement) {
                        setReplacementSearch('');
                      }
                    }}
                    onChange={(e) => {
                      setReplacementSearch(e.target.value);
                      setReplacementHeadJuryId('');
                      setReplacementDropdownOpen(true);
                    }}
                  />
                  {replacementDropdownOpen && (
                    <div
                      className="mt-1 max-h-44 overflow-y-auto rounded-lg border shadow-md"
                      style={{
                        background: 'var(--card)',
                        borderColor: 'var(--line)',
                      }}
                    >
                      {filteredReplacementCandidates.length > 0 ? (
                        filteredReplacementCandidates.map((cand) => {
                          const isSelected = cand.id === replacementHeadJuryId;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => {
                                setReplacementHeadJuryId(cand.id);
                                setReplacementSearch('');
                                setReplacementDropdownOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer"
                              style={{
                                background: isSelected ? 'var(--accent-soft)' : 'transparent',
                                color: 'var(--ink)',
                              }}
                            >
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{cand.name}</div>
                                {cand.email && (
                                  <div className="truncate" style={{ color: 'var(--muted)', fontSize: 11 }}>
                                    {cand.email}
                                  </div>
                                )}
                              </div>
                              <Crown size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-3 py-2.5 text-xs" style={{ color: 'var(--muted)' }}>
                          {isVie ? 'Không tìm thấy giám khảo phù hợp.' : 'No matching jury member found.'}
                        </div>
                      )}
                    </div>
                  )}
                  <p className="text-xs mt-1.5 mb-0" style={{ color: 'var(--muted)', lineHeight: 1.45 }}>
                    {isVie
                      ? 'Thành viên được chọn sẽ trở thành Trưởng ban mới và Trưởng ban hiện tại sẽ chuyển thành Giám khảo.'
                      : 'The selected member will become the new Head Jury and the current Head Jury will become a Jury member.'}
                  </p>
                </div>
              ) : (
                <div className="box soft text-xs" style={{ color: 'var(--red)', lineHeight: 1.45 }}>
                  {isVie
                    ? 'Chưa có giám khảo đã xác nhận nào khác để thay thế. Hãy mời và xác nhận thêm ít nhất 1 giám khảo trước khi chuyển vai trò.'
                    : 'No other confirmed jury members are available to take over. Confirm at least one more jury member first.'}
                </div>
              )}
            </div>
          )}

          {editingMember?.role === 'Jury' && editRole === 'Head Jury' && headJuryCount > 0 && (
            <div className="box soft text-xs" style={{ color: 'var(--muted)', lineHeight: 1.45 }}>
              {isVie
                ? 'Trưởng ban giám khảo hiện tại sẽ tự động chuyển thành Giám khảo khi bạn lưu thay đổi.'
                : 'The current Head Jury will automatically become a regular Jury member when you save.'}
            </div>
          )}
        </div>
      </AdminModal>

      {/* Remove Member Confirmation Modal */}
      <AdminModal
        open={Boolean(memberToRemove)}
        onClose={() => setMemberToRemove(null)}
        title={
          memberToRemove?.status === 'Pending'
            ? isVie
              ? 'Hủy lời mời Giám khảo'
              : 'Cancel Jury Invitation'
            : isVie
              ? 'Xóa khỏi Ban giám khảo'
              : 'Remove Jury Member'
        }
        description={
          memberToRemove ? (
            memberToRemove.status === 'Pending' ? (
              isVie ? (
                <>
                  Bạn có chắc chắn muốn hủy lời mời tham gia ban giám khảo gửi tới <strong>{memberToRemove.name}</strong> không?
                </>
              ) : (
                <>
                  Are you sure you want to cancel the pending jury invitation sent to <strong>{memberToRemove.name}</strong>?
                </>
              )
            ) : isVie ? (
              <>
                Bạn có chắc chắn muốn xóa <strong>{memberToRemove.name}</strong> khỏi Ban giám khảo không? Thành viên này sẽ không còn quyền truy cập nhiệm vụ chấm thi cho sự kiện này.
              </>
            ) : (
              <>
                Are you sure you want to remove <strong>{memberToRemove.name}</strong> from the Jury Panel? They will no longer have access to evaluation tasks for this event.
              </>
            )
          ) : undefined
        }
        cancelLabel={isVie ? 'Giữ lại' : 'Keep'}
        confirmLabel={
          memberToRemove?.status === 'Pending'
            ? isVie
              ? 'Hủy lời mời'
              : 'Cancel Invitation'
            : isVie
              ? 'Xóa thành viên'
              : 'Remove Member'
        }
        confirmTone="dangerfill"
        onConfirm={handleConfirmRemove}
      >
        {memberToRemove ? (
          <div className="box soft">
            <div className="kv">
              <span>{isVie ? 'Thành viên' : 'Member'}</span>
              <strong>{memberToRemove.name}</strong>
            </div>
            {memberToRemove.email ? (
              <div className="kv">
                <span>Email</span>
                <strong>{memberToRemove.email}</strong>
              </div>
            ) : null}
            <div className="kv">
              <span>{isVie ? 'Vai trò' : 'Role'}</span>
              <strong>
                {memberToRemove.role === 'Head Jury'
                  ? isVie
                    ? 'Trưởng ban'
                    : 'Head Jury'
                  : isVie
                    ? 'Giám khảo'
                    : 'Jury'}
              </strong>
            </div>
          </div>
        ) : null}
      </AdminModal>
    </>
  );
}
