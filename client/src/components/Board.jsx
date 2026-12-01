import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { calculateNewPosition, useBoardStore } from '../store/useBoardStore';
import Column from './Column';
import TaskCard from './TaskCard';

const Board = ({ onSelectTask }) => {
  const {
    board,
    tasks,
    filters,
    currentUserRole,
    createTask,
    moveTaskOptimistic,
  } = useBoardStore();

  const [activeTask, setActiveTask] = useState(null);

  const canEdit = currentUserRole === 'admin' || currentUserRole === 'member';

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (filters.priority !== 'all' && task.priority !== filters.priority) {
        return false;
      }
      if (filters.assignee !== 'all') {
        const assigneeId = task.assignee?._id || task.assignee;
        if (assigneeId !== filters.assignee) return false;
      }
      if (filters.search.trim()) {
        const q = filters.search.toLowerCase();
        const matchesTitle = task.title.toLowerCase().includes(q);
        const matchesDesc = (task.description || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc) return false;
      }
      return true;
    });
  }, [tasks, filters]);

  const tasksByColumn = useMemo(() => {
    const map = {};
    if (!board?.columns) return map;
    for (const col of board.columns) {
      map[col.id] = [];
    }
    for (const task of filteredTasks) {
      if (!map[task.columnId]) {
        map[task.columnId] = [];
      }
      map[task.columnId].push(task);
    }
    Object.keys(map).forEach((colId) => {
      map[colId].sort((a, b) => a.position - b.position);
    });
    return map;
  }, [board, filteredTasks]);

  const handleCreateTask = async (data) => {
    if (!board?._id) return;
    await createTask({ boardId: board._id, ...data });
  };

  const handleDragStart = (event) => {
    const draggedTask = tasks.find((t) => t._id === event.active.id);
    setActiveTask(draggedTask || null);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    setActiveTask(null);

    if (!over || !canEdit) return;

    const activeId = active.id;
    const overId = over.id;
    if (activeId === overId) return;

    const draggedTask = tasks.find((t) => t._id === activeId);
    if (!draggedTask) return;

    const isOverColumn = board.columns.some((col) => col.id === overId);
    const overTask = isOverColumn ? null : tasks.find((t) => t._id === overId);
    const targetColumnId = isOverColumn ? overId : overTask?.columnId;
    if (!targetColumnId) return;

    const columnTasks = [...tasks]
      .filter((t) => t.columnId === targetColumnId && t._id !== activeId)
      .sort((a, b) => a.position - b.position);

    let newPosition;

    if (isOverColumn) {
      const lastTask = columnTasks[columnTasks.length - 1] || null;
      newPosition = calculateNewPosition(lastTask, null);
    } else if (overTask) {
      const overIndex = columnTasks.findIndex((t) => t._id === overTask._id);
      const activeRectTop = active.rect.current.translated?.top ?? 0;
      const overRectTop = over.rect.top ?? 0;
      const insertAfter = activeRectTop > overRectTop;

      if (insertAfter) {
        const prevTask = columnTasks[overIndex] || null;
        const nextTask = columnTasks[overIndex + 1] || null;
        newPosition = calculateNewPosition(prevTask, nextTask);
      } else {
        const prevTask = columnTasks[overIndex - 1] || null;
        const nextTask = columnTasks[overIndex] || null;
        newPosition = calculateNewPosition(prevTask, nextTask);
      }
    } else {
      return;
    }

    if (
      draggedTask.columnId === targetColumnId &&
      Math.abs(draggedTask.position - newPosition) < 0.0001
    ) {
      return;
    }

    await moveTaskOptimistic(activeId, targetColumnId, newPosition);
  };

  if (!board) return null;

  const sortedColumns = [...(board.columns || [])].sort(
    (a, b) => a.order - b.order
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="board-canvas">
        {sortedColumns.map((column) => (
          <Column
            key={column.id}
            column={column}
            tasks={tasksByColumn[column.id] || []}
            canEdit={canEdit}
            onCreateTask={handleCreateTask}
            onSelectTask={onSelectTask}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? <TaskCard task={activeTask} isOverlay disabled /> : null}
      </DragOverlay>
    </DndContext>
  );
};

export default Board;