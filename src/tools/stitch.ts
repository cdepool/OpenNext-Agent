import { config } from "../config.js";
import { Tool } from "./index.js";

const STITCH_URL = "https://stitch.googleapis.com/mcp";
const API_KEY = config.STITCH_API_KEY || process.env.STITCH_API_KEY || "";

export const stitchTools: Record<string, Tool> = {
    stitch_generate_ui: {
        definition: {
            type: "function",
            function: {
                name: "stitch_generate_ui",
                description: "Genera un diseño de interfaz de usuario profesional (Mobile/Desktop) basado en una descripción de texto usando Google Stitch.",
                parameters: {
                    type: "object",
                    properties: {
                        prompt: {
                            type: "string",
                            description: "Descripción detallada del diseño (ej: 'Una app de podcast minimalista con tonos oscuros y neón')."
                        },
                        projectId: {
                            type: "string",
                            description: "ID del proyecto existente (opcional). Si no se provee, se usa uno por defecto o se pide crear uno."
                        }
                    },
                    required: ["prompt"]
                }
            }
        },
        execute: async (args: { prompt: string; projectId?: string }) => {
            try {
                // Implementación simplificada para llamar al MCP de Stitch via HTTP JSON-RPC
                const response = await fetch(STITCH_URL, {
                    method: "POST",
                    headers: {
                        "X-Goog-Api-Key": API_KEY,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        jsonrpc: "2.0",
                        id: Date.now(),
                        method: "generate_screen_from_text",
                        params: {
                            projectId: args.projectId || "923717902978609688", // Usando uno existente como fallback o el bot debería manejarlo
                            prompt: args.prompt
                        }
                    })
                });

                const data = await response.json() as any;
                if (data.error) throw new Error(data.error.message);

                return `🎨 **Diseño en proceso:** He enviado tu solicitud a Google Stitch. \n\nPrompt: "${args.prompt}"\nEl diseño se está generando en el proyecto.`;
            } catch (e: any) {
                return `❌ Error al conectar con Stitch: ${e.message}`;
            }
        }
    }
};
