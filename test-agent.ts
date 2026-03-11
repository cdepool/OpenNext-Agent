import { runAgentLoop } from "./src/agent/index.js";

async function test() {
    console.log("🚀 Iniciando prueba local del agente...");
    const response = await runAgentLoop("test-user", "Busca mi último correo de Google");
    console.log("\n🤖 Respuesta del Bot:");
    console.log(response);
}

test().catch(console.error);
