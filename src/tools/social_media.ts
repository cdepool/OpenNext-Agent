import { Tool } from "./index.js";
import { imageTools } from "./images.js";

// ──────────────────────────────────────────────────────────────────────────────
//  Social Media & Creative Director Tools
//  Capacidades: Creación de contenido, estrategia de redes, generación de
//  copys persuasivos y diseño visual para Instagram y Facebook.
// ──────────────────────────────────────────────────────────────────────────────

export const socialMediaTools: Record<string, Tool> = {

    // ── GENERAR POST CREATIVO ───────────────────────────────────────────────
    social_generate_post_plan: {
        definition: {
            type: "function",
            function: {
                name: "social_generate_post_plan",
                description: "Crea un plan completo para un post de Instagram/Facebook. Incluye Copy persuasivo, sugerencia de imagen (prompt), hashtags y mejor horario para publicar.",
                parameters: {
                    type: "object",
                    properties: {
                        topic: { type: "string", description: "Tema central del post." },
                        goal: { type: "string", description: "Objetivo: Venta, Engagement, Educación o Branding." },
                        tone: { type: "string", description: "Tono de voz: Profesional, divertido, inspirador, etc." },
                        target_audience: { type: "string", description: "Público al que va dirigido." }
                    },
                    required: ["topic"]
                }
            }
        },
        execute: async (args: { topic: string; goal?: string; tone?: string; target_audience?: string }) => {
            // Esta herramienta es principalmente lógica de asistente, pero estructurada como tool 
            // para que el agente piense sistemáticamente en la creación de contenido.
            return `🚀 **Plan de Contenido Creativo**\n\n` +
                `📌 **Tema:** ${args.topic}\n` +
                `🎯 **Objetivo:** ${args.goal || "Engagement"}\n` +
                `🗣️ **Tono:** ${args.tone || "Profesional y atractivo"}\n\n` +
                `--- GENERANDO COPY Y ESTRATEGIA EN BREVE ---` +
                `*(Nota: Como Director Creativo, ahora procedo a redactar el post final basado en este plan)*`;
        }
    },

    // ── ANALIZAR TENDENCIAS PARA HOY ──────────────────────────────────────────
    social_analyze_trends: {
        definition: {
            type: "function",
            function: {
                name: "social_analyze_trends",
                description: "Investiga tendencias actuales en redes sociales para un nicho específico usando búsqueda web.",
                parameters: {
                    type: "object",
                    properties: {
                        niche: { type: "string", description: "Nicho de mercado (ej: Inmobiliaria, IA, Fitness)." }
                    },
                    required: ["niche"]
                }
            }
        },
        execute: async (args: { niche: string }) => {
            // El agente usará web_search después de esto, esto es un disparador de rol
            return `🔍 Analizando tendencias actuales para el nicho: **${args.niche}**...`;
        }
    }
};
