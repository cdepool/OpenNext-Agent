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
            try {
                console.log(`[🔎 BUSCANDO EN WEB (Libre)]: ${args.query}`);
                const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(args.query)}`;
                
                // Fetch haciendose pasar por un navegador real (Chrome) para evitar bloqueos
                const response = await fetch(url, {
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
                });
                
                if (!response.ok) {
                    return `Error buscando en internet: Status ${response.status}. Intenta ser más específico o usa las herramientas del navegador Web interactivo.`;
                }
                
                const html = await response.text();
                const results: any[] = [];
                
                // Raspador de HTML básico: Extraemos el enlace y el resumen de los resultados de DuckDuckGo
                const regex = /<a class="result__url" href="([^"]+)".*?>.*?<a class="result__snippet[^>]*>(.*?)<\/a>/gs;
                let match;
                
                while ((match = regex.exec(html)) !== null && results.length < 5) {
                    const urlStr = match[1];
                    // Limpiamos etiquetas HTML residuales
                    const contentStr = match[2].replace(/<\/?[^>]+(>|$)/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
                    
                    // Asegurarse de que no sea un enlace de publicidad interno
                    if (urlStr.startsWith("http")) {
                        results.push({ url: urlStr, content: contentStr });
                    }
                }

                if (results.length === 0) {
                    return "No se encontraron resultados públicos o DuckDuckGo bloqueó temporalmente la búsqueda libre. Intenta usando la herramienta de leer una página específica.";
                }

                let output = `🌐 **Resultados Web Libres para:** "${args.query}"\n\n`;
                output += results.map((res: any, i: number) => {
                    return `${i + 1}. **Resumen:** ${res.content}\n   🔗 [Fuente Original](${res.url})`;
                }).join("\n\n");

                return output;
            } catch (error: any) {
                return `Error interno al realizar la búsqueda web: ${error.message}`;
            }
        }
    }
};
