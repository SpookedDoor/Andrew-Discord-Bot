import {
    ActivityType,
    ChatInputCommandInteraction,
    MessageFlags,
    SlashCommandBuilder,
    TextChannel,
} from "discord.js";
import type OpenAI from "openai";
import { getClient, getSettings } from "../../ai/aiSettings.js";
import getContent from "../../ai/characterPrompt.js";
import { search, searchTool } from "../../services/search.js";
import { cleanReply } from "../../utils/cleanReply.js";

const LASTFM_API_KEY = process.env.LASTFM_API_KEY;

type TrackInfo = {
    name: string;
    listeners: number;
    playcount: number;
    artist: {
        name: string;
    };
    album: {
        artist: string;
        title: string;
    };
    toptags: {
        tag: {
            name: string;
        }[];
    };
    wiki: {
        summary: string;
        content: string;
    };
};

async function getTrackInfo(artist: string, track: string): Promise<TrackInfo | null> {
    const res = await fetch(
        `https://ws.audioscrobbler.com/2.0/?method=track.getInfo&api_key=${LASTFM_API_KEY}&artist=${encodeURIComponent(artist)}&track=${encodeURIComponent(track)}&format=json&limit=1`,
    );
    const data = await res.json();
    if (!data.track) return null;
    return data.track;
}

function getTags(trackData: TrackInfo) {
    const tags = trackData?.toptags?.tag;
    if (!tags) return "";
    const tagArray = Array.isArray(tags) ? tags : [tags];
    return tagArray
        .map((t) => t.name)
        .filter(Boolean)
        .join(", ");
}

function getSummary(trackData: TrackInfo) {
    const summary = trackData?.wiki?.summary;
    if (!summary) return "";
    return summary;
}

function cleanArtist(artist: string) {
    return (artist.split(";")[0] as string).trim();
}

async function getRelevantInfo(artist: string, track: string): Promise<string | null> {
    const trackData = await getTrackInfo(cleanArtist(artist), track);
    if (!trackData) return null;

    const listeners = trackData.listeners;
    const playcount = trackData.playcount;

    const tags = getTags(trackData);
    const summary = getSummary(trackData);

    return [
        "Track Info:",
        `Listeners: ${listeners}`,
        `Total Playcount: ${playcount}`,
        tags ? `Tags: ${tags}` : null,
        summary ? `Summary: ${summary}` : null,
    ]
        .filter(Boolean)
        .join("\n");
}

async function rateSong(trackInfo: string, extraInfo: string | null, location: string) {
    const settings = await getSettings();
    const openai = await getClient(settings);
    const { model } = settings;

    const prompt = `Rate this song: ${trackInfo}`;

    console.log(`Model used: ${model}, Location: ${location}, Prompt: ${prompt}`);

    const finalPrompt = [
        prompt,
        `If the song isn't made by Kanye, don't mention Kanye and don't complain if it isn't Kanye. Don't mention playcount or listeners. 
        Give a detailed review. Give a score out of 10.`,
        extraInfo,
    ]
        .filter(Boolean)
        .join("\n");

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: await getContent(prompt) },
        { role: "user", content: finalPrompt },
    ];

    let response = await openai.chat.completions.create({
        model,
        messages,
        temperature: 0.8,
        tools: [searchTool],
    });

    messages.push(response.choices[0]!.message);

    for (const toolCall of response.choices[0]!.message.tool_calls ?? []) {
        if (toolCall.type !== "function") continue;

        if (toolCall.function.name === "websearch") {
            const args = JSON.parse(toolCall.function.arguments);
            const results = await search(args.query);

            messages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: JSON.stringify({ results }),
            });
        }
    }

    response = await openai.chat.completions.create({
        model,
        messages,
        temperature: 0.8,
        tool_choice: "none",
    });

    const content = response?.choices?.[0]?.message?.content;

    if (typeof content !== "string" || !content.trim()) {
        console.error("Invalid AI response:", JSON.stringify(response, null, 2));
        throw new Error("Empty or invalid AI response");
    }

    console.log(`Response: ${content}`);

    return cleanReply(content);
}

export default {
    data: new SlashCommandBuilder()
        .setName("musicrate")
        .setDescription("Rate the music you're listening to")
        .addUserOption((option) =>
            option.setName("user").setDescription("The user to rate the music of"),
        ),
    async execute(interaction: ChatInputCommandInteraction) {
        const user = interaction.options.getUser("user") || interaction.user;

        if (!interaction.guild) {
            return interaction.reply({
                content: "This command can only be used in a server I'm in.",
                flags: MessageFlags.Ephemeral,
            });
        }

        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
        const presence = member?.presence;

        if (!presence || presence.activities.length === 0) {
            return interaction.reply({
                content: "This user has no active presence.",
                flags: MessageFlags.Ephemeral,
            });
        }

        const activity = presence.activities.find(
            (a) =>
                a.type === ActivityType.Listening ||
                (a.type === ActivityType.Custom && /listening|music|song/i.test(a.state || a.name)),
        );

        if (!activity) {
            return interaction.reply({
                content: "This user is not listening to anything.",
                flags: MessageFlags.Ephemeral,
            });
        }

        const trackInfo = `${activity.state} - ${activity.details}`;
        const extraInfo = await getRelevantInfo(
            activity.state as string,
            activity.details as string,
        );

        await interaction.deferReply();

        try {
            const location =
                interaction.guild && interaction.channel instanceof TextChannel
                    ? `${interaction.guild.name} - ${interaction.channel.name}`
                    : `${interaction.user.username} - DM`;

            const aiRating = await rateSong(trackInfo, extraInfo, location);

            await interaction.editReply(`Now playing: **${trackInfo}**\nAI rating: ${aiRating}`);
        } catch (err) {
            console.error(err);
            await interaction.editReply("Failed to generate AI response");
        }
    },
};
