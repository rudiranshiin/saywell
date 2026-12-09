import type { IncomingMessage, ServerResponse } from "node:http";
import { handleCoach } from "../server/coach";

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  await handleCoach(req, res);
}
