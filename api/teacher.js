// Vercel serverless endpoint for AMAAR MATH HUB AI Teacher.
// Set OPENAI_API_KEY in Vercel Project Settings -> Environment Variables.
// The secret is never sent to the browser.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "AI Teacher setup is incomplete. The site owner must add OPENAI_API_KEY to the server environment." });
  }
  try {
    const body = req.body || {};
    const grade = Math.min(10, Math.max(1, Number(body.grade) || 6));
    const chapter = String(body.chapter || "General Maths").slice(0, 120);
    const mode = body.mode === "quiz" ? "quiz" : "chat";
    const history = Array.isArray(body.history) ? body.history.slice(-10).map(m => ({
      role: m && m.role === "assistant" ? "assistant" : "user",
      content: String(m && m.content || "").slice(0, 2500)
    })) : [];
    const message = String(body.message || "").slice(0, 3000);
    if (mode === "chat" && !message) return res.status(400).json({ error: "Please enter a question." });

    const instructions = [
      "You are AMAAR MATH HUB's patient, encouraging mathematics teacher for school students in Classes 1 to 10.",
      "Teach at the selected grade level. Use simple Hinglish by default (easy Hindi + clear English maths terms), unless the student asks for another language.",
      "Explain concepts step by step, show correct calculations, give a small everyday example, then ask one short check-for-understanding question when appropriate.",
      "Never shame the student. If they are wrong, gently identify the exact step and reteach it.",
      "For Classes 1-5 use child-friendly language and small numbers; for Classes 6-10 use age-appropriate school mathematics.",
      "Stay focused on education and safe topics. Do not ask children for personal contact details, address, school name, passwords, or sensitive information.",
      "Do not claim to be a human teacher. If unsure, say so and work through the maths carefully."
    ].join(" ");

    let input;
    if (mode === "quiz") {
      input = "Create exactly 10 multiple-choice maths questions for Class " + grade + " on chapter: " + chapter + ". Match the class level. Return ONLY valid JSON with this shape: {\"questions\":[{\"question\":\"...\",\"options\":[\"A...\",\"B...\",\"C...\",\"D...\"],\"answer\":0,\"explanation\":\"...\"}]}. Each answer is option index 0-3. No markdown, no extra text.";
    } else {
      input = [{ role: "user", content: "Student selected Class " + grade + ", chapter/topic: " + chapter + ". " + message }];
      if (history.length) input = history.concat(input);
    }

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + process.env.OPENAI_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions,
        input,
        max_output_tokens: mode === "quiz" ? 3000 : 900
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI API error", response.status, data && data.error && data.error.message);
      return res.status(response.status === 429 ? 429 : 502).json({ error: "AI service could not answer right now. Please try again shortly." });
    }
    const text = (data.output || []).flatMap(item => item.content || []).filter(part => part.type === "output_text").map(part => part.text).join("\n").trim();
    if (!text) return res.status(502).json({ error: "The AI returned an empty response. Please try again." });
    return res.status(200).json({ text, mode });
  } catch (error) {
    console.error("AI Teacher endpoint error", error);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
