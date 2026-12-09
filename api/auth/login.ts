import type { IncomingMessage, ServerResponse } from "node:http";
import { handleLogin } from "../../server/handlers";

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleLogin(req, res);
}
