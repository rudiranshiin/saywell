import type { IncomingMessage, ServerResponse } from "node:http";
import { handleFollowup } from "../server/followup";

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  await handleFollowup(req, res);
}
