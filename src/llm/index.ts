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

export async function getChatCompletion(messages: ChatMessage[], tools?: any[]) {
    try {
        // Limpiar mensajes para asegurar que solo tengan campos válidos
        const cleanMessages = messages.map(m => {
            const msg: any = { role: m.role, content: m.content || "" };
            if (m.tool_calls) msg.tool_calls = m.tool_calls;
            if (m.tool_call_id) msg.tool_call_id = m.tool_call_id;
            if (m.name) msg.name = m.name;
            return msg;
        });

        const model = config.OPENROUTER_MODEL === "openrouter/free"
            ? "google/gemini-2.0-flash-001"
            : config.OPENROUTER_MODEL;

        const requestBody = {
            messages: cleanMessages,
            model: model,
            tools: tools?.length ? tools : undefined,
            tool_choice: tools?.length ? "auto" : undefined,
        };

        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${config.OPENROUTER_API_KEY}`,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://railway.app", // Opcional para OpenRouter
                "X-Title": "OpenNext"
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`OpenRouter Error: ${response.status} ${errorText}`);
        }

        const data = await response.json();
        return data.choices[0].message;
    } catch (error) {
        console.error("Error en OpenRouter:", error);
        throw error;
    }
}

export async function getAudioTranscription(filePath: string) {
    try {
        const transcription = await groq.audio.transcriptions.create({
            file: fs.createReadStream(filePath),
            model: "whisper-large-v3",
            response_format: "json",
            language: "es", // Forzar español para mejor precisión
        });

        return transcription.text;
    } catch (error) {
        console.error("Error en transcripción de Groq:", error);
        throw error;
    }
}
