'use strict';

const HOOK_EVENTS = Object.freeze([
  'agent:before',
  'agent:after',
  'agent:error',
  'model:before',
  'model:after',
  'permission:before',
  'session:created',
  'session:resumed'
]);

class AgentHookRegistry {
  constructor() {
    this.handlers = new Map(HOOK_EVENTS.map((event) => [event, []]));
  }

  on(event, handler) {
    if (!this.handlers.has(event)) {
      throw new Error(`Unknown agent hook event: ${event}`);
    }
    if (typeof handler !== 'function') {
      throw new TypeError(`Hook for ${event} must be a function.`);
    }

    const handlers = this.handlers.get(event);
    handlers.push(handler);
    return () => {
      const index = handlers.indexOf(handler);
      if (index !== -1) handlers.splice(index, 1);
    };
  }

  async run(event, context) {
    const handlers = this.handlers.get(event);
    if (!handlers) throw new Error(`Unknown agent hook event: ${event}`);

    let current = context;
    for (const handler of [...handlers]) {
      const update = await handler(current);
      if (update !== undefined) {
        if (!update || typeof update !== 'object' || Array.isArray(update)) {
          throw new TypeError(`Hook for ${event} must return an object or undefined.`);
        }
        current = { ...current, ...update };
      }
    }
    return current;
  }

  async notify(event, context) {
    try {
      await this.run(event, context);
    } catch (error) {
      console.error(`[agent-hook:${event}] ${error.message}`);
    }
  }
}

const agentHooks = new AgentHookRegistry();

module.exports = {
  AgentHookRegistry,
  HOOK_EVENTS,
  agentHooks
};
