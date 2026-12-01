const Groq = require('groq-sdk');
const Board = require('../models/Board');
const Task = require('../models/Task');
const Activity = require('../models/Activity');

// @desc    Break a task into small checklist steps + suggested priority using Groq
// @route   POST /api/ai/breakdown
const breakdownTask = async (req, res) => {
  try {
    const { title, description = '' } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Task title is required' });
    }

    if (!process.env.GROQ_API_KEY) {
      return res
        .status(500)
        .json({ message: 'GROQ_API_KEY is not configured in server/.env' });
    }

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';

    const completion = await groq.chat.completions.create({
      model,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Break the given task into 4 to 6 short, actionable checklist steps and suggest a priority level. Respond ONLY with valid JSON: {"steps": ["step 1", "step 2"], "suggestedPriority": "low" | "medium" | "high" | "urgent"}.',
        },
        {
          role: 'user',
          content: `Task Title: ${title.trim()}\nTask Description: ${
            description.trim() || 'None provided'
          }`,
        },
      ],
    });

    const rawContent = completion.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(rawContent);

    const allowedPriorities = ['low', 'medium', 'high', 'urgent'];
    const suggestedPriority = allowedPriorities.includes(parsed.suggestedPriority)
      ? parsed.suggestedPriority
      : 'medium';

    const steps = Array.isArray(parsed.steps)
      ? parsed.steps.map((s) => String(s).trim()).filter(Boolean)
      : [];

    res.json({
      steps,
      suggestedPriority,
    });
  } catch (error) {
    console.error('Groq breakdown error:', error);
    res.status(500).json({
      message: error.message || 'Groq task breakdown failed',
    });
  }
};

// @desc    Summarize recent board activity & task status using Groq
// @route   POST /api/ai/summary
const summarizeBoardActivity = async (req, res) => {
  try {
    const { boardId } = req.body;

    if (!boardId) {
      return res.status(400).json({ message: 'boardId is required' });
    }

    if (!process.env.GROQ_API_KEY) {
      return res
        .status(500)
        .json({ message: 'GROQ_API_KEY is not configured in server/.env' });
    }

    const board = await Board.findById(boardId);
    if (!board) {
      return res.status(404).json({ message: 'Board not found' });
    }

    // Verify user belongs to this board
    const isMember = board.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );
    if (!isMember) {
      return res.status(403).json({ message: 'Not authorized for this board' });
    }

    const [recentActivities, tasks] = await Promise.all([
      Activity.find({ boardId })
        .sort({ createdAt: -1 })
        .limit(25)
        .populate('actor', 'name'),
      Task.find({ boardId }).populate('assignee', 'name'),
    ]);

    const now = new Date();
    const overdueTasks = tasks.filter(
      (t) => t.dueDate && t.columnId !== 'done' && new Date(t.dueDate) < now
    );

    const activityLines =
      recentActivities.length > 0
        ? recentActivities
            .map((a) => `- ${a.actor?.name || 'User'}: ${a.message}`)
            .join('\n')
        : 'No recent activity logs.';

    const taskSnapshot =
      tasks.length > 0
        ? tasks
            .map(
              (t) =>
                `- [${t.columnId}] "${t.title}" (Priority: ${t.priority}, Assignee: ${
                  t.assignee?.name || 'Unassigned'
                }${
                  t.dueDate && t.columnId !== 'done' && new Date(t.dueDate) < now
                    ? ', OVERDUE'
                    : ''
                })`
            )
            .join('\n')
        : 'No tasks on board yet.';

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';

    const completion = await groq.chat.completions.create({
      model,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a concise project assistant generating a quick standup summary from Kanban board logs and tasks. Respond ONLY with valid JSON in this exact structure: {"overview": "1-2 sentence overall status", "completed": ["bullet 1"], "inProgress": ["bullet 1"], "blockers": ["bullet 1"]}. Keep each array to 1-4 short bullets. If an array has nothing to report, return an empty array [].',
        },
        {
          role: 'user',
          content: `Board: ${board.title}\nTotal Tasks: ${tasks.length}, Overdue: ${overdueTasks.length}\n\nRecent Activity Logs:\n${activityLines}\n\nCurrent Board Tasks:\n${taskSnapshot}`,
        },
      ],
    });

    const rawContent = completion.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(rawContent);

    res.json({
      overview: String(parsed.overview || 'Board activity summarized.'),
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
      inProgress: Array.isArray(parsed.inProgress) ? parsed.inProgress : [],
      blockers: Array.isArray(parsed.blockers) ? parsed.blockers : [],
    });
  } catch (error) {
    console.error('Groq summary error:', error);
    res.status(500).json({
      message: error.message || 'Groq activity summary failed',
    });
  }
};

module.exports = { breakdownTask, summarizeBoardActivity };