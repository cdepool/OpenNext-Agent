import { exec } from "node:child_process";
import { promisify } from "node:util";
import { config } from "../config.js";
import { Tool } from "./index.js";

const execAsync = promisify(exec);

async function execDevTool(command: string) {
    try {
        const { stdout, stderr } = await execAsync(command);
        return stdout || stderr;
    } catch (e: any) {
        return `Error ejecucción: ${e.message}`;
    }
}

export const dbTools: Record<string, Tool> = {
    supabase_query: {
        definition: {
            type: "function",
            function: {
                name: "supabase_query",
                description: "Ejecuta una consulta SQL en Supabase.",
                parameters: {
                    type: "object",
                    properties: {
                        sql: { type: "string", description: "Consulta SQL a ejecutar." },
                    },
                    required: ["sql"],
                },
            },
        },
        execute: async (args: { sql: string }) => {
            // Requiere SUPABASE_ACCESS_TOKEN o configuración previa
            return execDevTool(`npx supabase db query "${args.sql}"`);
        },
    },
    firebase_deploy: {
        definition: {
            type: "function",
            function: {
                name: "firebase_deploy",
                description: "Despliega recursos en Firebase (hosting, functions, etc).",
                parameters: {
                    type: "object",
                    properties: {
                        only: { type: "string", description: "Opcional: solo despliega ciertos recursos (ej: 'hosting')." },
                    },
                },
            },
        },
        execute: async (args: { only?: string }) => {
            const onlyFlag = args.only ? `--only ${args.only}` : "";
            const token = config.FIREBASE_TOKEN ? `--token ${config.FIREBASE_TOKEN}` : "";
            return execDevTool(`npx firebase deploy ${onlyFlag} ${token}`);
        },
    },
};
