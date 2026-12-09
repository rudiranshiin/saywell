import type { IncomingMessage, ServerResponse } from "node:http";
import { handleReferenceAudio } from "../server/referenceAudio";

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  await handleReferenceAudio(req, res);
}
