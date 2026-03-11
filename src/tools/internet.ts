import { Tool } from "./index.js";
import { config } from "../config.js";
import { tavily } from "@tavily/core";

export const internetTools: Record<string, Tool> = {
    web_search: {
        definition: {
            type: "function",
            function: {
                name: "web_search",
                description: "Busca en la web información actualizada en tiempo real (noticias, clima, documentación, etc.).",
                parameters: {
                    type: "object",
                    properties: {
                        query: { type: "string", description: "La consulta de búsqueda." },
                        searchDepth: { type: "string", enum: ["basic", "advanced"], description: "Profundidad de la búsqueda (default: basic)." }
                    },
                    required: ["query"]
                }
            }
        },
        execute: async (args: { query: string; searchDepth?: "basic" | "advanced" }) => {
            if (!config.TAVILY_API_KEY) {
                return "Error: TAVILY_API_KEY no está configurada.";
            }

            try {
                const tvly = tavily({ apiKey: config.TAVILY_API_KEY });
                const searchResult = await tvly.search(args.query, {
                    searchDepth: args.searchDepth || "basic",
                    maxResults: 5
                });

                if (!searchResult.results || searchResult.results.length === 0) {
                    return "No se encontraron resultados para esta búsqueda.";
                }

                let output = `🌐 **Resultados de búsqueda para:** "${args.query}"\n\n`;
                output += searchResult.results.map((res: any, i: number) => {
                    return `${i + 1}. **${res.title}**\n   ${res.content}\n   🔗 [Leer más](${res.url})`;
                }).join("\n\n");

                return output;
            } catch (error: any) {
                return `Error al realizar la búsqueda web: ${error.message}`;
            }
        }
    }
};
