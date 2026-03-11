import { Bot, InputFile } from "grammy";
import { config } from "../config.js";
import { whitelistMiddleware } from "./middleware.js";
import { runAgentLoop, splitMessage } from "../agent/index.js";
import { getAudioTranscription } from "../llm/index.js";
import { textToSpeech } from "../llm/voice.js";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

export const bot = new Bot(config.TELEGRAM_BOT_TOKEN);

// Aplicar seguridad
bot.use(whitelistMiddleware);

// ─────────────────────────────────────────────────────
//  HELPER: Mantener el "typing..." activo durante ops largas
// ─────────────────────────────────────────────────────
async function keepTyping(ctx: any, intervalMs = 4000): Promise<() => void> {
    let active = true;
    const loop = async () => {
        while (active) {
            try { await ctx.replyWithChatAction("typing"); } catch { }
            await new Promise(r => setTimeout(r, intervalMs));
        }
    };
    loop(); // sin await para que corra en background
    return () => { active = false; };
}

// ─────────────────────────────────────────────────────
//  HELPER: Enviar respuesta larga sin romper Telegram
// ─────────────────────────────────────────────────────
async function sendLongMessage(ctx: any, text: string) {
    const parts = splitMessage(text, 4000);
    for (const part of parts) {
        try {
            await ctx.reply(part, { parse_mode: "Markdown" });
        } catch {
            // Si falla el Markdown (caracteres no escapados), enviar como texto plano
            try {
                await ctx.reply(part);
            } catch (e) {
                console.error("[BOT] Error enviando mensaje:", e);
            }
        }
    }
}

// ─────────────────────────────────────────────────────
//  HELPER: Descargar archivo de Telegram
// ─────────────────────────────────────────────────────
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

// ─────────────────────────────────────────────────────
//  COMANDOS
// ─────────────────────────────────────────────────────
bot.command("start", async (ctx) => {
    const name = ctx.from?.first_name || "Campeón";
    await ctx.reply(
        `👋 ¡Hola, ${name}! Soy *OpenNext*, tu agente IA de élite.\n\n` +
        `Puedo ayudarte con:\n` +
        `• 💻 Desarrollo de software y DevOps\n` +
        `• 📧 Google Workspace (Gmail, Drive, Calendar)\n` +
        `• 🐙 GitHub y despliegues en Vercel\n` +
        `• 🌐 Navegación web y automatización\n` +
        `• 🧠 Memoria persistente entre sesiones\n` +
        `• 🎵 iCloud, música y mucho más\n\n` +
        `Usa /help para ver todos los comandos.`,
        { parse_mode: "Markdown" }
    );
});

bot.command("help", async (ctx) => {
    await ctx.reply(
        `📖 *Comandos disponibles:*\n\n` +
        `/start — Bienvenida\n` +
        `/help — Esta ayuda\n` +
        `/clear — Limpiar historial de conversación\n` +
        `/memory — Ver tus memorias guardadas\n` +
        `/forget — Limpiar todas las memorias\n` +
        `/status — Estado del sistema\n\n` +
        `💡 *Tips:*\n` +
        `• Envíame un *mensaje de voz* — te respondo con audio\n` +
        `• Envíame una *foto* — la analizo o la uso de referencia\n` +
        `• Dime "en voz" en el texto — respondo con audio\n` +
        `• Puedo navegar webs, ejecutar código, buscar en internet y recordar cosas entre sesiones`,
        { parse_mode: "Markdown" }
    );
});

const handleClear = async (ctx: any) => {
    const userId = ctx.from?.id.toString();
    if (userId) {
        const { database } = await import("../database/index.js");
        database.clearHistory(userId);
        await ctx.reply("✨ Historial de conversación limpiado. ¡Empecemos de cero!");
    }
};

bot.command(["clear"], handleClear);
bot.hears([/^\?clear$/i, /^\/clear$/i], handleClear);

bot.command("memory", async (ctx) => {
    const userId = ctx.from?.id.toString();
    if (!userId) return;
    const stopTyping = await keepTyping(ctx);
    try {
        const response = await runAgentLoop({
            userId,
            userMessage: "Muéstrame todas mis memorias guardadas usando list_memories. Organízalas por categoría.",
            firstName: ctx.from?.first_name,
            username: ctx.from?.username,
        });
        stopTyping();
        await sendLongMessage(ctx, response);
    } catch (e) {
        stopTyping();
        await ctx.reply("❌ Error al recuperar memorias.");
    }
});

bot.command("forget", async (ctx) => {
    const userId = ctx.from?.id.toString();
    if (!userId) return;
    // Confirmación antes de borrar
    await ctx.reply(
        "⚠️ ¿Estás seguro de que quieres borrar TODAS tus memorias?\n" +
        "Responde *SI BORRAR* para confirmar, o cualquier otra cosa para cancelar.",
        { parse_mode: "Markdown" }
    );
    // Guardar estado de confirmación pendiente
    pendingForget.add(userId);
});

const pendingForget = new Set<string>();

bot.command("status", async (ctx) => {
    const uptime = process.uptime();
    const hours = Math.floor(uptime / 3600);
    const mins = Math.floor((uptime % 3600) / 60);
    const mem = process.memoryUsage();
    await ctx.reply(
        `⚡ *Estado de OpenNext*\n\n` +
        `• ✅ Bot activo\n` +
        `• ⏱️ Uptime: ${hours}h ${mins}m\n` +
        `• 🧠 RAM: ${Math.round(mem.heapUsed / 1024 / 1024)}MB usados\n` +
        `• 🕐 Hora Caracas: ${new Date().toLocaleString("es-VE", { timeZone: "America/Caracas" })}`,
        { parse_mode: "Markdown" }
    );
});

// ─────────────────────────────────────────────────────
//  MENSAJES DE VOZ Y AUDIO
// ─────────────────────────────────────────────────────
bot.on(["message:voice", "message:audio"], async (ctx) => {
    const userId = ctx.from.id.toString();
    const voice = ctx.message.voice || ctx.message.audio;
    if (!voice) return;

    const stopTyping = await keepTyping(ctx);
    const tempId = voice.file_id.substring(0, 10);
    const tempPath = path.join(os.tmpdir(), `voice_${tempId}.ogg`);
    const responsePath = path.join(os.tmpdir(), `res_${tempId}.mp3`);

    try {
        console.log(`[BOT] Voz recibida de user: ${userId}`);
        await downloadTelegramFile(voice.file_id, tempPath);

        const transcription = await getAudioTranscription(tempPath);
        console.log(`[BOT] Transcripción: "${transcription}"`);

        // Confirmar transcripción al usuario
        await ctx.reply(`🎤 _"${transcription}"_`, { parse_mode: "Markdown" });

        const response = await runAgentLoop({
            userId,
            userMessage: transcription,
            firstName: ctx.from?.first_name,
            username: ctx.from?.username,
        });

        stopTyping();

        // Intentar responder con voz
        let voiceSent = false;
        try {
            await ctx.replyWithChatAction("record_voice");
            await textToSpeech(response, responsePath);
            await ctx.replyWithVoice(new InputFile(responsePath));
            voiceSent = true;
        } catch (ttsError: any) {
            console.error("[BOT] Error en Edge TTS:", ttsError.message);
        }

        if (!voiceSent) {
            await sendLongMessage(ctx, response);
        }

    } catch (error: any) {
        stopTyping();
        console.error("[BOT] Error en ciclo de voz:", error.message);
        // Mostrar el error real al usuario (puede ser STT o red)
        const userMsg = error.message?.includes("transcribir") || error.message?.includes("Groq")
            ? `🎙️ ${error.message}`
            : "❌ Tuve un problema al procesar el audio. Intenta enviando tu mensaje en texto.";
        await ctx.reply(userMsg);
    } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        if (fs.existsSync(responsePath)) fs.unlinkSync(responsePath);
    }
});

// ─────────────────────────────────────────────────────
//  FOTOS
// ─────────────────────────────────────────────────────
bot.on("message:photo", async (ctx) => {
    const userId = ctx.from.id.toString();
    const photo = ctx.message.photo.pop();
    const caption = ctx.message.caption || "Analiza esta imagen y dime qué ves. Si es una imagen de referencia para crear algo, descríbela.";

    if (!photo) return;

    const stopTyping = await keepTyping(ctx);
    const tempPath = path.join(os.tmpdir(), `photo_${photo.file_id.substring(0, 10)}.jpg`);

    try {
        console.log(`[BOT] Foto recibida de user: ${userId}`);
        await downloadTelegramFile(photo.file_id, tempPath);
        const imageBase64 = fs.readFileSync(tempPath, { encoding: "base64" });
        const dataUrl = `data:image/jpeg;base64,${imageBase64}`;

        const response = await runAgentLoop({
            userId,
            userMessage: `${caption} (Imagen adjunta en base64: ${dataUrl})`,
            firstName: ctx.from?.first_name,
            username: ctx.from?.username,
        });

        stopTyping();
        await sendLongMessage(ctx, response);
    } catch (error) {
        stopTyping();
        console.error("[BOT] Error procesando foto:", error);
        await ctx.reply("❌ Error al procesar la imagen.");
    } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    }
});

// ─────────────────────────────────────────────────────
//  DOCUMENTOS Y ARCHIVOS
// ─────────────────────────────────────────────────────
bot.on("message:document", async (ctx) => {
    const userId = ctx.from.id.toString();
    const doc = ctx.message.document;
    const caption = ctx.message.caption || "Analiza este archivo.";

    const stopTyping = await keepTyping(ctx);
    const ext = doc.file_name?.split(".").pop() || "txt";
    const tempPath = path.join(os.tmpdir(), `doc_${doc.file_id.substring(0, 10)}.${ext}`);

    try {
        await downloadTelegramFile(doc.file_id, tempPath);
        const isText = ["txt", "md", "ts", "js", "py", "json", "yaml", "yml", "csv", "html", "css", "sh"].includes(ext);

        let userPrompt: string;
        if (isText) {
            const content = fs.readFileSync(tempPath, "utf-8");
            userPrompt = `${caption}\n\n[ARCHIVO: ${doc.file_name}]\n\`\`\`\n${content.substring(0, 10000)}\n\`\`\``;
        } else {
            userPrompt = `${caption} (Archivo adjunto: ${doc.file_name}, tipo: ${doc.mime_type || ext})`;
        }

        const response = await runAgentLoop({
            userId,
            userMessage: userPrompt,
            firstName: ctx.from?.first_name,
            username: ctx.from?.username,
        });

        stopTyping();
        await sendLongMessage(ctx, response);
    } catch (error) {
        stopTyping();
        console.error("[BOT] Error procesando documento:", error);
        await ctx.reply("❌ Error al procesar el documento.");
    } finally {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    }
});

// ─────────────────────────────────────────────────────
//  MENSAJES DE TEXTO
// ─────────────────────────────────────────────────────
bot.on("message:text", async (ctx) => {
    const userId = ctx.from.id.toString();
    const text = ctx.message.text;

    // Manejar confirmación de /forget
    if (pendingForget.has(userId)) {
        pendingForget.delete(userId);
        if (text.trim().toUpperCase() === "SI BORRAR") {
            try {
                const { database } = await import("../database/index.js");
                // Limpiar memorias via SQL directo
                await runAgentLoop({
                    userId,
                    userMessage: "Usa delete_memory para borrar todos mis recuerdos. Llama list_memories primero para obtener los IDs, luego borra cada uno.",
                    firstName: ctx.from?.first_name,
                    username: ctx.from?.username,
                });
                await ctx.reply("🗑️ Todas tus memorias han sido eliminadas.");
            } catch {
                await ctx.reply("❌ Error al eliminar memorias.");
            }
            return;
        } else {
            await ctx.reply("❌ Operación cancelada. Tus memorias están a salvo.");
            return;
        }
    }

    const stopTyping = await keepTyping(ctx);

    try {
        const response = await runAgentLoop({
            userId,
            userMessage: text,
            firstName: ctx.from?.first_name,
            username: ctx.from?.username,
        });

        stopTyping();

        // Si el usuario pide respuesta en voz
        const wantsVoice = /\b(en voz|voz|habla|háblame|dime en audio|responde con voz)\b/i.test(text);

        if (wantsVoice) {
            const responsePath = path.join(os.tmpdir(), `res_text_${Date.now()}.mp3`);
            try {
                await ctx.replyWithChatAction("record_voice");
                await textToSpeech(response, responsePath);
                await ctx.replyWithVoice(new InputFile(responsePath));
            } catch (ttsErr: any) {
                console.error("[BOT] Error TTS en texto:", ttsErr.message);
                await sendLongMessage(ctx, response);
            } finally {
                if (fs.existsSync(responsePath)) fs.unlinkSync(responsePath);
            }
        } else {
            await sendLongMessage(ctx, response);
        }
    } catch (error) {
        stopTyping();
        console.error("[BOT] Error en texto:", error);
        await ctx.reply("❌ Ocurrió un error al procesar tu mensaje. Intenta de nuevo.");
    }
});
