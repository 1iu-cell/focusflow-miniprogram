const test = require('node:test');
const assert = require('node:assert/strict');
const { createDatabase } = require('../src/db');
const { createApp } = require('../src/app');

async function startTestServer() {
  const db = createDatabase(':memory:');
  const server = createApp(db);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      })
  };
}

test('full-stack API workflow: health, login, tasks CRUD, focus records & stats', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    // 2. Unauthorized check
    const unauthRes = await fetch(`${baseUrl}/api/tasks`);
    assert.equal(unauthRes.status, 401);

    // 3. Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: 'test-device-001', nickname: '测试同学' })
    });
    assert.equal(loginRes.status, 200);
    const { token, user } = await loginRes.json();
    assert.ok(token);
    assert.equal(user.nickname, '测试同学');

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    };

    // 4. Starter tasks seeded
    const listRes1 = await fetch(`${baseUrl}/api/tasks`, { headers: authHeaders });
    assert.equal(listRes1.status, 200);
    const { tasks: initialTasks } = await listRes1.json();
    assert.equal(initialTasks.length, 2);

    // 5. Create task
    const createRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ title: '完成全栈改造', tag: '工作' })
    });
    assert.equal(createRes.status, 201);
    const { task: createdTask } = await createRes.json();
    assert.equal(createdTask.title, '完成全栈改造');

    // 6. Add focus record linked to task
    const recRes = await fetch(`${baseUrl}/api/records`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        taskId: createdTask.id,
        taskTitle: createdTask.title,
        minutes: 25,
        mode: 'focus'
      })
    });
    assert.equal(recRes.status, 201);

    // 7. Verify task pomodoro count incremented
    const listRes2 = await fetch(`${baseUrl}/api/tasks`, { headers: authHeaders });
    const { tasks: updatedTasks } = await listRes2.json();
    const matched = updatedTasks.find((t) => t.id === createdTask.id);
    assert.equal(matched.pomodoros, 1);

    // 8. Verify stats
    const statsRes = await fetch(`${baseUrl}/api/stats`, { headers: authHeaders });
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.totalCount, 1);
    assert.equal(stats.totalMinutes, 25);
    assert.equal(stats.todayCount, 1);
    assert.equal(stats.weeklyBars.length, 7);

    // 9. Toggle task done and clear done
    const patchRes = await fetch(`${baseUrl}/api/tasks/${createdTask.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ done: true })
    });
    assert.equal(patchRes.status, 200);

    const clearDoneRes = await fetch(`${baseUrl}/api/tasks?done=1`, {
      method: 'DELETE',
      headers: authHeaders
    });
    assert.equal(clearDoneRes.status, 200);
    const { deletedCount } = await clearDoneRes.json();
    assert.equal(deletedCount, 1);
  } finally {
    await close();
  }
});
