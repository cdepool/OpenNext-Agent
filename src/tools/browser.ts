import { Tool } from "./index.js";
import { chromium, Browser, Page } from "playwright";

// ──────────────────────────────────────────────
//  Browser Tools — Automatización Web Real
//  Motor: Playwright + Chromium
// ──────────────────────────────────────────────

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
    if (!browser || !browser.isConnected()) {
        browser = await chromium.launch({
            headless: true,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu"
            ]
        });
    }
    return browser;
}

async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
    const b = await getBrowser();
    const page = await b.newPage();
    try {
        await page.setExtraHTTPHeaders({
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        });
        return await fn(page);
    } finally {
        await page.close();
    }
}

export const browserTools: Record<string, Tool> = {

    // ── NAVEGAR Y EXTRAER CONTENIDO ───────────
    browser_read_page: {
        definition: {
            type: "function",
            function: {
                name: "browser_read_page",
                description: "Navega a una URL y extrae el contenido de texto de la página web. Útil para leer páginas que requieren JavaScript, artículos detrás de menús dinámicos, dashboards, etc. Más potente que web_search porque extrae el contenido real de la página.",
                parameters: {
                    type: "object",
                    properties: {
                        url: {
                            type: "string",
                            description: "URL completa de la página a visitar."
                        },
                        wait_for: {
                            type: "string",
                            description: "Selector CSS a esperar antes de extraer contenido (opcional, ej: '#content', '.article')."
                        }
                    },
                    required: ["url"]
                }
            }
        },
        execute: async (args: { url: string; wait_for?: string }) => {
            try {
                const content = await withPage(async (page) => {
                    await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 30000 });

                    if (args.wait_for) {
                        await page.waitForSelector(args.wait_for, { timeout: 10000 }).catch(() => { });
                    } else {
                        await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => { });
                    }

                    // Eliminar elementos no informativos
                    await page.evaluate(() => {
                        document.querySelectorAll("script, style, nav, footer, header, iframe, [aria-hidden='true']")
                            .forEach(el => el.remove());
                    });

                    const text = await page.evaluate(() => document.body?.innerText || "");
                    return text.replace(/\n{3,}/g, "\n\n").trim().substring(0, 8000);
                });

                return `🌐 **Contenido de:** ${args.url}\n\n${content}`;
            } catch (e: any) {
                return `Error al navegar la página: ${e.message}`;
            }
        }
    },

    // ── CAPTURA DE PANTALLA ───────────────────
    browser_screenshot: {
        definition: {
            type: "function",
            function: {
                name: "browser_screenshot",
                description: "Toma una captura de pantalla de una página web y la guarda como archivo PNG. Útil para verificar el estado visual de una app o página.",
                parameters: {
                    type: "object",
                    properties: {
                        url: {
                            type: "string",
                            description: "URL de la página a capturar."
                        },
                        output_path: {
                            type: "string",
                            description: "Ruta donde guardar el screenshot (ej: './screenshot.png')."
                        },
                        full_page: {
                            type: "boolean",
                            description: "Si true, captura toda la página (no solo la vista). Default: false."
                        }
                    },
                    required: ["url", "output_path"]
                }
            }
        },
        execute: async (args: { url: string; output_path: string; full_page?: boolean }) => {
            try {
                await withPage(async (page) => {
                    await page.goto(args.url, { waitUntil: "networkidle", timeout: 30000 });
                    await page.screenshot({
                        path: args.output_path,
                        fullPage: args.full_page ?? false
                    });
                });
                return `📸 Screenshot guardado en: ${args.output_path}`;
            } catch (e: any) {
                return `Error al tomar screenshot: ${e.message}`;
            }
        }
    },

    // ── HACER CLICK ───────────────────────────
    browser_click: {
        definition: {
            type: "function",
            function: {
                name: "browser_click",
                description: "Navega a una URL y hace click en un elemento específico (botón, link, etc.).",
                parameters: {
                    type: "object",
                    properties: {
                        url: {
                            type: "string",
                            description: "URL de la página."
                        },
                        selector: {
                            type: "string",
                            description: "Selector CSS o texto del elemento en el que hacer click."
                        },
                        text: {
                            type: "string",
                            description: "Texto exacto del elemento si no se usa selector CSS."
                        }
                    },
                    required: ["url"]
                }
            }
        },
        execute: async (args: { url: string; selector?: string; text?: string }) => {
            try {
                const result = await withPage(async (page) => {
                    await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 30000 });

                    if (args.text) {
                        await page.getByText(args.text).first().click();
                    } else if (args.selector) {
                        await page.click(args.selector);
                    } else {
                        return "Error: debes proporcionar selector o text.";
                    }

                    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => { });
                    const text = await page.evaluate(() => document.body?.innerText || "");
                    return text.replace(/\n{3,}/g, "\n\n").trim().substring(0, 4000);
                });
                return `✅ Click realizado. Contenido resultante:\n\n${result}`;
            } catch (e: any) {
                return `Error al hacer click: ${e.message}`;
            }
        }
    },

    // ── LLENAR FORMULARIO ─────────────────────
    browser_fill_form: {
        definition: {
            type: "function",
            function: {
                name: "browser_fill_form",
                description: "Navega a una URL, llena campos de un formulario y lo envía. Útil para automatizar logins, búsquedas o formularios de registro.",
                parameters: {
                    type: "object",
                    properties: {
                        url: {
                            type: "string",
                            description: "URL de la página con el formulario."
                        },
                        fields: {
                            type: "array",
                            description: "Lista de campos a llenar.",
                            items: {
                                type: "object",
                                properties: {
                                    selector: { type: "string", description: "Selector CSS del campo." },
                                    value: { type: "string", description: "Valor a escribir en el campo." }
                                }
                            }
                        },
                        submit_selector: {
                            type: "string",
                            description: "Selector CSS del botón de envío (opcional)."
                        }
                    },
                    required: ["url", "fields"]
                }
            }
        },
        execute: async (args: { url: string; fields: { selector: string; value: string }[]; submit_selector?: string }) => {
            try {
                const result = await withPage(async (page) => {
                    await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 30000 });

                    for (const field of args.fields) {
                        await page.fill(field.selector, field.value);
                    }

                    if (args.submit_selector) {
                        await page.click(args.submit_selector);
                        await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => { });
                    }

                    const text = await page.evaluate(() => document.body?.innerText || "");
                    return text.replace(/\n{3,}/g, "\n\n").trim().substring(0, 4000);
                });
                return `✅ Formulario enviado. Resultado:\n\n${result}`;
            } catch (e: any) {
                return `Error al llenar formulario: ${e.message}`;
            }
        }
    }
};
