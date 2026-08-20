// db.js
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

// File DB nằm cùng cấp với db.js (sửa path nếu bạn muốn đặt chỗ khác)
const DB_PATH = path.join(__dirname, "soil_analysis_box.db");

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error("❌ Không thể kết nối SQLite:", err.message);
  } else {
    console.log("✅ Đã kết nối SQLite:", DB_PATH);
  }
});

db.run("PRAGMA foreign_keys = ON");

db.serialize(() => {
  // ===================== BẢNG DỮ LIỆU CẢM BIẾN ĐẤT =====================
  // Chỉ còn 5 chỉ tiêu: Đạm (N), Lân (P), Kali (K), nhiệt độ đất, độ ẩm đất.
  // Lưu ý: "soil-temperature" và "soil-moisture" có dấu gạch ngang
  // nên phải để trong ngoặc kép khi tạo cột & khi query.
  db.run(`
    CREATE TABLE IF NOT EXISTS EnvironmentalData (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp           TEXT DEFAULT (datetime('now')),
      N                   REAL,
      P                   REAL,
      K                   REAL,
      "soil-temperature"  REAL,
      "soil-moisture"     REAL
    )
  `, (err) => {
    if (err) console.error("❌ Lỗi tạo bảng EnvironmentalData:", err.message);
  });

  db.run(`CREATE INDEX IF NOT EXISTS idx_env_timestamp ON EnvironmentalData(timestamp)`);

  // ===================== BẢNG MẪU ĐO (BẢN ĐỒ) =====================
  db.run(`
    CREATE TABLE IF NOT EXISTS Samples (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      lat         REAL NOT NULL,
      lng         REAL NOT NULL,
      note        TEXT,
      created_at  TEXT DEFAULT (datetime('now','localtime'))
    )
  `, (err) => {
    if (err) console.error("❌ Lỗi tạo bảng Samples:", err.message);
  });

  // ===================== BẢNG LỊCH SỬ PHÂN TÍCH AI =====================
  db.run(`
    CREATE TABLE IF NOT EXISTS AnalysisHistory (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      sample_id    INTEGER,
      sample_name  TEXT,
      reading      TEXT,
      analysis     TEXT NOT NULL,
      created_at   TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (sample_id) REFERENCES Samples(id) ON DELETE SET NULL
    )
  `, (err) => {
    if (err) console.error("❌ Lỗi tạo bảng AnalysisHistory:", err.message);
  });

  db.run(`CREATE INDEX IF NOT EXISTS idx_analysis_created ON AnalysisHistory(created_at)`);
});

module.exports = { db };