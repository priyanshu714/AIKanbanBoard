import React, { useEffect, useState } from 'react';
import { X, Trash2, Send, Calendar, User, Sparkles } from 'lucide-react';
import api from '../api';
import { useBoardStore } from '../store/useBoardStore';

const TaskModal = ({ task, onClose }) => {
  const { board, currentUserRole, updateTask, addComment, deleteTask } =
    useBoardStore();

  const canEdit = currentUserRole === 'admin' || currentUserRole === 'member';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [commentText, setCommentText] = useState('');
  const [saving, setSaving] = useState(false);
  const [commenting, setCommenting] = useState(false);

  // Groq AI Breakdown state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiPreview, setAiPreview] = useState(null);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title || '');
    setDescription(task.description || '');
    setPriority(task.priority || 'medium');
    setAssignee(task.assignee?._id || task.assignee || '');
    setDueDate(
      task.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : ''
    );
    setAiPreview(null);
    setAiError('');
  }, [task]);

  if (!task) return null;

  const handleAiBreakdown = async () => {
    if (!title.trim() || aiLoading) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.post('/ai/breakdown', {
        title: title.trim(),
        description,
      });
      setAiPreview(res.data);
    } catch (err) {
      setAiError(err.response?.data?.message || 'Could not generate AI steps');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiSteps = () => {
    if (!aiPreview) return;
    const checklistText = (aiPreview.steps || [])
      .map((step) => `- [ ] ${step}`)
      .join('\n');

    setDescription((prev) =>
      prev.trim() ? `${prev.trim()}\n\n${checklistText}` : checklistText
    );
    if (aiPreview.suggestedPriority) {
      setPriority(aiPreview.suggestedPriority);
    }
    setAiPreview(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim() || !canEdit || saving) return;
    setSaving(true);
    try {
      await updateTask(task._id, {
        title: title.trim(),
        description,
        priority,
        assignee: assignee || null,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !canEdit || commenting) return;
    setCommenting(true);
    try {
      await addComment(task._id, commentText.trim());
      setCommentText('');
    } finally {
      setCommenting(false);
    }
  };

  const handleDelete = async () => {
    if (!canEdit) return;
    await deleteTask(task._id);
    onClose();
  };

  const members = board?.members || [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-tag">Task Details</span>
          <div className="modal-header-actions">
            {canEdit && (
              <button
                type="button"
                onClick={handleAiBreakdown}
                disabled={aiLoading || !title.trim()}
                className="btn-ai"
              >
                <Sparkles size={14} />
                {aiLoading ? 'Thinking...' : 'AI Breakdown'}
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={handleDelete}
                className="btn-danger-icon"
                title="Delete task"
              >
                <Trash2 size={16} />
              </button>
            )}
            <button type="button" onClick={onClose} className="icon-btn">
              <X size={16} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="modal-form">
          {aiError && <p className="error-text">{aiError}</p>}

          {aiPreview && (
            <div className="ai-preview-box">
              <div className="ai-preview-header">
                <span>
                  Suggested Priority: <strong>{aiPreview.suggestedPriority}</strong>
                </span>
                <div className="quick-add-btns">
                  <button
                    type="button"
                    onClick={() => setAiPreview(null)}
                    className="btn-outline"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyAiSteps}
                    className="btn-sm-primary"
                  >
                    Apply Steps
                  </button>
                </div>
              </div>
              <ul className="ai-steps-list">
                {(aiPreview.steps || []).map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="field-group">
            <label>Title</label>
            <input
              type="text"
              value={title}
              disabled={!canEdit}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label>Description</label>
            <textarea
              rows={4}
              value={description}
              disabled={!canEdit}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add acceptance criteria, links, or notes..."
            />
          </div>

          <div className="modal-grid-3">
            <div className="field-group">
              <label>Priority</label>
              <select
                value={priority}
                disabled={!canEdit}
                onChange={(e) => setPriority(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className="field-group">
              <label>
                <User size={13} /> Assignee
              </label>
              <select
                value={assignee}
                disabled={!canEdit}
                onChange={(e) => setAssignee(e.target.value)}
              >
                <option value="">Unassigned</option>
                {members.map((m) => {
                  const u = m.user;
                  const id = u?._id || u;
                  return (
                    <option key={id} value={id}>
                      {u?.name || id} ({m.role})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="field-group">
              <label>
                <Calendar size={13} /> Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                disabled={!canEdit}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {canEdit && (
            <div className="modal-footer-right">
              <button
                type="submit"
                disabled={saving || !title.trim()}
                className="btn-primary"
                style={{ width: 'auto' }}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </form>

        <div className="comments-section">
          <h4>Comments ({task.comments?.length || 0})</h4>

          <div className="comments-list">
            {(task.comments || []).length === 0 ? (
              <p className="unassigned-label">No comments yet.</p>
            ) : (
              task.comments.map((c, idx) => (
                <div key={c._id || idx} className="comment-item">
                  <div className="comment-meta">
                    <span className="comment-author">
                      {c.author?.name || 'Team Member'}
                    </span>
                    <span className="comment-time">
                      {c.createdAt
                        ? new Date(c.createdAt).toLocaleString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                  <p className="comment-body">{c.text}</p>
                </div>
              ))
            )}
          </div>

          {canEdit && (
            <form onSubmit={handleAddComment} className="comment-form">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
              />
              <button
                type="submit"
                disabled={commenting || !commentText.trim()}
                className="btn-dark"
              >
                <Send size={14} />
                Post
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default TaskModal;