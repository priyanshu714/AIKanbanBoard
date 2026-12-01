import React, { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, X } from 'lucide-react';
import TaskCard from './TaskCard';

const Column = ({ column, tasks, canEdit, onCreateTask, onSelectTask }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [submitting, setSubmitting] = useState(false);

  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: 'column', columnId: column.id },
  });

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateTask({
        columnId: column.id,
        title: title.trim(),
        priority,
      });
      setTitle('');
      setPriority('medium');
      setIsAdding(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={setNodeRef} className={`column ${isOver ? 'is-over' : ''}`}>
      <div className="column-header">
        <div className="column-title-group">
          <h3>{column.title}</h3>
          <span className="column-count">{tasks.length}</span>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setIsAdding((prev) => !prev)}
            className="icon-btn"
            title={`Add task to ${column.title}`}
          >
            <Plus size={16} />
          </button>
        )}
      </div>

      {isAdding && canEdit && (
        <form onSubmit={handleAddSubmit} className="quick-add-form">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title..."
            autoFocus
          />
          <div className="quick-add-actions">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>

            <div className="quick-add-btns">
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="icon-btn"
              >
                <X size={15} />
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="btn-sm-primary"
              >
                {submitting ? 'Adding...' : 'Add'}
              </button>
            </div>
          </div>
        </form>
      )}

      <SortableContext
        items={tasks.map((t) => t._id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="task-list">
          {tasks.map((task) => (
            <TaskCard
              key={task._id}
              task={task}
              disabled={!canEdit}
              onSelect={onSelectTask}
            />
          ))}

          {tasks.length === 0 && !isAdding && (
            <div className="empty-column">
              {canEdit ? 'Drop a card here or click +' : 'No tasks'}
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
};

export default Column;