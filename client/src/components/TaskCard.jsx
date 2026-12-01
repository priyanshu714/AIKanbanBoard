import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, MessageSquare } from 'lucide-react';

const TaskCard = ({ task, onSelect, isOverlay = false, disabled = false }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task._id,
    data: { type: 'task', task },
    disabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const formattedDate = task.dueDate
    ? new Date(task.dueDate).toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
      })
    : null;

  const isOverdue =
    task.dueDate &&
    task.columnId !== 'done' &&
    new Date(task.dueDate) < new Date();

  const initials = task.assignee?.name
    ? task.assignee.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : null;

  const cardClasses = [
    'task-card',
    isOverlay ? 'is-overlay' : '',
    isDragging ? 'is-dragging' : '',
    disabled ? 'is-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => {
        if (!isDragging && onSelect) onSelect(task);
      }}
      className={cardClasses}
    >
      <div>
        <span className={`priority-badge priority-${task.priority || 'medium'}`}>
          {task.priority}
        </span>
      </div>

      <h4 className="task-title">{task.title}</h4>

      {task.description && <p className="task-desc">{task.description}</p>}

      <div className="task-footer">
        <div className="task-meta-left">
          {formattedDate && (
            <span className={`meta-item ${isOverdue ? 'overdue' : ''}`}>
              <Calendar size={13} />
              {formattedDate}
            </span>
          )}

          <span className="meta-item">
            <MessageSquare size={13} />
            {task.comments?.length || 0}
          </span>
        </div>

        {task.assignee ? (
          <div
            title={`Assigned to ${task.assignee.name}`}
            className="assignee-avatar"
          >
            {initials}
          </div>
        ) : (
          <span className="unassigned-label">Unassigned</span>
        )}
      </div>
    </div>
  );
};

export default TaskCard;