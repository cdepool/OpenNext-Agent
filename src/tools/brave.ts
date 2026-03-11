import { Tool } from "./index.js";
import { config } from "../config.js";

// ──────────────────────────────────────────────
//  Brave Search — Alternativa a Tavily
//  Búsqueda web con privacidad, sin rastreo
// ──────────────────────────────────────────────
export const braveTools: Record<string, Tool> = {
    brave_search: {
        definition: {
            type: "function",
            function: {
                name: "brave_search",
                description: "Busca información en la web usando Brave Search (motor alternativo con mayor privacidad). Úsala cuando web_search no tenga resultados o quieras una segunda fuente de información.",
                parameters: {
                    type: "object",
                    properties: {
                        query: {
                            type: "string",
                            description: "La consulta de búsqueda."
                        },
                        count: {
                            type: "number",
                            description: "Número de resultados a retornar (1-20, default: 5)."
                        },
                        country: {
                            type: "string",
                            description: "Código de país para resultados localizados (ej: 'VE', 'US', 'ES')."
                        }
                    },
                    required: ["query"]
                }
            }
        },
        execute: async (args: { query: string; count?: number; country?: string }) => {
            if (!config.BRAVE_API_KEY) {
                return "Error: BRAVE_API_KEY no está configurada. Agrega tu API key en el archivo .env.";
            }

            try {
                const params = new URLSearchParams({
                    q: args.query,
                    count: String(Math.min(args.count || 5, 20)),
                    ...(args.country && { country: args.country })
                });

                const response = await fetch(
                    `https://api.search.brave.com/res/v1/web/search?${params}`,
                    {
                        headers: {
                            "Accept": "application/json",
                            "Accept-Encoding": "gzip",
                            "X-Subscription-Token": config.BRAVE_API_KEY
                        }
                    }
                );

                if (!response.ok) {
                    const err = await response.text();
                    return `Error en Brave Search: ${response.status} ${err}`;
                }

                const data = await response.json() as any;
                const results = data?.web?.results || [];

                if (results.length === 0) {
                    return `No se encontraron resultados en Brave Search para: "${args.query}"`;
                }

                let output = `🦁 **Brave Search — "${args.query}"** (${results.length} resultados)\n\n`;
                output += results.map((r: any, i: number) =>
                    `${i + 1}. **${r.title}**\n   ${r.description || "Sin descripción"}\n   🔗 ${r.url}`
                ).join("\n\n");

                return output;
            } catch (e: any) {
                return `Error al buscar con Brave: ${e.message}`;
            }
        }
    }
};
