import OpenAI from "openai";
import db from "../database/db.js";

type Settings = {
    baseURL: string;
    apiKey: string;
    model: string;
    imageModel: string;
};

function resolve(value: string): string {
    if (value.startsWith("env:")) {
        const key = value.slice(4);
        const resolved = process.env[key];
        if (!resolved) throw new Error(`Missing environment variable: ${key}`);
        return resolved;
    }
    return value;
}

export async function getSettings(): Promise<Settings> {
    await db.query(
        `INSERT INTO settings (id, base_url, api_key, model, image_model)
        VALUES (1, 'https://integrate.api.nvidia.com/v1', 'env:NVIDIA_API_KEY', '', '')
        ON CONFLICT (id) DO NOTHING`,
    );

    const settings = await db.query("SELECT * FROM settings WHERE id = 1");

    return {
        baseURL: settings.rows[0].base_url,
        apiKey: settings.rows[0].api_key,
        model: settings.rows[0].model,
        imageModel: settings.rows[0].image_model,
    };
}

export async function updateSettings(
    baseURL: string | null,
    apiKey: string | null,
    model: string | null,
    imageModel: string | null,
) {
    const settings = await getSettings();

    const newSettings: Settings = {
        baseURL: baseURL ?? settings.baseURL,
        apiKey: apiKey ?? settings.apiKey,
        model: model ?? settings.model,
        imageModel: imageModel ?? settings.imageModel,
    };

    await db.query(
        `INSERT INTO settings (id, base_url, api_key, model, image_model)
        VALUES (1, $1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET
            base_url = EXCLUDED.base_url,
            api_key = EXCLUDED.api_key,
            model = EXCLUDED.model,
            image_model = EXCLUDED.image_model`,
        [newSettings.baseURL, newSettings.apiKey, newSettings.model, newSettings.imageModel],
    );
}

let cachedClient: OpenAI | null = null;

let cachedConfig: {
    baseURL: string;
    apiKey: string;
} | null = null;

export async function getClient(settings?: Settings) {
    const currentSettings = settings ?? (await getSettings());
    const baseURL = currentSettings.baseURL;
    const apiKey = resolve(currentSettings.apiKey);

    if (!cachedClient || cachedConfig?.baseURL !== baseURL || cachedConfig?.apiKey !== apiKey) {
        cachedClient = new OpenAI({ baseURL, apiKey });
        cachedConfig = { baseURL, apiKey };
    }

    return cachedClient;
}
