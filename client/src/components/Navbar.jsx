import React, { useState } from "react";
import {
  Search,
  History,
  UserPlus,
  LogOut,
  Users,
  RotateCcw,
} from "lucide-react";
import { useBoardStore } from "../store/useBoardStore";

const Navbar = ({
  currentUser,
  boards = [],
  activeBoardId,
  onSelectBoard,
  onLogout,
  onToggleActivity,
}) => {
  const {
    board,
    filters,
    onlineUsers,
    currentUserRole,
    setFilter,
    resetFilters,
    inviteMember,
    updateMemberRole,
  } = useBoardStore();

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("member");
  const [inviteMsg, setInviteMsg] = useState("");
  const [inviteErr, setInviteErr] = useState("");

  const isAdmin = currentUserRole === "admin";
  const hasActiveFilter =
    filters.priority !== "all" ||
    filters.assignee !== "all" ||
    filters.search.trim() !== "";

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (!board?._id || !inviteEmail.trim()) return;
    setInviteMsg("");
    setInviteErr("");
    try {
      await inviteMember(board._id, inviteEmail.trim(), inviteRole);
      setInviteMsg(`Invited ${inviteEmail.trim()} as ${inviteRole}`);
      setInviteEmail("");
    } catch (err) {
      setInviteErr(err.response?.data?.message || "Could not invite member");
    }
  };

  return (
    <>
      <header className="navbar">
        <div className="navbar-top">
          <div className="navbar-brand">
            {boards.length > 1 ? (
              <select
                value={activeBoardId || board?._id || ""}
                onChange={(e) => onSelectBoard?.(e.target.value)}
                className="filter-select"
                style={{ fontWeight: 700, color: "#ecfdf5" }}
                title="Switch board"
              >
                {boards.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.title}
                  </option>
                ))}
              </select>
            ) : (
              <h1>{board?.title || "Kanban Board"}</h1>
            )}
            <span className="role-badge">{currentUserRole}</span>
          </div>

          <div className="navbar-actions">
            <div
              className="online-indicator"
              title={
                onlineUsers.length > 0
                  ? onlineUsers.map((u) => u.name).join(", ")
                  : "No active viewers"
              }
            >
              <span className="online-dot" />
              <span>{onlineUsers.length} online</span>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setInviteMsg("");
                  setInviteErr("");
                  setShowInviteModal(true);
                }}
                className="btn-outline"
              >
                <UserPlus size={14} />
                Members
              </button>
            )}

            <button
              type="button"
              onClick={onToggleActivity}
              className="btn-outline"
            >
              <History size={14} />
              Activity
            </button>

            <span className="divider-v" />

            <div
              className="user-profile-chip"
              title={currentUser?.name || "User"}
            >
              <span className="user-logo-circle" aria-hidden="true">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="7" height="18" rx="1.5" />
                  <rect x="14" y="3" width="7" height="11" rx="1.5" />
                </svg>
              </span>
              <span className="user-name">{currentUser?.name}</span>
            </div>

            <button type="button" onClick={onLogout} className="btn-logout">
              <LogOut size={14} />
              Logout
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <div className="search-box">
            <Search className="search-icon" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilter("search", e.target.value)}
              placeholder="Search tasks..."
            />
          </div>

          <select
            value={filters.priority}
            onChange={(e) => setFilter("priority", e.target.value)}
            className="filter-select"
          >
            <option value="all">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>

          <select
            value={filters.assignee}
            onChange={(e) => setFilter("assignee", e.target.value)}
            className="filter-select"
          >
            <option value="all">All Assignees</option>
            {(board?.members || []).map((m) => {
              const u = m.user;
              const id = u?._id || u;
              return (
                <option key={id} value={id}>
                  {u?.name || id}
                </option>
              );
            })}
          </select>

          {hasActiveFilter && (
            <button type="button" onClick={resetFilters} className="btn-reset">
              <RotateCcw size={13} />
              Reset
            </button>
          )}
        </div>
      </header>

      {showInviteModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowInviteModal(false)}
        >
          <div
            className="modal-panel small"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header" style={{ padding: "0 0 12px" }}>
              <div className="drawer-title">
                <Users size={16} color="#10b981" />
                <h3>Workspace Members & Roles</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="icon-btn"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleInviteSubmit}
              style={{
                marginTop: 12,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div className="invite-row">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@example.com"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button type="submit" className="btn-sm-primary">
                  Invite
                </button>
              </div>
              {inviteMsg && <p className="success-text">{inviteMsg}</p>}
              {inviteErr && <p className="error-text">{inviteErr}</p>}
            </form>

            <div className="members-list">
              {(board?.members || []).map((m) => {
                const u = m.user;
                const uid = u?._id || u;
                const ownerId = (board?.owner?._id || board?.owner)?.toString();
                const isOwner = ownerId === uid?.toString();
                return (
                  <div key={uid} className="member-row">
                    <div>
                      <p className="member-name">{u?.name}</p>
                      <p className="member-email">{u?.email}</p>
                    </div>
                    {isOwner ? (
                      <span className="owner-tag">Owner</span>
                    ) : (
                      <select
                        value={m.role}
                        onChange={(e) =>
                          updateMemberRole(board._id, uid, e.target.value)
                        }
                        className="filter-select"
                      >
                        <option value="admin">Admin</option>
                        <option value="member">Member</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
