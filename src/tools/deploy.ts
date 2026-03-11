import { exec } from "node:child_process";
import { promisify } from "node:util";
import { config } from "../config.js";
import { Tool } from "./index.js";

const execAsync = promisify(exec);

async function execVercel(command: string) {
    try {
        const token = config.VERCEL_TOKEN ? `--token ${config.VERCEL_TOKEN}` : "";
        const { stdout, stderr } = await execAsync(`npx vercel ${command} ${token} --yes`);
        return stdout || stderr;
    } catch (e: any) {
        return `Error en Vercel CLI: ${e.message}`;
    }
}

export const deployTools: Record<string, Tool> = {
    vercel_deploy: {
        definition: {
            type: "function",
            function: {
                name: "vercel_deploy",
                description: "Despliega el proyecto actual en Vercel.",
                parameters: {
                    type: "object",
                    properties: {
                        prod: { type: "boolean", description: "Si debe ser un despliegue de producción (defecto: false)." },
                    },
                },
            },
        },
        execute: async (args: { prod?: boolean }) => {
            const prodFlag = args.prod ? "--prod" : "";
            return execVercel(`deploy ${prodFlag}`);
        },
    },
    vercel_list: {
        definition: {
            type: "function",
            function: {
                name: "vercel_list",
                description: "Lista los despliegues en Vercel.",
                parameters: { type: "object", properties: {} },
            },
        },
        execute: async () => {
            return execVercel("list");
        },
    },
};
