import { Context, NextFunction } from "grammy";
import { config } from "../config.js";

export async function whitelistMiddleware(ctx: Context, next: NextFunction) {
    const userId = ctx.from?.id.toString();

    if (!userId || !config.TELEGRAM_ALLOWED_USER_IDS.includes(userId)) {
        console.warn(`🛑 Acceso denegado para el usuario: ${userId}`);
        // Opcional: enviar un mensaje de error si no está en la whitelist
        // await ctx.reply("Acceso no autorizado.");
        return;
    }

    await next();
}
