// routes/sensor.js
const express = require("express");
const router = express.Router();
const { db } = require("../db");

/*
  API cho ESP32 đẩy dữ liệu cảm biến ĐẤT lên qua HTTP (không dùng socket.io).

  POST /api/sensor/data
  Header (tuỳ chọn nhưng khuyến nghị): x-api-key: <ESP_API_KEY>
  Body JSON (tất cả field đều optional, thiếu field nào sẽ lưu NULL):
  {
    "N": 35,
    "P": 20,
    "K": 25,
    "soil-temperature": 24.5,
    "soil-moisture": 62
  }

  Set biến môi trường ESP_API_KEY trong .env để bật xác thực.
  Nếu không set ESP_API_KEY, endpoint sẽ KHÔNG yêu cầu xác thực (phù hợp lúc dev/test).
*/

const ALLOWED_FIELDS = ["N", "P", "K", "soil-temperature", "soil-moisture"];

// ---- Middleware xác thực đơn giản bằng API key ----
function checkApiKey(req, res, next) {
  const expected = process.env.ESP_API_KEY;
  if (!expected) return next();

  const provided = req.header("x-api-key");
  if (provided !== expected) {
    return res.status(401).json({ error: "API key không hợp lệ." });
  }
  next();
}

// ---- Helper: parse số, trả về null nếu không hợp lệ ----
function toNumberOrNull(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// =====================================================================
// POST /api/sensor/data — ESP32 gửi dữ liệu cảm biến đất lên
// =====================================================================
router.post("/data", checkApiKey, (req, res) => {
  const body = req.body || {};

  const values = {};
  let hasAtLeastOne = false;

  ALLOWED_FIELDS.forEach(field => {
    const num = toNumberOrNull(body[field]);
    values[field] = num;
    if (num !== null) hasAtLeastOne = true;
  });

  if (!hasAtLeastOne) {
    return res.status(400).json({
      error: "Không có chỉ số cảm biến hợp lệ nào trong request.",
      allowedFields: ALLOWED_FIELDS
    });
  }

  const columns = ALLOWED_FIELDS.map(f => `"${f}"`).join(", ");
  const placeholders = ALLOWED_FIELDS.map(() => "?").join(", ");
  const params = ALLOWED_FIELDS.map(f => values[f]);

  const sql = `INSERT INTO EnvironmentalData (${columns}) VALUES (${placeholders})`;

  db.run(sql, params, function (err) {
    if (err) {
      console.error("Insert sensor data error:", err);
      return res.status(500).json({ error: err.message });
    }

    db.get("SELECT * FROM EnvironmentalData WHERE id = ?", [this.lastID], (err2, row) => {
      if (err2) {
        console.error("Fetch inserted row error:", err2);
        return res.status(201).json({ success: true, id: this.lastID });
      }
      res.status(201).json({ success: true, data: row });
    });
  });
});

module.exports = router;