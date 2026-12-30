import type OpenAI from "openai";

export async function search(query: string, images = false) {
    const apiKey = process.env.GOOGLE_API_KEY;
    const searchEngineId = process.env.GOOGLE_CSE_ID;

    if (!apiKey || !searchEngineId) throw new Error("Google Search API credentials are missing");

    const params = new URLSearchParams({
        key: apiKey,
        cx: searchEngineId,
        q: query,
        num: "10",
    });

    if (images) params.set("searchType", "image");

    if (images) console.log(`Searching images...\nQuery: ${query}`);
    else console.log(`Searching the internet...\nQuery: ${query}`);

    const response = await fetch(`https://www.googleapis.com/customsearch/v1?${params}`);

    if (!response.ok) {
        throw new Error(`Google Search failed: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return {
        totalResults: Number(data.searchInformation?.totalResults ?? 0),
        results: data.items ?? [],
    };
}

export const searchTool: OpenAI.Chat.Completions.ChatCompletionTool = {
    type: "function",
    function: {
        name: "websearch",
        description:
            "Search the internet for information. Use this tool whenever the user asks to find out, look up, or asks a question about current, recent, latest, or time-sensitive information. Do not answer questions about current information from memory when web search is available. Only skip searching for stable general knowledge or when the user explicitly asks you not to search.",
        parameters: {
            type: "object",
            properties: {
                query: {
                    type: "string",
                    description:
                        "A concise search query containing the subject and relevant details.",
                },
                images: {
                    type: "boolean",
                    description:
                        "Whether to search for images. True only for requests to find or show images; false for normal web research.",
                },
            },
            required: ["query", "images"],
            additionalProperties: false,
        },
        strict: true,
    },
};
