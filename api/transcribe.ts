import type { IncomingMessage, ServerResponse } from "node:http";
import { handleTranscribe } from "../server/transcribe";

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleTranscribe(req, res);
}
