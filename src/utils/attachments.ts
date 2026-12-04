import { AttachmentBuilder } from "discord.js";
import path from "path";
import db from "../database/db.js";

export async function aiAttachment(responseText: string, probability = 0.25) {
    const lowerText = responseText.toLowerCase();
    const attachments = [];

    const { rows: triggers } = await db.query("SELECT * FROM attachment_triggers");
    for (const trigger of triggers) {
        if (lowerText.includes(trigger.trigger_text.toLowerCase()) && Math.random() < probability) {
            const { rows } = await db.query(
                "SELECT file_path FROM attachment_files WHERE category = $1 ORDER BY RANDOM() LIMIT 1",
                [trigger.category],
            );

            if (rows.length > 0) {
                attachments.push(
                    new AttachmentBuilder(path.join(process.cwd(), "media", rows[0].file_path)),
                );
            }
        }
    }

    return attachments.length > 0 ? attachments : null;
}

interface ImageSearchResult {
    title: string;
    link: string;
    mime?: string;
}

export async function createImageAttachments(
    results: ImageSearchResult[],
): Promise<AttachmentBuilder[]> {
    const attachments: AttachmentBuilder[] = [];

    for (const [index, result] of results.slice(0, 4).entries()) {
        try {
            const response = await fetch(result.link);
            if (!response.ok) continue;

            const contentType = response.headers.get("content-type") ?? "";
            if (!contentType.startsWith("image/")) continue;

            const buffer = Buffer.from(await response.arrayBuffer());
            if (buffer.length > 20 * 1024 * 1024) continue;

            const extension = contentType.split("/")[1]?.split(";")[0] ?? "png";

            attachments.push(
                new AttachmentBuilder(buffer, { name: `image-${index + 1}.${extension}` }),
            );
        } catch {
            // Skip images that fail to download
        }
    }

    return attachments;
}
