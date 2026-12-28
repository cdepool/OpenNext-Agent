import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
    TELEGRAM_BOT_TOKEN: z.string().transform((s) => s.trim()),
    TELEGRAM_ALLOWED_USER_IDS: z.string().transform((s) => s.split(",").map((id) => id.trim())),
    GROQ_API_KEY: z.string(),
    OPENROUTER_API_KEY: z.string().optional(),
    OPENROUTER_MODEL: z.string().default("openrouter/free"),
    DB_PATH: z.string().default("./memory.db"),
    GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
    ELEVENLABS_API_KEY: z.string().optional(),
    GOG_ACCOUNT: z.string().optional(),
    GOG_SESSION_JSON: z.string().optional(),
    GOG_CLIENT_SECRET_JSON: z.string().optional(),
    GITHUB_TOKEN: z.string().optional(),
    SUPABASE_URL: z.string().optional(),
    SUPABASE_KEY: z.string().optional(),
    FIREBASE_TOKEN: z.string().optional(),
    VERCEL_TOKEN: z.string().optional(),
    ICLOUD_EMAIL: z.string().optional(),
    ICLOUD_PASSWORD: z.string().optional(),
    TAVILY_API_KEY: z.string().optional(),
    BRAVE_API_KEY: z.string().optional(),
    JAZLER_DB_USER: z.string().optional(),
    JAZLER_DB_PASSWORD: z.string().optional(),
    JAZLER_DB_SERVER: z.string().optional(),
    JAZLER_DB_NAME: z.string().optional(),
    GHL_API_KEY: z.string().optional(),
    GHL_LOCATION_ID: z.string().optional(),
    OLLAMA_URL: z.string().optional().default("http://localhost:11434"),
    OLLAMA_MODEL: z.string().optional().default("llama3.2"),
    HETZNER_AI_URL: z.string().optional().default("https://inference.hetzner.com/api/v1/chat/completions"),
    HETZNER_AI_TOKEN: z.string().optional(),
    HETZNER_AI_MODEL: z.string().optional().default("Qwen/Qwen3.8-27B"),
    NEXT_STREAM_SUPABASE_URL: z.string().optional(),
    NEXT_STREAM_SUPABASE_KEY: z.string().optional(),
    STITCH_API_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error("❌ Error en las variables de entorno:", parsed.error.flatten().fieldErrors);
    process.exit(1);
}

export const config = parsed.data;
