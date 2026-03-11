import { webhookCallback } from "grammy";
import { createServer } from "node:http";
import { bot } from "./bot/index.js";

const PORT = parseInt(process.env.PORT || "8080");

console.log("🚀 Iniciando OpenNext v2...");
console.log(`📦 Entorno: ${process.env.NODE_ENV || "development"}`);
console.log(`🕐 Hora Caracas: ${new Date().toLocaleString("es-VE", { timeZone: "America/Caracas" })}`);

// Manejo global de errores no capturados — evita que el bot crashee
process.on("uncaughtException", (err) => {
    console.error("💥 Error no capturado:", err);
    // Solo terminar en errores críticos, no en errores de red normales
    if (err.message?.includes("ENOMEM") || err.message?.includes("ENOSPC")) {
        process.exit(1);
    }
});

process.on("unhandledRejection", (reason) => {
    console.error("⚠️ Promesa rechazada no manejada:", reason);
});

const mode = process.env.NODE_ENV === "production" ? "webhook" : "polling";

if (mode === "webhook") {
    // Producción: Cloud Run / Railway recibe webhooks de Telegram
    const handleUpdate = webhookCallback(bot, "http", "throw", 90000);

    const server = createServer(async (req, res) => {
        if (req.method === "POST" && req.url === "/webhook") {
            await handleUpdate(req, res);
        } else if (req.url === "/health") {
            // Health check endpoint para Cloud Run
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                status: "ok",
                uptime: process.uptime(),
                timestamp: new Date().toISOString()
            }));
        } else {
            res.writeHead(200);
            res.end("OpenNext v2 is running ✅");
        }
    });

    server.listen(PORT, () => {
        console.log(`✅ Servidor webhook escuchando en el puerto ${PORT}`);
    });

    process.once("SIGINT", () => { server.close(); process.exit(0); });
    process.once("SIGTERM", () => { server.close(); process.exit(0); });
} else {
    // Desarrollo: long polling
    bot.start({
        onStart: (botInfo) => {
            console.log(`✅ Bot @${botInfo.username} en línea (long polling)`);
            console.log(`🤖 Nombre: ${botInfo.first_name}`);
        },
        allowed_updates: ["message", "callback_query"], // Solo escuchar lo que necesitamos
    });

    process.once("SIGINT", () => bot.stop());
    process.once("SIGTERM", () => bot.stop());
}
