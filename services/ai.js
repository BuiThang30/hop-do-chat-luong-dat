const { GoogleGenAI } = require("@google/genai");

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("AI service not configured. Set GEMINI_API_KEY in .env");
  }
  return new GoogleGenAI({ apiKey });
}

// gemini-2.5-flash was retired for new API keys — use a currently supported model.
// If this model is deprecated later, just change the string below.
const MODEL_NAME = "gemini-3.5-flash";

// ===================== SOIL / NPK ANALYSIS (Soil Analysis Box) =====================
/**
 * data: {
 *   sample:  { name, lat, lng, note } | null,
 *   reading: { N, P, K, "soil-temperature", "soil-moisture", timestamp }
 * }
 *
 * No plant type / growth stage input — the AI evaluates the soil on its own
 * and suggests suitable crops based on the current N, P, K, soil temperature
 * and soil moisture readings.
 */
async function generateSoilAnalysis(data) {
  const ai = getClient();

  const { sample, reading } = data;
  const r = reading || {};

  const locationLine = sample
    ? `Sample: "${sample.name}" at coordinates (${sample.lat}, ${sample.lng})${sample.note ? `, note: ${sample.note}` : ""}.`
    : "Sample: current sensor data (not linked to a specific point on the map).";

  const dataTable = `| Metric | Value |
|---|---|
| Nitrogen - N (mg/kg) | ${r.N ?? "N/A"} |
| Phosphorus - P (mg/kg) | ${r.P ?? "N/A"} |
| Potassium - K (mg/kg) | ${r.K ?? "N/A"} |
| Soil Temperature (°C) | ${r["soil-temperature"] ?? "N/A"} |
| Soil Moisture (%) | ${r["soil-moisture"] ?? "N/A"} |`;

  const prompt = `You are an agronomy expert analyzing soil quality for the "Soil Analysis Box" IoT system.

${locationLine}

Measured soil sensor data:
${dataTable}

The user has NOT pre-selected a crop type. Based entirely on the soil data above, provide a SHORT analysis (under 220 words), in English, using simple markdown, with:
1. **Soil Overview** — 1-2 sentences on overall fertility, temperature, and moisture status.
2. **Suitable Crops** — list 3-5 crops (vegetables, flowers, short-cycle fruit crops...) best suited to this soil profile (N-P-K levels, temperature, moisture), with a brief reason for each.
3. **Soil Improvement Recommendations** — 2-3 concrete actions to grow a wider variety of crops (what to fertilize with, how to adjust moisture/temperature...).

Use specific figures, be concise, and don't just repeat the data table verbatim.`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
  });

  return response.text;
}

module.exports = { generateSoilAnalysis };