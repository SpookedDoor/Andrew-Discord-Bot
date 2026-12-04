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

    if (images) console.log("Searching images...");
    else console.log("Searching the internet...");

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
