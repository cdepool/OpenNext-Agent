import { Tool } from "./index.js";
import ytdl from "@distube/ytdl-core";
import ffmpeg from "fluent-ffmpeg";
import sql from "mssql";
import { config } from "../config.js";
import fs from "node:fs";
import path from "node:path";

// Configuración de base de datos para Jazler SOHO (valores por defecto)
const jazlerConfig = {
    user: process.env.JAZLER_DB_USER || "sa",
    password: process.env.JAZLER_DB_PASSWORD || "jazler",
    server: process.env.JAZLER_DB_SERVER || "localhost",
    database: process.env.JAZLER_DB_NAME || "JazlerSOHO",
    options: {
        encrypt: false, // Depende de la configuración de SQL Server
        trustServerCertificate: true
    }
};

export const musicTools: Record<string, Tool> = {
    music_download_from_youtube: {
        definition: {
            type: "function",
            function: {
                name: "music_download_from_youtube",
                description: "Busca y descarga un tema musical de YouTube y lo convierte a MP3.",
                parameters: {
                    type: "object",
                    properties: {
                        url: { type: "string", description: "URL del video de YouTube." },
                        filename: { type: "string", description: "Nombre del archivo de salida (sin extensión)." }
                    },
                    required: ["url", "filename"]
                }
            }
        },
        execute: async (args: { url: string; filename: string }) => {
            try {
                const outputDir = path.join(process.cwd(), "downloads");
                if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

                const outputPath = path.join(outputDir, `${args.filename}.mp3`);

                return new Promise((resolve, reject) => {
                    const stream = ytdl(args.url, { quality: "highestaudio" });
                    
                    // Intentar con FFmpeg
                    ffmpeg(stream)
                        .audioBitrate(192)
                        .toFormat("mp3")
                        .save(outputPath)
                        .on("end", () => {
                            resolve(`✅ Multimedia descargada y convertida a MP3 en: ${outputPath}`);
                        })
                        .on("error", (err) => {
                            console.warn(`[Music] FFmpeg falló o no existe (${err.message}). Intentando descarga directa...`);
                            
                            // Fallback: Descarga directa del stream original (suele ser m4a/webm)
                            const rawPath = path.join(outputDir, `${args.filename}.m4a`);
                            const rawStream = ytdl(args.url, { quality: "highestaudio" });
                            const fileStream = fs.createWriteStream(rawPath);
                            
                            rawStream.pipe(fileStream);
                            fileStream.on("finish", () => {
                                resolve(`✅ Descarga directa completada (sin conversión) en: ${rawPath}`);
                            });
                            fileStream.on("error", (e) => reject(`❌ Error en descarga directa: ${e.message}`));
                        });
                });
            } catch (error: any) {
                return `Error al descargar de YouTube: ${error.message}`;
            }
        }
    },
    jazler_sync_forecast: {
        definition: {
            type: "function",
            function: {
                name: "jazler_sync_forecast",
                description: "Registra un archivo de audio en la sección de 'Pronósticos' de Jazler SOHO.",
                parameters: {
                    type: "object",
                    properties: {
                        filePath: { type: "string", description: "Ruta absoluta del archivo MP3." },
                        artist: { type: "string", description: "Nombre del artista." },
                        title: { type: "string", description: "Título de la canción." }
                    },
                    required: ["filePath", "artist", "title"]
                }
            }
        },
        execute: async (args: { filePath: string; artist: string; title: string }) => {
            try {
                const pool = await sql.connect(jazlerConfig);

                // NOTA: Los nombres de tablas y campos pueden variar según la versión.
                // Generalmente Jazler usa una tabla 'Songs' o similar. 
                // Para 'Pronósticos' suele haber una categoría ID específica.
                // Este es un ejemplo conceptual de inserción.

                const query = `
                    INSERT INTO Songs (Artist, Title, FilePath, CategoryID, DateAdded)
                    VALUES (@artist, @title, @path, (SELECT ID FROM Categories WHERE Name = 'Forecasts'), GETDATE())
                `;

                await pool.request()
                    .input("artist", sql.NVarChar, args.artist)
                    .input("title", sql.NVarChar, args.title)
                    .input("path", sql.NVarChar, args.filePath)
                    .query(query);

                await pool.close();
                return `✅ Canción '${args.artist} - ${args.title}' sincronizada correctamente con Jazler SOHO.`;
            } catch (error: any) {
                return `Error al sincronizar con Jazler SOHO: ${error.message}. Asegúrate de que los parámetros de DB sean correctos.`;
            }
        }
    }
};
