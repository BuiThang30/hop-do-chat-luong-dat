// routes/samples.js
const express = require("express");
const router = express.Router();
const { db } = require("../db");

// 1) Lấy danh sách mẫu đo (mới nhất trước)
router.get("/", (req, res) => {
  db.all(
    "SELECT * FROM Samples ORDER BY created_at DESC",
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});

// 2) Tạo mẫu đo mới
router.post("/", (req, res) => {
  const { name, lat, lng, note } = req.body;

  if (!name) {
    return res.status(400).json({ error: "Thiếu tên mẫu đo." });
  }
  if (lat === undefined || lng === undefined || isNaN(parseFloat(lat)) || isNaN(parseFloat(lng))) {
    return res.status(400).json({ error: "Thiếu hoặc sai định dạng toạ độ (lat/lng)." });
  }

  db.run(
    "INSERT INTO Samples (name, lat, lng, note) VALUES (?, ?, ?, ?)",
    [name, parseFloat(lat), parseFloat(lng), note || null],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      db.get("SELECT * FROM Samples WHERE id = ?", [this.lastID], (err2, row) => {
        if (err2) return res.status(500).json({ error: err2.message });
        res.status(201).json(row);
      });
    }
  );
});

// 3) Xoá mẫu đo
router.delete("/:id", (req, res) => {
  db.run("DELETE FROM Samples WHERE id = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes > 0 });
  });
});

module.exports = router;