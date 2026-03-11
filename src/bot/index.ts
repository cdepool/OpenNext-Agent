import { Bot, InputFile } from "grammy";
import { config } from "../config.js";
import { whitelistMiddleware } from "./middleware.js";
import { runAgentLoop } from "../agent/index.js";
import { getAudioTranscription } from "../llm/index.js";
import { textToSpeech } from "../llm/voice.js";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

export const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

// Aplicar seguridad
bot.use(whitelistMiddleware);

// Comandos básicos
bot.command("start", (ctx) => ctx.reply("¡Hola! Soy OpenNext, tu asistente de élite. ¿En qué puedo ayudarte hoy?"));

const handleClear = async (ctx: any) => {
    const userId = ctx.from?.id.toString();
    if (userId) {
        const { database } = await import("../database/index.js");
        database.clearHistory(userId);
        await ctx.reply("✨ Historial limpiado. ¡Empecemos de cero!");
    }
};

bot.command(["clear", "Clear"], handleClear);

// Atrapamos variaciones de texto para limpieza
bot.hears([/^\?clear$/i, /^\/clear$/i], handleClear);

/**
 * Función auxiliar para descargar un archivo de Telegram
 */
async function downloadTelegramFile(fileId: string, destPath: string) {
    const file = await bot.api.getFile(fileId);
    const url = `https://api.telegram.org/file/bot${config.TELEGRAM_BOT_TOKEN}/${file.file_path}`;

    return new Promise<void>((resolve, reject) => {
        const fileStream = fs.createWriteStream(destPath);
        https.get(url, (response) => {
            response.pipe(fileStream);
            fileStream.on("finish", () => {
                fileStream.close();
                resolve();
            });
        }).on("error", (err) => {
            fs.unlink(destPath, () => { });
            reject(err);
        });
    });
}

// Manejo de mensajes de Voz y Audio
bot.on(["message:voice", "message:audio"], async (ctx) => {
    const userId = ctx.from.id.toString();
    const voice = ctx.message.voice || ctx.message.audio;
    if (!voice) return;

    await ctx.replyWithChatAction("typing");

    const tempId = voice.file_id.substring(0, 10);
    const tempPath = path.join(os.tmpdir(), `voice_${tempId}.ogg`);
    const responsePath = path.join(os.tmpdir(), `res_${tempId}.mp3`);

    try {
        console.log(`[BOT] Recibido mensaje de voz de user: ${userId}`);

        // 1. Descargar el audio
        console.log(`[BOT] Descargando audio (${voice.file_id})...`);
        await downloadTelegramFile(voice.file_id, tempPath);

        // 2. Transcribir con Groq
        console.log(`[BOT] Transcribiendo con Groq Whisper...`);
        const transcription = await getAudioTranscription(tempPath);
        console.log(`[BOT] Transcripción: "${transcription}"`);

        // 3. Pasar al agente
        console.log(`[BOT] Consultando al agente...`);
        const response = await runAgentLoop(userId, transcription);
        console.log(`[BOT] Respuesta del agente lista.`);

        // 4. Responder con voz
        let voiceSent = false;
        try {
            console.log(`[BOT] Generando voz con Edge TTS (Gratis)...`);
            await ctx.replyWithChatAction("record_voice");
            await textToSpeech(response, responsePath);
            console.log(`[BOT] Audio generado, enviando a Telegram...`);
            await ctx.replyWithVoice(new InputFile(responsePath));
            voiceSent = true;
        } catch (ttsError: any) {
            console.error("[BOT] Error en Edge TTS:", ttsError.message);
            // Si falla el audio, el bot continuará para enviar el texto
        }

        if (!voiceSent) {
            await ctx.reply(response);
        }

    } catch (error: any) {
        console.error("[BOT] Error en ciclo de voz:", error);
        await ctx.reply("Lo siento, tuve un problema al procesar el audio, pero aquí tienes mi respuesta:");
        if (error.response?.text) await ctx.reply(error.response.text);
    } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        if (fs.existsSync(responsePath)) fs.unlinkSync(responsePath);
    }
});

// Manejo de Fotos
bot.on("message:photo", async (ctx) => {
    const userId = ctx.from.id.toString();
    const photo = ctx.message.photo.pop(); // Obtener la versión de mayor resolución
    const caption = ctx.message.caption || "Analiza esta imagen";

    if (!photo) return;

    await ctx.replyWithChatAction("typing");

    const tempPath = path.join(os.tmpdir(), `photo_${photo.file_id}.jpg`);

    try {
        console.log(`[BOT] Recibida foto de user: ${userId}`);
        await downloadTelegramFile(photo.file_id, tempPath);

        const imageBase64 = fs.readFileSync(tempPath, { encoding: 'base64' });
        const dataUrl = `data:image/jpeg;base64,${imageBase64}`;

        const promptWithImage = `${caption}\n[REFERENCIA_IMAGEN: ${dataUrl.substring(0, 100)}...]`;

        // Pasamos el prompt al agente. La IA verá la URL base64 en el historial si lo configuramos, 
        // o mejor, el agente detectará el indicador de imagen.
        const response = await runAgentLoop(userId, `${caption} (Imagen adjunta en base64: ${dataUrl})`);

        await ctx.reply(response);
    } catch (error) {
        console.error("[BOT] Error procesando foto:", error);
        await ctx.reply("Error al procesar la imagen de referencia.");
    } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    }
});

// Manejo de mensajes de texto
bot.on("message:text", async (ctx) => {
    const userId = ctx.from.id.toString();
    const text = ctx.message.text;

    await ctx.replyWithChatAction("typing");

    try {
        const response = await runAgentLoop(userId, text);

        // Si el usuario pide explícitamente "voz", responder con audio
        const wantsVoice = text.toLowerCase().includes("voz") || text.toLowerCase().includes("habla");

        if (wantsVoice) {
            const responsePath = path.join(os.tmpdir(), `res_text_${Date.now()}.mp3`);
            try {
                await ctx.replyWithChatAction("record_voice");
                await textToSpeech(response, responsePath);
                await ctx.replyWithVoice(new InputFile(responsePath));
            } catch (ttsErr: any) {
                console.error("[BOT] Error TTS en texto:", ttsErr.message);
                await ctx.reply(response || "No tengo una respuesta en este momento.");
            } finally {
                if (fs.existsSync(responsePath)) fs.unlinkSync(responsePath);
            }
        } else {
            await ctx.reply(response || "No tengo una respuesta en este momento.");
        }
    } catch (error) {
        console.error("Error en el bot:", error);
        await ctx.reply("Ocurrió un error al procesar tu mensaje.");
    }
});
