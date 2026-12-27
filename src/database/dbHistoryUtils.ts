import db from "./db.js";

type History = {
    id: number;
    server_id: string;
    username: string;
    content: string;
    role: "user" | "assistant";
    created_at: Date;
};

type FormattedHistory = {
    role: "user" | "assistant";
    content: string;
};

export async function getHistory(
    serverId: string | null,
    userId: string,
    limit: number,
): Promise<History[]> {
    const { rows } = await db.query<History>(
        `SELECT username, content, role
        FROM (
            SELECT id, username, content, role, created_at
            FROM server_history
            WHERE server_id = $1
            ORDER BY created_at DESC, id DESC
            LIMIT $2
        ) AS recent
        ORDER BY created_at ASC, id ASC`,
        [serverId || userId, limit],
    );
    return rows;
}

export async function getFormattedHistory(
    serverId: string | null,
    userId: string,
    limit: number,
): Promise<FormattedHistory[]> {
    const rows = await getHistory(serverId, userId, limit);
    return rows.map((row) => {
        return {
            role: row.role === "assistant" ? "assistant" : "user",
            content: row.role === "user" ? `${row.username}: ${row.content}` : row.content,
        };
    });
}

export async function addHistory(
    serverId: string | null,
    userId: string,
    username: string,
    content: string,
    role: string,
) {
    const id = serverId || userId;
    await db.query(
        "INSERT INTO server_history (server_id, username, content, role) VALUES ($1, $2, $3, $4)",
        [id, username, content, role],
    );
}
