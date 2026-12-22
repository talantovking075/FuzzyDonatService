/**
 * A conversation is the single multi-step dialog a user can be in. It lives in ctx.session, which
 * session.middleware.js loads from and saves to MongoDB, so it survives restarts.
 */
export function setConversation(ctx, flow, data = {}) {
  ctx.session = { flow, data };
}

export function endConversation(ctx) {
  ctx.session = null;
}

export const getConversation = (ctx, flow) => (ctx.session?.flow === flow ? ctx.session.data : null);
