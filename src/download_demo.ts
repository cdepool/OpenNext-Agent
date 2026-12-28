import { musicTools } from './tools/music.js';

async function main() {
    try {
        console.log("Iniciando descarga...");
        const result = await musicTools.music_download_from_youtube.execute({ 
            url: 'https://www.youtube.com/watch?v=p7ZsBPK656s', 
            filename: 'demo_song' 
        });
        console.log(result);
    } catch (error) {
        console.error("Error en script de descarga:", error);
    }
}

main();
