const express = require('express');
const router = express.Router();
const { syncToSheets } = require('../sheets');

module.exports = (db) => {

  // Get all students (for dropdown)
  router.get('/students', (req, res) => {
    const students = db.prepare('SELECT id, name FROM students ORDER BY name').all();
    res.json(students);
  });

  // Get all tasks
  router.get('/tasks', (req, res) => {
    const tasks = db.prepare('SELECT id, order_num, name FROM tasks ORDER BY order_num').all();
    res.json(tasks);
  });

  // Get submissions for a student
  router.get('/submissions/:studentId', (req, res) => {
    const subs = db.prepare(`
      SELECT s.task_id, t.name as task_name, t.order_num, s.link, s.submitted_at
      FROM submissions s
      JOIN tasks t ON s.task_id = t.id
      WHERE s.student_id = ?
      ORDER BY t.order_num
    `).all(req.params.studentId);
    res.json(subs);
  });

  // Submit a link
  router.post('/submit', async (req, res) => {
    const { student_id, task_id, link } = req.body;
    if (!student_id || !task_id || !link?.trim()) {
      return res.status(400).json({ error: 'Thiếu thông tin' });
    }

    // Basic URL validation
    try { new URL(link); } catch {
      return res.status(400).json({ error: 'Link không hợp lệ' });
    }

    try {
      db.prepare(`
        INSERT INTO submissions (student_id, task_id, link)
        VALUES (?, ?, ?)
        ON CONFLICT(student_id, task_id) DO UPDATE SET link = excluded.link, submitted_at = CURRENT_TIMESTAMP
      `).run(student_id, task_id, link.trim());

      // Auto sync to sheets
      syncToSheets(db).catch(console.error);

      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Lỗi server' });
    }
  });

  // Report: summary per student
  router.get('/report', (req, res) => {
    const students = db.prepare('SELECT * FROM students ORDER BY name').all();
    const tasks = db.prepare('SELECT * FROM tasks ORDER BY order_num').all();
    const submissions = db.prepare('SELECT * FROM submissions').all();

    const subMap = {};
    submissions.forEach(s => { subMap[`${s.student_id}_${s.task_id}`] = s.link; });

    const report = students.map(st => {
      const submitted = tasks.filter(t => subMap[`${st.id}_${t.id}`]);
      return {
        student_id: st.id,
        student_name: st.name,
        total_submitted: submitted.length,
        total_tasks: tasks.length,
        tasks: tasks.map(t => ({
          task_id: t.id,
          task_name: t.name,
          order_num: t.order_num,
          link: subMap[`${st.id}_${t.id}`] || null
        }))
      };
    });

    res.json({ report, tasks });
  });

  return router;
};
