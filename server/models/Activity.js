const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema(
  {
    boardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Board',
      required: true,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: [
        'TASK_CREATED',
        'TASK_UPDATED',
        'TASK_MOVED',
        'TASK_DELETED',
        'COMMENT_ADDED',
        'MEMBER_INVITED',
        'ROLE_UPDATED',
      ],
      required: true,
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    message: {
      type: String,
      required: true, // e.g., "Rohan moved 'Auth API' from To-Do to In Progress"
    },
    meta: {
      fromColumn: String,
      toColumn: String,
      targetUserId: mongoose.Schema.Types.ObjectId,
      role: String,
    },
  },
  { timestamps: true }
);

activitySchema.index({ boardId: 1, createdAt: -1 });

module.exports = mongoose.model('Activity', activitySchema);