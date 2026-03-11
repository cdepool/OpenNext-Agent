import { EdgeTTS } from "edge-tts-universal";
import fs from "node:fs";

/**
 * Genera un archivo de audio a partir de texto usando Microsoft Edge TTS (Gratis y Libre).
 * @param text Texto a convertir
 * @param fileName Ruta completa del archivo de salida
 */
export async function textToSpeech(text: string, fileName: string): Promise<string> {
    try {
        console.log(`[TTS] Iniciando síntesis para: "${text.substring(0, 30)}..."`);

        // La clase EdgeTTS en edge-tts-universal recibe (text, voice, options)
        const tts = new EdgeTTS(text, "es-ES-AlvaroNeural");

        const result = await tts.synthesize();

        if (!result.audio) {
            throw new Error("No se recibió audio del servicio de TTS.");
        }

        // Convertir Blob a Buffer de Node.js
        const arrayBuffer = await result.audio.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Guardar el archivo en disco
        fs.writeFileSync(fileName, buffer);

        console.log(`[TTS] Audio generado con éxito en: ${fileName} (${buffer.length} bytes)`);
        return fileName;
    } catch (error: any) {
        console.error("❌ Error en Microsoft Edge TTS (Universal):", error.message);
        throw error;
    }
}
