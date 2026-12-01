import React, { useEffect, useState } from 'react';
import { X, History, Sparkles, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import api from '../api';
import { useBoardStore } from '../store/useBoardStore';

const ActivityLog = ({ isOpen, onClose }) => {
  const { board, activities } = useBoardStore();

  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setSummary(null);
      setSummaryError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSummarize = async () => {
    if (!board?._id || summaryLoading) return;
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const res = await api.post('/ai/summary', { boardId: board._id });
      setSummary(res.data);
    } catch (err) {
      setSummaryError(
        err.response?.data?.message || 'Could not summarize board activity'
      );
    } finally {
      setSummaryLoading(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="drawer-title">
            <History size={16} color="#10b981" />
            <h3>Activity Audit Log</h3>
          </div>

          <div className="modal-header-actions">
            <button
              type="button"
              onClick={handleSummarize}
              disabled={summaryLoading}
              className="btn-ai"
            >
              <Sparkles size={13} />
              {summaryLoading ? 'Summarizing...' : 'AI Summary'}
            </button>

            <button type="button" onClick={onClose} className="icon-btn">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {summaryError && <p className="error-text">{summaryError}</p>}

          {summary && (
            <div className="ai-summary-card">
              <div className="ai-summary-top">
                <span className="ai-summary-badge">
                  <Sparkles size={12} />
                  AI Standup Summary
                </span>
                <button
                  type="button"
                  onClick={() => setSummary(null)}
                  className="icon-btn"
                  title="Dismiss summary"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="ai-mini-card overview">
                <p className="ai-summary-overview">{summary.overview}</p>
              </div>

              <div className="ai-mini-card done">
                <div className="ai-mini-head">
                  <CheckCircle2 size={13} />
                  <span>Completed</span>
                </div>
                {summary.completed?.length > 0 ? (
                  <ul className="ai-summary-list">
                    {summary.completed.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="ai-mini-empty">No completed tasks yet</span>
                )}
              </div>

              <div className="ai-mini-card progress">
                <div className="ai-mini-head">
                  <Clock size={13} />
                  <span>In Progress</span>
                </div>
                {summary.inProgress?.length > 0 ? (
                  <ul className="ai-summary-list">
                    {summary.inProgress.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="ai-mini-empty">Nothing in progress</span>
                )}
              </div>

              <div className="ai-mini-card blocker">
                <div className="ai-mini-head">
                  <AlertTriangle size={13} />
                  <span>Attention / Overdue</span>
                </div>
                {summary.blockers?.length > 0 ? (
                  <ul className="ai-summary-list">
                    {summary.blockers.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="ai-mini-empty">No blockers or overdue items</span>
                )}
              </div>
            </div>
          )}

          {activities.length === 0 ? (
            <p className="unassigned-label">
              No activity recorded on this board yet.
            </p>
          ) : (
            activities.map((item) => (
              <div key={item._id} className="activity-item">
                <p className="activity-msg">{item.message}</p>
                <div className="activity-meta">
                  <span>{item.actor?.name || 'System'}</span>
                  <span>
                    {item.createdAt
                      ? new Date(item.createdAt).toLocaleString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};

export default ActivityLog;