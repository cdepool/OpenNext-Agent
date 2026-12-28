import Groq from "groq-sdk";
import { config } from "../config.js";
import fs from "node:fs";

const groq = new Groq({ apiKey: config.GROQ_API_KEY });

export interface ChatMessage {
    role: "system" | "user" | "assistant" | "tool";
    content: string;
    name?: string;
    tool_call_id?: string;
    tool_calls?: any[];
}

const HETZNER_AI_URL = config.HETZNER_AI_URL || "https://inference.hetzner.com/api/v1/chat/completions";
const HETZNER_AI_TOKEN = config.HETZNER_AI_TOKEN || process.env.HETZNER_AI_TOKEN || "";
const HETZNER_AI_MODEL = config.HETZNER_AI_MODEL || "Qwen/Qwen3.8-27B";

export async function getChatCompletion(messages: ChatMessage[], tools?: any[]) {
    const cleanMessages = messages.map(m => {
        const msg: any = { role: m.role };
        msg.content = m.content ?? "";
        if (m.tool_calls && m.tool_calls.length > 0) msg.tool_calls = m.tool_calls;
        if (m.tool_call_id) msg.tool_call_id = m.tool_call_id;
        if (m.name) msg.name = m.name;
        return msg;
    });

    let lastError: any;

    // --- 1. PRIMERO: Hetzner AI Inference (Servidor dedicado de alto rendimiento) ---
    if (HETZNER_AI_TOKEN) {
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                console.log(`[LLM] Intentando Hetzner AI Inference (${HETZNER_AI_MODEL}, intento ${attempt}/2)...`);
                const hetznerResponse = await fetch(HETZNER_AI_URL, {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${HETZNER_AI_TOKEN}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        model: HETZNER_AI_MODEL,
                        messages: cleanMessages,
                        tools: tools?.length ? tools : undefined,
                        tool_choice: tools?.length ? "auto" : undefined,
                        temperature: 0.7,
                        max_tokens: 4096,
                    }),
                    signal: AbortSignal.timeout(75000),
                });

                if (hetznerResponse.ok) {
                    const data = await hetznerResponse.json() as any;
                    const choice = data.choices?.[0]?.message;
                    if (choice) {
                        console.log("[LLM] ✅ Hetzner AI Inference exitoso");
                        return choice;
                    }
                } else {
                    const errText = await hetznerResponse.text();
                    console.warn(`[LLM] Hetzner AI falló (${hetznerResponse.status}): ${errText}`);
                    if (hetznerResponse.status < 500) break;
                }
            } catch (err: any) {
                console.warn(`[LLM] Hetzner AI no respondió (intento ${attempt}): ${err.message}`);
                lastError = err;
            }
        }
    }

    // --- 2. SEGUNDO: Fallback a Groq (con lista de modelos resiliente) ---
    if (config.GROQ_API_KEY) {
        const groqModels = Array.from(new Set([
            process.env.GROQ_MODEL || "llama-3.1-8b-instant",
            "llama-3.3-70b-versatile",
            "qwen/qwen3-32b",
            "openai/gpt-oss-20b"
        ]));
        for (const model of groqModels) {
            try {
                console.log(`[LLM] ⚠️ Intentando fallback a Groq (${model})...`);
                const groqResponse = await groq.chat.completions.create({
                    messages: cleanMessages as any,
                    model,
                    tools: tools?.length ? (tools as any) : undefined,
                    tool_choice: tools?.length ? "auto" : undefined,
                    temperature: 0.7,
                    max_tokens: 4096,
                });

                const choice = groqResponse.choices[0]?.message;
                if (choice) {
                    console.log(`[LLM] ✅ Fallback a Groq (${model}) exitoso`);
                    return choice;
                }
            } catch (groqErr: any) {
                console.warn(`[LLM] Groq (${model}) falló:`, groqErr.message);
                lastError = groqErr;
            }
        }
    }

    // --- 3. TERCERO: Ollama local (solo si OLLAMA_ENABLED=true) ---
    if (process.env.OLLAMA_ENABLED === "true" && config.OLLAMA_URL) {
        try {
            console.log(`[LLM] Intentando Ollama local (${config.OLLAMA_MODEL})...`);
            const ollamaResponse = await fetch(`${config.OLLAMA_URL}/api/chat`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    model: config.OLLAMA_MODEL,
                    messages: cleanMessages,
                    stream: false,
                    options: {
                        temperature: 0.7,
                        num_predict: 4096,
                    },
                }),
                signal: AbortSignal.timeout(45000),
            });

            if (ollamaResponse.ok) {
                const data = await ollamaResponse.json() as any;
                console.log("[LLM] ✅ Ollama local exitoso");
                return {
                    role: "assistant",
                    content: data.message?.content || "",
                    tool_calls: data.message?.tool_calls,
                };
            } else {
                console.warn(`[LLM] Ollama no disponible (${ollamaResponse.status})`);
            }
        } catch (err: any) {
            console.warn(`[LLM] Ollama no responde: ${err.message}`);
        }
    }

    // --- 4. CUARTO: OpenRouter (si hay API key configurada) ---
    if (config.OPENROUTER_API_KEY) {
        try {
            console.log("[LLM] Probando OpenRouter...");
            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${config.OPENROUTER_API_KEY}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    messages: cleanMessages,
                    model: config.OPENROUTER_MODEL || "google/gemini-2.0-flash-001",
                    tools: tools?.length ? tools : undefined,
                    tool_choice: tools?.length ? "auto" : undefined,
                    temperature: 0.7,
                    max_tokens: 4096,
                }),
                signal: AbortSignal.timeout(60000),
            });

            if (response.ok) {
                const data = await response.json() as any;
                const choice = data.choices?.[0]?.message;
                if (choice) return choice;
            }
        } catch (orErr: any) {
            console.warn("[LLM] OpenRouter falló:", orErr.message);
        }
    }

    throw lastError || new Error("Todos los modelos y proveedores de IA fallaron.");
}

// ──────────────────────────────────────────────────────────────
//  TRANSCRIPCIÓN DE AUDIO
// ──────────────────────────────────────────────────────────────
export async function getAudioTranscription(filePath: string): Promise<string> {
    try {
        console.log("[STT] Intentando Groq whisper-large-v3-turbo...");
        const result = await groq.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: "whisper-large-v3-turbo",
            response_format: "json",
            language: "es",
        });
        console.log("[STT] ✅ Groq turbo exitoso");
        return result.text;
    } catch (err: any) {
        console.warn(`[STT] Groq turbo falló — ${err.status ?? err.message}`);
    }

    try {
        console.log("[STT] Intentando Groq whisper-large-v3...");
        const result = await groq.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: "whisper-large-v3",
            response_format: "json",
            language: "es",
        });
        console.log("[STT] ✅ Groq v3 exitoso");
        return result.text;
    } catch (err: any) {
        console.warn(`[STT] Groq v3 falló — ${err.status ?? err.message}`);
    }

    throw new Error("No pude transcribir el audio en este momento. Por favor envíame tu mensaje en texto.");
}
