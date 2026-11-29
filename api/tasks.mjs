import { timingSafeEqual } from "node:crypto";

const databaseId = "426ffc60-63bc-8042-b565-ff517772952f";

function hasAccess(header, key) {
  const supplied = Buffer.from(header || "");
  const expected = Buffer.from("Bearer " + key);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function notion(path, body) {
  const response = await fetch("https://api.notion.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + process.env.NOTION_TOKEN,
      "Notion-Version": "2025-09-03",
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error("Notion HTTP " + response.status);
  }
  return response.json();
}

function readTask(page) {
  const properties = page.properties;
  const title = properties?.Nom?.title?.map(part => part.plain_text).join("").trim();
  if (!title) return null;
  return {
    title,
    project: properties.Projet?.select?.name ?? "",
    status: properties.Statut?.status?.name ?? "",
    due: properties["Échéance"]?.date?.start ?? null,
    completedAt: properties["Date de clôture"]?.date?.start ?? null,
  };
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "private, no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "method_not_allowed" });
  }

  const key = process.env.ZENO_ACCESS_KEY;
  if (!key || !process.env.NOTION_TOKEN) {
    return response.status(503).json({ error: "not_configured" });
  }
  if (!hasAccess(request.headers.authorization, key)) {
    return response.status(401).json({ error: "access_required" });
  }

  try {
    const database = await notion("databases/" + databaseId);
    const sources = database.data_sources || [];
    const source = sources.find(item => item.name === "Tâches ZENO")
      ?? (sources.length === 1 ? sources[0] : null);
    if (!source) throw new Error("Source Tâches ZENO introuvable");

    const tasks = [];
    let cursor;
    do {
      const batch = await notion("data_sources/" + source.id + "/query", {
        page_size: 100,
        start_cursor: cursor,
      });
      for (const page of batch.results) {
        const task = readTask(page);
        if (task) tasks.push(task);
      }
      cursor = batch.has_more ? batch.next_cursor : null;
    } while (cursor);

    return response.status(200).json({ tasks });
  } catch (error) {
    console.error("Échec de la lecture des tâches Notion", error.message);
    return response.status(502).json({ error: "notion_unavailable" });
  }
}
