const http = require('node:http');
const crypto = require('node:crypto');
const { signToken, verifyToken, resolveWechatOpenId } = require('./auth');

function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function mapTaskRow(row) {
  return {
    id: row.id,
    title: row.title,
    tag: row.tag,
    done: Boolean(row.done),
    pomodoros: row.pomodoros,
    createdAt: row.created_at
  };
}

function mapRecordRow(row) {
  return {
    id: row.id,
    taskId: row.task_id || '',
    taskTitle: row.task_title,
    minutes: row.minutes,
    mode: row.mode,
    dateKey: row.date_key,
    timeText: row.time_text,
    createdAt: row.created_at
  };
}

function seedStarterTasks(db, userId) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM tasks WHERE user_id = ?').get(userId);
  if (existing.cnt > 0) return;

  const now = Date.now();
  const insert = db.prepare(
    'INSERT INTO tasks (id, user_id, title, tag, done, pomodoros, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)'
  );
  insert.run(`task-${now}-1`, userId, '完成今日核心工作规划', '工作', now);
  insert.run(`task-${now}-2`, userId, '阅读技术文档 30 分钟', '学习', now - 1000);
}

function createApp(db) {
  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      });
      res.end();
      return;
    }

    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'focusflow-server',
          timestamp: Date.now()
        });
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await parseBody(req);
        let userId = await resolveWechatOpenId(body.code);
        if (!userId) {
          const seed = body.deviceId || body.code || 'guest-default';
          userId = `wx_${crypto.createHash('sha256').update(String(seed)).digest('hex').slice(0, 16)}`;
        }
        const nickname = String(body.nickname || '专注用户').slice(0, 32);
        const now = Date.now();

        const existingUser = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(userId);
        if (!existingUser) {
          db.prepare('INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)').run(
            userId,
            nickname,
            now
          );
          seedStarterTasks(db, userId);
        }

        const token = signToken({ userId });
        return sendJson(res, 200, {
          token,
          user: {
            id: userId,
            nickname: existingUser ? existingUser.nickname : nickname
          }
        });
      }

      // 以下接口需要鉴权
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const session = verifyToken(token);
      if (!session) {
        return sendJson(res, 401, { error: '未登录或登录已过期' });
      }
      const userId = session.userId;

      // GET /api/tasks
      if (req.method === 'GET' && pathname === '/api/tasks') {
        const rows = db
          .prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY done ASC, created_at DESC')
          .all(userId);
        return sendJson(res, 200, { tasks: rows.map(mapTaskRow) });
      }

      // POST /api/tasks
      if (req.method === 'POST' && pathname === '/api/tasks') {
        const body = await parseBody(req);
        const title = String(body.title || '').trim();
        if (!title) {
          return sendJson(res, 400, { error: '待办内容不能为空' });
        }
        const tag = String(body.tag || '工作').trim() || '工作';
        const now = Date.now();
        const id = `task-${now}-${Math.floor(Math.random() * 1000)}`;

        db.prepare(
          'INSERT INTO tasks (id, user_id, title, tag, done, pomodoros, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)'
        ).run(id, userId, title.slice(0, 60), tag.slice(0, 12), now);

        const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
        return sendJson(res, 201, { task: mapTaskRow(row) });
      }

      // PATCH /api/tasks/:id
      const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (req.method === 'PATCH' && taskMatch) {
        const taskId = decodeURIComponent(taskMatch[1]);
        const existing = db
          .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
          .get(taskId, userId);
        if (!existing) {
          return sendJson(res, 404, { error: '待办不存在' });
        }

        const body = await parseBody(req);
        const nextDone = body.done !== undefined ? (body.done ? 1 : 0) : existing.done;
        const nextTitle = body.title !== undefined ? String(body.title).trim() || existing.title : existing.title;
        const nextTag = body.tag !== undefined ? String(body.tag).trim() || existing.tag : existing.tag;

        db.prepare('UPDATE tasks SET done = ?, title = ?, tag = ? WHERE id = ? AND user_id = ?').run(
          nextDone,
          nextTitle,
          nextTag,
          taskId,
          userId
        );
        const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
        return sendJson(res, 200, { task: mapTaskRow(updated) });
      }

      // DELETE /api/tasks/:id
      if (req.method === 'DELETE' && taskMatch) {
        const taskId = decodeURIComponent(taskMatch[1]);
        const result = db
          .prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?')
          .run(taskId, userId);
        if (result.changes === 0) {
          return sendJson(res, 404, { error: '待办不存在' });
        }
        return sendJson(res, 200, { deleted: true });
      }

      // DELETE /api/tasks?done=1
      if (req.method === 'DELETE' && pathname === '/api/tasks') {
        const onlyDone = url.searchParams.get('done') === '1';
        const result = onlyDone
          ? db.prepare('DELETE FROM tasks WHERE user_id = ? AND done = 1').run(userId)
          : db.prepare('DELETE FROM tasks WHERE user_id = ?').run(userId);
        return sendJson(res, 200, { deletedCount: result.changes });
      }

      // GET /api/records
      if (req.method === 'GET' && pathname === '/api/records') {
        const rows = db
          .prepare('SELECT * FROM focus_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
          .all(userId);
        return sendJson(res, 200, { records: rows.map(mapRecordRow) });
      }

      // POST /api/records
      if (req.method === 'POST' && pathname === '/api/records') {
        const body = await parseBody(req);
        const minutes = Number(body.minutes);
        if (!Number.isFinite(minutes) || minutes <= 0) {
          return sendJson(res, 400, { error: '专注时长无效' });
        }
        const mode = body.mode === 'break' ? 'break' : 'focus';
        const taskId = body.taskId ? String(body.taskId) : '';
        const taskTitle = String(body.taskTitle || (mode === 'focus' ? '自由专注' : '短时休息')).slice(0, 60);
        const now = Date.now();
        const id = `rec-${now}-${Math.floor(Math.random() * 1000)}`;
        const dateKey = formatDateKey(new Date(now));
        const timeText = formatTime(now);

        db.prepare(
          'INSERT INTO focus_records (id, user_id, task_id, task_title, minutes, mode, date_key, time_text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(id, userId, taskId || null, taskTitle, Math.round(minutes), mode, dateKey, timeText, now);

        if (taskId && mode === 'focus') {
          db.prepare('UPDATE tasks SET pomodoros = pomodoros + 1 WHERE id = ? AND user_id = ?').run(
            taskId,
            userId
          );
        }

        const row = db.prepare('SELECT * FROM focus_records WHERE id = ?').get(id);
        return sendJson(res, 201, { record: mapRecordRow(row) });
      }

      // DELETE /api/records
      if (req.method === 'DELETE' && pathname === '/api/records') {
        db.prepare('DELETE FROM focus_records WHERE user_id = ?').run(userId);
        return sendJson(res, 200, { cleared: true });
      }

      // GET /api/stats
      if (req.method === 'GET' && pathname === '/api/stats') {
        const focusRows = db
          .prepare("SELECT minutes, date_key FROM focus_records WHERE user_id = ? AND mode = 'focus'")
          .all(userId);

        const todayKey = formatDateKey();
        let totalMinutes = 0;
        let todayMinutes = 0;
        let todayCount = 0;
        const dayMap = {};

        focusRows.forEach((r) => {
          totalMinutes += r.minutes;
          dayMap[r.date_key] = (dayMap[r.date_key] || 0) + r.minutes;
          if (r.date_key === todayKey) {
            todayMinutes += r.minutes;
            todayCount += 1;
          }
        });

        const days = [];
        let maxMinutes = 60;
        for (let i = 6; i >= 0; i -= 1) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dateKey = formatDateKey(d);
          const minutes = dayMap[dateKey] || 0;
          if (minutes > maxMinutes) maxMinutes = minutes;
          days.push({
            dateKey,
            label: i === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`,
            minutes
          });
        }

        const weeklyBars = days.map((item) => ({
          ...item,
          heightPct: item.minutes > 0 ? Math.max(8, Math.round((item.minutes / maxMinutes) * 100)) : 0
        }));

        return sendJson(res, 200, {
          totalCount: focusRows.length,
          totalMinutes,
          todayCount,
          todayMinutes,
          weeklyBars
        });
      }

      return sendJson(res, 404, { error: '接口不存在' });
    } catch (err) {
      if (err.message === 'INVALID_JSON') {
        return sendJson(res, 400, { error: '请求体 JSON 格式错误' });
      }
      if (err.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: '请求体过大' });
      }
      return sendJson(res, 500, { error: '服务器内部错误' });
    }
  });
}

module.exports = { createApp };
