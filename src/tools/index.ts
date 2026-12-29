import { googleTools } from "./google.js";
import { developerTools } from "./developer.js";
import { githubTools } from "./github.js";
import { dbTools } from "./database_gateways.js";
import { deployTools } from "./deploy.js";
import { imageTools } from "./images.js";
import { icloudTools } from "./icloud.js";
import { drawioTools } from "./drawio.js";
import { internetTools } from "./internet.js";
import { musicTools } from "./music.js";
import { memoryTools } from "./memory.js";
import { braveTools } from "./brave.js";
import { browserTools } from "./browser.js";
import { ghlTools } from "./ghl.js";
import { socialMediaTools } from "./social_media.js";
import { stitchTools } from "./stitch.js";
import { anydeskTools } from "./anydesk.js";
import { serverMonitorTools } from "./server_monitor.js";

export interface Tool {
    definition: {
        type: "function";
        function: {
            name: string;
            description: string;
            parameters: Record<string, any>;
        };
    };
    execute: (args: any) => Promise<string> | string;
}

export const tools: Record<string, Tool> = {
    ...googleTools,
    ...developerTools,
    ...githubTools,
    ...dbTools,
    ...deployTools,
    ...imageTools,
    ...icloudTools,
    ...drawioTools,
    ...internetTools,
    ...musicTools,
    ...memoryTools,
    ...braveTools,
    ...browserTools,
    ...ghlTools,
    ...socialMediaTools,
    ...anydeskTools,
    ...serverMonitorTools,
};

export function getToolDefinitions() {
    return Object.values(tools).map((t) => t.definition);
}
