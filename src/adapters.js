import { handle } from "./collect.js";

export const astro = (ctx) => handle(ctx.request, ctx.locals.runtime.env, ctx);
export const pages = (context) => handle(context.request, context.env, context);
