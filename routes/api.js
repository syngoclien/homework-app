const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../database');
const { requireAdmin } = require('../middleware/auth');
const { syncToSheets } = require('../sheets');
require('dotenv').config();

// ==================== AUTH ====================
router.post('/auth/login', (req, res) => {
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

router.post('/auth/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

router.get('/auth/me', (req, res) => {
  res.json({ isAdmin: !!req.session?.isAdmin });
});

// ==================== PUBLIC ====================

// Lấy danh sách học viên
router.get('/students', (req, res) => {
  const students = db.prepare('SELECT id, name FROM students ORDER BY name').all();
  res.json(students);
});

// Lấy danh sách nhiệm vụ
router.get('/tasks', (req, res) => {
  const tasks = db.prepare('SELECT * FROM tasks ORDER BY order_num').all();
  res.json(tasks);
});

// Lấy bài nộp của một học viên
router.get('/submissions/:studentId', (req, res) => {
  const submissions = db.prepare(`
    SELECT s.*, t.name as task_name, t.order_num
    FROM submissions s
    JOIN tasks t ON s.task_id = t.id
    WHERE s.student_id = ?
    ORDER BY t.order_num
  `).all(req.params.studentId);
  res.json(submissions);
});

// Nộp bài (học viên không cần login)
router.post('/submissions', (req, res) => {
  const { student_id, task_id, link } = req.body;
  if (!student_id || !task_id || !link) {
    return res.status(400).json({ error: 'Thiếu thông tin' });
  }

  // Validate link cơ bản
  try { new URL(link); } catch {
    return res.status(400).json({ error: 'Link không hợp lệ' });
  }

  try {
    db.prepare(`
      INSERT INTO submissions (student_id, task_id, link)
      VALUES (?, ?, ?)
      ON CONFLICT(student_id, task_id) DO UPDATE SET link = excluded.link, submitted_at = CURRENT_TIMESTAMP
    `).run(student_id, task_id, link);

    // Sync Google Sheets bất đồng bộ
    syncToSheets(db).catch(console.error);

    res.json({ success: true, message: 'Nộp bài thành công!' });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
});

// Báo cáo tổng hợp (public)
router.get('/report', (req, res) => {
  const students = db.prepare('SELECT * FROM students ORDER BY name').all();
  const tasks = db.prepare('SELECT * FROM tasks ORDER BY order_num').all();
  const submissions = db.prepare(`
    SELECT s.*, st.name as student_name, t.name as task_name, t.order_num
    FROM submissions s
    JOIN students st ON s.student_id = st.id
    JOIN tasks t ON s.task_id = t.id
  `).all();

  res.json({ students, tasks, submissions });
});

// ==================== ADMIN ====================

// Thêm học viên
router.post('/admin/students', requireAdmin, (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Tên không được để trống' });
  try {
    const result = db.prepare('INSERT INTO students (name) VALUES (?)').run(name.trim());
    res.json({ success: true, id: result.lastInsertRowid });
  } catch {
    res.status(400).json({ error: 'Tên học viên đã tồn tại' });
  }
});

// Xóa học viên
router.delete('/admin/students/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM submissions WHERE student_id = ?').run(req.params.id);
  db.prepare('DELETE FROM students WHERE id = ?').run(req.params.id);
  syncToSheets(db).catch(console.error);
  res.json({ success: true });
});

// Thêm nhiệm vụ
router.post('/admin/tasks', requireAdmin, (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Tên nhiệm vụ không được để trống' });
  const maxOrder = db.prepare('SELECT MAX(order_num) as max FROM tasks').get();
  const order_num = (maxOrder.max || 0) + 1;
  const result = db.prepare('INSERT INTO tasks (name, order_num) VALUES (?, ?)').run(name.trim(), order_num);
  res.json({ success: true, id: result.lastInsertRowid });
});

// Xóa nhiệm vụ
router.delete('/admin/tasks/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM submissions WHERE task_id = ?').run(req.params.id);
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  syncToSheets(db).catch(console.error);
  res.json({ success: true });
});

// Xem tất cả submissions (admin)
router.get('/admin/submissions', requireAdmin, (req, res) => {
  const data = db.prepare(`
    SELECT s.id, st.name as student_name, t.name as task_name, t.order_num, s.link, s.submitted_at
    FROM submissions s
    JOIN students st ON s.student_id = st.id
    JOIN tasks t ON s.task_id = t.id
    ORDER BY st.name, t.order_num
  `).all();
  res.json(data);
});

// Xóa một submission
router.delete('/admin/submissions/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM submissions WHERE id = ?').run(req.params.id);
  syncToSheets(db).catch(console.error);
  res.json({ success: true });
});

// Force sync Google Sheets
router.post('/admin/sync', requireAdmin, async (req, res) => {
  try {
    await syncToSheets(db);
    res.json({ success: true, message: 'Đồng bộ thành công!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
