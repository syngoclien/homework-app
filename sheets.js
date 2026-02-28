const { google } = require('googleapis');

async function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

async function syncToSheets(db) {
  try {
    const sheets = await getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID;

    const students = db.prepare('SELECT * FROM students ORDER BY name').all();
    const tasks = db.prepare('SELECT * FROM tasks ORDER BY order_num').all();
    const submissions = db.prepare('SELECT * FROM submissions').all();

    // Build submission map
    const subMap = {};
    submissions.forEach(s => {
      subMap[`${s.student_id}_${s.task_id}`] = s.link;
    });

    // Build header row
    const headers = ['Họ tên', ...tasks.map(t => `N${t.order_num}: ${t.name}`), 'Tổng bài nộp', 'Cập nhật lúc'];

    // Build data rows
    const rows = students.map(student => {
      const studentSubs = tasks.map(task => subMap[`${student.id}_${task.id}`] || '');
      const total = studentSubs.filter(l => l !== '').length;
      return [student.name, ...studentSubs, total, new Date().toLocaleString('vi-VN')];
    });

    const values = [headers, ...rows];

    // Clear and write
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: 'Sheet1',
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: 'Sheet1!A1',
      valueInputOption: 'RAW',
      requestBody: { values },
    });

    // Format header row bold
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          repeatCell: {
            range: { sheetId: 0, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.2, green: 0.5, blue: 0.9 },
                textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }
              }
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)'
          }
        }]
      }
    });

    console.log('✅ Synced to Google Sheets');
    return true;
  } catch (err) {
    console.error('❌ Google Sheets sync error:', err.message);
    return false;
  }
}

module.exports = { syncToSheets };
