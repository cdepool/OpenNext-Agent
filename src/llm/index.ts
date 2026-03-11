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

// Modelos en orden de preferencia (fallback automático)
const MODEL_PRIORITY = [
    config.OPENROUTER_MODEL === "openrouter/free"
        ? "google/gemini-2.0-flash-001"
        : config.OPENROUTER_MODEL,
    "google/gemini-2.0-flash-001",
    "anthropic/claude-3.5-haiku",
    "meta-llama/llama-3.3-70b-instruct",
].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);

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

    for (const model of MODEL_PRIORITY) {
        try {
            const requestBody = {
                messages: cleanMessages,
                model,
                tools: tools?.length ? tools : undefined,
                tool_choice: tools?.length ? "auto" : undefined,
                temperature: 0.7,
                max_tokens: 8192,
            };

            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${config.OPENROUTER_API_KEY}`,
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://railway.app",
                    "X-Title": "OpenNext"
                },
                body: JSON.stringify(requestBody),
                signal: AbortSignal.timeout(90000),
            });

            if (!response.ok) {
                const errorText = await response.text();
                if (response.status === 429 || response.status === 503 || response.status === 400) {
                    console.warn(`[LLM] Modelo ${model} falló (${response.status}), intentando fallback...`);
                    lastError = new Error(`OpenRouter ${response.status}: ${errorText}`);
                    continue;
                }
                throw new Error(`OpenRouter Error: ${response.status} ${errorText}`);
            }

            const data = await response.json() as any;
            const choice = data.choices?.[0]?.message;
            if (!choice) throw new Error("Respuesta vacía del modelo");

            if (model !== MODEL_PRIORITY[0]) {
                console.log(`[LLM] Usando modelo de fallback: ${model}`);
            }

            return choice;
        } catch (err: any) {
            lastError = err;
            if (err.name === "TimeoutError") {
                console.warn(`[LLM] Timeout con ${model}, probando fallback...`);
                continue;
            }
            if (!err.message?.includes("429") && !err.message?.includes("503")) {
                throw err;
            }
            console.warn(`[LLM] Error con ${model}: ${err.message}`);
        }
    }

    throw lastError || new Error("Todos los modelos fallaron");
}

// ──────────────────────────────────────────────────────────────
//  TRANSCRIPCIÓN DE AUDIO — Triple fallback STT
// ──────────────────────────────────────────────────────────────
export async function getAudioTranscription(filePath: string): Promise<string> {

    // Intento 1: Groq Whisper turbo (más rápido)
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

    // Intento 2: Groq Whisper v3 clásico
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
        console.warn(`[STT] Groq v3 también falló — ${err.status ?? err.message}`);
    }

    // Fallo total — error descriptivo (el bot capturará esto y lo mostrará al usuario)
    console.error("[STT] ❌ Todos los motores STT fallaron. Causa probable: Groq 403 (IP bloqueada o cuenta sin acceso).");
    throw new Error(
        "No pude transcribir el audio. El servicio de Groq Whisper está bloqueado en esta IP (error 403). " +
        "Envíame tu mensaje en texto y te respondo normal 🙂"
    );
}
