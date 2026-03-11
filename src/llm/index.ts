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
].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i); // Deduplicar

export async function getChatCompletion(messages: ChatMessage[], tools?: any[]) {
    // Limpiar mensajes para asegurar que solo tengan campos válidos según el rol
    const cleanMessages = messages.map(m => {
        const msg: any = { role: m.role };
        // Los mensajes tool pueden tener content null en algunos modelos, proteger contra esto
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
                signal: AbortSignal.timeout(90000), // 90s timeout
            });

            if (!response.ok) {
                const errorText = await response.text();
                // Si es rate limit o modelo no disponible, intentar el siguiente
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
            // Si no es un error recuperable, lanzar inmediatamente
            if (!err.message?.includes("429") && !err.message?.includes("503")) {
                throw err;
            }
            console.warn(`[LLM] Error con ${model}: ${err.message}`);
        }
    }

    throw lastError || new Error("Todos los modelos fallaron");
}

export async function getAudioTranscription(filePath: string): Promise<string> {
    try {
        const transcription = await groq.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: "whisper-large-v3-turbo", // Versión turbo: más rápida, misma calidad
            response_format: "json",
            language: "es",
        });

        return transcription.text;
    } catch (error: any) {
        // Fallback a whisper-large-v3 si el turbo falla
        console.warn("[LLM] Whisper turbo falló, intentando con whisper-large-v3...");
        try {
            const transcription = await groq.audio.transcriptions.create({
                file: fs.createReadStream(filePath),
                model: "whisper-large-v3",
                response_format: "json",
                language: "es",
            });
            return transcription.text;
        } catch (fallbackErr) {
            console.error("Error en transcripción:", fallbackErr);
            throw fallbackErr;
        }
    }
}
