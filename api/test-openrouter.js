export default async function handler(req, res) {
  console.log('KEY:', process.env.OPENROUTER_API_KEY ? 'presente' : 'ausente');
  const apiKey = process.env.OPENROUTER_API_KEY;

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "deepseek/deepseek-chat",
        messages: [{ role: "user", content: "ok" }],
        max_tokens: 1,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(200).json({ status: "error", message: err });
    }

    return res.status(200).json({ status: "ok", model: "deepseek/deepseek-chat" });
  } catch (error) {
    return res.status(200).json({ status: "error", message: error.message });
  }
}
