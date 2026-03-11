import { webhookCallback } from "grammy";
import { createServer } from "node:http";
import { bot } from "./bot/index.js";

const PORT = parseInt(process.env.PORT || "8080");

console.log("🚀 Iniciando OpenNext...");

const mode = process.env.NODE_ENV === "production" ? "webhook" : "polling";

if (mode === "webhook") {
    // En producción: Cloud Run recibe los webhooks de Telegram
    const handleUpdate = webhookCallback(bot, "http", "throw", 90000);

    const server = createServer(async (req, res) => {
        if (req.method === "POST" && req.url === "/webhook") {
            await handleUpdate(req, res);
        } else {
            res.writeHead(200);
            res.end("OpenNext is running ✅");
        }
    });

    server.listen(PORT, () => {
        console.log(`✅ Servidor webhook escuchando en el puerto ${PORT}`);
    });

    process.once("SIGINT", () => server.close());
    process.once("SIGTERM", () => server.close());
} else {
    // En desarrollo: long polling (npm run dev)
    bot.start({
        onStart: (botInfo) => {
            console.log(`✅ Bot @${botInfo.username} en línea (vía long polling)`);
        },
    });

    process.once("SIGINT", () => bot.stop());
    process.once("SIGTERM", () => bot.stop());
}
