const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { requireAuth } = require('../middleware/auth');
const { syncToSheets } = require('../sheets');

module.exports = (db) => {

  // === AUTH ===
  router.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (
      username === process.env.ADMIN_USERNAME &&
      password === process.env.ADMIN_PASSWORD
    ) {
      req.session.isAdmin = true;
      res.json({ success: true });
    } else {
      res.status(401).json({ error: 'Sai tài khoản hoặc mật khẩu' });
    }
  });

  router.post('/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
  });

  router.get('/check', (req, res) => {
    res.json({ isAdmin: !!(req.session && req.session.isAdmin) });
  });

  // === STUDENTS ===
  router.get('/students', requireAuth, (req, res) => {
    const students = db.prepare('SELECT * FROM students ORDER BY name').all();
    res.json(students);
  });

  router.post('/students', requireAuth, (req, res) => {
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Tên không được trống' });
    try {
      const stmt = db.prepare('INSERT INTO students (name) VALUES (?)');
      const result = stmt.run(name.trim());
      res.json({ id: result.lastInsertRowid, name: name.trim() });
    } catch (e) {
      res.status(400).json({ error: 'Tên học viên đã tồn tại' });
    }
  });

  router.delete('/students/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM submissions WHERE student_id = ?').run(req.params.id);
    db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // === TASKS ===
  router.get('/tasks', requireAuth, (req, res) => {
    const tasks = db.prepare('SELECT * FROM tasks ORDER BY order_num').all();
    res.json(tasks);
  });

  router.post('/tasks', requireAuth, (req, res) => {
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Tên nhiệm vụ không được trống' });
    const maxOrder = db.prepare('SELECT MAX(order_num) as max FROM tasks').get();
    const nextOrder = (maxOrder.max || 0) + 1;
    const stmt = db.prepare('INSERT INTO tasks (order_num, name) VALUES (?, ?)');
    const result = stmt.run(nextOrder, name.trim());
    res.json({ id: result.lastInsertRowid, order_num: nextOrder, name: name.trim() });
  });

  router.delete('/tasks/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM submissions WHERE task_id = ?').run(req.params.id);
    db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // === SUBMISSIONS (admin view) ===
  router.get('/submissions', requireAuth, (req, res) => {
    const data = db.prepare(`
      SELECT s.id, st.name as student_name, t.name as task_name, t.order_num,
             s.link, s.submitted_at
      FROM submissions s
      JOIN students st ON s.student_id = st.id
      JOIN tasks t ON s.task_id = t.id
      ORDER BY st.name, t.order_num
    `).all();
    res.json(data);
  });

  // === SYNC TO SHEETS ===
  router.post('/sync-sheets', requireAuth, async (req, res) => {
    const ok = await syncToSheets(db);
    if (ok) res.json({ success: true });
    else res.status(500).json({ error: 'Lỗi khi sync Google Sheets. Kiểm tra credentials.' });
  });

  return router;
};
