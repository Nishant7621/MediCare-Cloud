const serverless = require('serverless-http');
const app = require('../app');

const baseHandler = serverless(app);

const stripStagePrefix = (path, stage) => {
  if (!path || !stage || stage === '$default') return path;
  const prefix = `/${stage}`;
  if (path === prefix) return '/';
  if (path.startsWith(`${prefix}/`)) return path.slice(prefix.length);
  return path;
};

const handler = async (event, context) => {
  const stage = event?.requestContext?.stage;
  if (stage && stage !== '$default') {
    const normalized = {
      ...event,
      path: stripStagePrefix(event.path, stage),
      rawPath: stripStagePrefix(event.rawPath, stage),
      requestContext: event.requestContext?.http
        ? {
            ...event.requestContext,
            http: {
              ...event.requestContext.http,
              path: stripStagePrefix(event.requestContext.http.path, stage)
            }
          }
        : event.requestContext
    };
    return baseHandler(normalized, context);
  }
  return baseHandler(event, context);
};

module.exports = { handler, stripStagePrefix };
