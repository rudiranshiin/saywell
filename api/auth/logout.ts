import type { IncomingMessage, ServerResponse } from "node:http";
import { handleLogout } from "../../server/handlers";

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleLogout(req, res);
}
