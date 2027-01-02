import { ChatInputCommandInteraction, MessageFlags, SlashCommandBuilder } from "discord.js";
import { getSettings, updateSettings } from "../../ai/aiSettings.js";

export default {
    data: new SlashCommandBuilder()
        .setName("ai")
        .setDescription("OWNER: Change AI settings")
        .addSubcommand((subcommand) =>
            subcommand
                .setName("settings")
                .setDescription("OWNER: Change AI settings")
                .addStringOption((option) =>
                    option.setName("model").setDescription("Model").setRequired(false),
                )
                .addStringOption((option) =>
                    option.setName("imagemodel").setDescription("Image Model").setRequired(false),
                )
                .addStringOption((option) =>
                    option.setName("baseurl").setDescription("Base URL").setRequired(false),
                )
                .addStringOption((option) =>
                    option.setName("apikey").setDescription("API Key").setRequired(false),
                ),
        ),
    async execute(interaction: ChatInputCommandInteraction) {
        const allowedIDs = [process.env.OWNER_ID, process.env.OWNER2_ID];
        if (allowedIDs.includes(interaction.user.id)) {
        } else {
            await interaction.reply({
                content: "You do not have permission to use this command.",
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        const model = interaction.options.getString("model");
        const imageModel = interaction.options.getString("imagemodel");
        const baseURL = interaction.options.getString("baseurl");
        const apiKey = interaction.options.getString("apikey");

        if (!model && !imageModel && !baseURL && !apiKey) {
            const { model, imageModel, baseURL } = await getSettings();
            const content = `**Current Settings**\nModel: ${model}\nImage Model: ${imageModel}\nBase URL: ${baseURL}`;
            await interaction.reply({ content, flags: MessageFlags.Ephemeral });
            return;
        }

        try {
            await updateSettings(baseURL, apiKey, model, imageModel);
        } catch (err) {
            console.error(err);
            await interaction.reply({
                content: "Settings failed to update",
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        let content = "Settings updated!\n";
        if (model) content += `Model: ${model}\n`;
        if (imageModel) content += `Image Model: ${imageModel}\n`;
        if (baseURL) content += `Base URL: ${baseURL}\n`;
        if (apiKey) content += `API Key: Updated`;

        await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    },
};
