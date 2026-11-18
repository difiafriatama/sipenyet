const ttsCache = new Map();

export async function POST(request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return Response.json({ error: "GEMINI_API_KEY belum dikonfigurasi" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const text = String(body?.text || "").trim();
  if (!text) return Response.json({ error: "Teks untuk TTS wajib diisi" }, { status: 400 });
  if (text.length > 3000) return Response.json({ error: "Teks TTS terlalu panjang" }, { status: 400 });

  const cacheKey = `${process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts"}:${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) return Response.json(cached);

  const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: [{
        type: "user_input",
        content: [{
          type: "text",
          text: `Bacakan dengan bahasa Indonesia yang jelas dan natural: ${text}`,
          annotations: [{
            type: "speech_metadata",
            style: "jelas, ramah, tenang, dan natural dalam bahasa Indonesia",
          }],
        }],
      }],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice: "Kore" }],
      },
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    return Response.json({
      error: data?.error?.message || data?.message || "Gemini TTS gagal menghasilkan suara",
    }, { status: 502 });
  }

  const convenienceAudio = data?.output_audio?.data;
  const stepAudio = data?.steps?.flatMap((step) =>
    (step.content || []).filter((item) => item.type === "audio").map((item) => item.data),
  )?.filter(Boolean)?.at(-1);
  const audioBase64 = convenienceAudio || stepAudio;

  if (!audioBase64) {
    return Response.json({ error: "Gemini tidak mengembalikan audio" }, { status: 502 });
  }

  const result = {
    audioBase64,
    mimeType: "audio/wav",
    provider: "gemini",
  };
  if (ttsCache.size >= 100) ttsCache.delete(ttsCache.keys().next().value);
  ttsCache.set(cacheKey, result);
  return Response.json(result);
}
