require("dotenv").config();

const express = require("express");
const path = require("path");
const cors = require("cors");
const db = require("./db");

const app = express();
const PORT = 3000;

// ================= Middleware =================
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ================= API Routes =================
const samplesRouter = require("./routes/samples");
const analyzeRouter = require("./routes/analyze");
const sensorRouter = require("./routes/sensor");
const dataRouter = require("./routes/data");

app.use("/api/samples", samplesRouter);
app.use("/api/analyze", analyzeRouter);
app.use("/api/sensor", sensorRouter);
app.use("/api/data", dataRouter);

// ================= Static Files =================
app.use(express.static(path.join(__dirname, "public")));

// ================= Web Routes =================
app.get("/", (req, res) => {
  res.redirect("/home");
});

app.get("/:page", (req, res) => {
  const filePath = path.join(__dirname, "public", `${req.params.page}.html`);

  res.sendFile(filePath, (err) => {
    if (err) {
      res.status(404).send("Trang không tồn tại");
    }
  });
});

// ================= 404 API =================
// ĐÃ SỬA TẠI ĐÂY: Xóa "/*" đi, chỉ để lại "/api"
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API không tồn tại",
  });
});

// ================= Start Server =================
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server đang chạy:`);
  console.log(`- Local:   http://localhost:${PORT}`);
});