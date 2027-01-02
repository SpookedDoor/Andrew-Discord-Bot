import {
    AttachmentBuilder,
    ChatInputCommandInteraction,
    Client,
    SlashCommandBuilder,
    TextChannel,
} from "discord.js";
import type OpenAI from "openai";
import { getClient, getSettings } from "../../ai/aiSettings.js";
import getContent from "../../ai/characterPrompt.js";
import { addHistory, getFormattedHistory } from "../../database/dbHistoryUtils.js";
import { aiGif } from "../../services/gifs.js";
import { search, searchTool } from "../../services/search.js";
import { aiAttachment, createImageAttachments } from "../../utils/attachments.js";
import { cleanReply } from "../../utils/cleanReply.js";
import { createIdentityContext } from "../../utils/userIdentities.js";

export async function generateChatCompletion(
    serverId: string | null,
    userId: string,
    prompt: string,
    finalPrompt: string,
    username: string,
    location: string,
    client: Client,
) {
    const settings = await getSettings();
    const openai = await getClient(settings);
    const { model } = settings;

    console.log(`Model used: ${model}, Location: ${location}, Prompt: ${prompt}`);

    const history = await getFormattedHistory(serverId, userId, 20);
    const { displayName, identityContext } = await createIdentityContext(userId, username, client);

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: `${await getContent(finalPrompt)}\n\n${identityContext}` },
        ...history,
        { role: "user", content: displayName + ": " + finalPrompt },
    ];

    let imageAttachments: AttachmentBuilder[] = [];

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
            const results = await search(args.query, args.images);

            if (args.images) imageAttachments = await createImageAttachments(results.results);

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

    const reply = cleanReply(content);

    await addHistory(serverId, userId, displayName, displayName + ": " + prompt, "user");
    await addHistory(serverId, userId, "Andrew", "Andrew: " + reply, "assistant");

    console.log(`Response: ${reply}`);
    return { reply, imageAttachments };
}

export default {
    data: new SlashCommandBuilder()
        .setName("gpt")
        .setDescription("Talk to AI-powered lil Androo")
        .addStringOption((option) =>
            option.setName("prompt").setDescription("Say something to Androo").setRequired(true),
        ),
    async execute(interaction: ChatInputCommandInteraction) {
        const prompt = interaction.options.getString("prompt");

        try {
            await interaction.deferReply();

            const location =
                interaction.guild && interaction.channel instanceof TextChannel
                    ? `${interaction.guild.name} - ${interaction.channel.name}`
                    : `${interaction.user.username} - DM`;

            const { reply, imageAttachments } = await generateChatCompletion(
                interaction.guild?.id ?? null,
                interaction.user.id,
                prompt ?? "",
                prompt ?? "",
                interaction.user.username,
                location,
                interaction.client,
            );

            const gif = await aiGif(reply);
            let attachments = await aiAttachment(reply);
            if (imageAttachments.length > 0) {
                if (attachments) attachments.push(...imageAttachments);
                else attachments = imageAttachments;
            }

            attachments
                ? await interaction.editReply({ content: reply, files: attachments })
                : await interaction.editReply(reply);

            if (gif) {
                interaction.channel?.isSendable()
                    ? await interaction.channel.send(gif)
                    : await interaction.followUp(gif);
            }
        } catch (err) {
            console.error(err);
            await interaction.editReply("Failed to generate AI response");
        }
    },
};
