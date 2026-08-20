// routes/analyze.js
const express = require("express");
const router = express.Router();
const { db } = require("../db");
const { generateSoilAnalysis } = require("../services/ai");

// POST /api/analyze
// body: { sampleId?: number, data?: { N, P, K, "soil-temperature", "soil-moisture", timestamp } }
// -> Tạo phân tích AI VÀ lưu lại vào bảng AnalysisHistory để xem lại sau.
router.post("/", async (req, res) => {
  const { sampleId, data } = req.body;

  try {
    let sample = null;

    if (sampleId) {
      sample = await new Promise((resolve, reject) => {
        db.get("SELECT * FROM Samples WHERE id = ?", [sampleId], (err, row) => {
          if (err) return reject(err);
          resolve(row || null);
        });
      });
    }

    // Nếu không có dữ liệu cảm biến gửi kèm (ví dụ chỉ chọn mẫu cũ), lấy bản ghi mới nhất
    let reading = data;
    if (!reading) {
      reading = await new Promise((resolve, reject) => {
        db.get(
          "SELECT * FROM EnvironmentalData ORDER BY timestamp DESC LIMIT 1",
          [],
          (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
          }
        );
      });
    }

    if (!reading) {
      return res.status(400).json({ error: "Không có dữ liệu cảm biến để phân tích." });
    }

    const analysis = await generateSoilAnalysis({ sample, reading });

    // ---- Lưu lịch sử phân tích ----
    const saved = await new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO AnalysisHistory (sample_id, sample_name, reading, analysis)
         VALUES (?, ?, ?, ?)`,
        [sample?.id || null, sample?.name || null, JSON.stringify(reading), analysis],
        function (err) {
          if (err) return reject(err);
          db.get("SELECT * FROM AnalysisHistory WHERE id = ?", [this.lastID], (err2, row) => {
            if (err2) return reject(err2);
            resolve(row);
          });
        }
      );
    });

    res.json({ analysis, historyId: saved.id, created_at: saved.created_at });
  } catch (err) {
    console.error("Analyze error:", err);
    res.status(500).json({ error: err.message || "AI analyze failed." });
  }
});

// GET /api/analyze/history?sampleId=&limit=
router.get("/history", (req, res) => {
  const { sampleId, limit } = req.query;
  const max = Math.min(parseInt(limit) || 20, 100);

  const params = [];
  let sql = "SELECT * FROM AnalysisHistory";
  if (sampleId) {
    sql += " WHERE sample_id = ?";
    params.push(sampleId);
  }
  sql += " ORDER BY created_at DESC LIMIT ?";
  params.push(max);

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// GET /api/analyze/history/:id
router.get("/history/:id", (req, res) => {
  db.get("SELECT * FROM AnalysisHistory WHERE id = ?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: "Không tìm thấy." });
    res.json(row);
  });
});

// DELETE /api/analyze/history/:id
router.delete("/history/:id", (req, res) => {
  db.run("DELETE FROM AnalysisHistory WHERE id = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes > 0 });
  });
});

module.exports = router;