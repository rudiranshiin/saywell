import type { IncomingMessage, ServerResponse } from "node:http";
import { handleSession } from "../../server/handlers";

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleSession(req, res);
}
