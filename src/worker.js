import { handle } from "./collect.js";

export default { fetch: (request, env, ctx) => handle(request, env, ctx) };
