const handler = async (event) => {
  const routeKey = event.requestContext?.routeKey;
  const connectionId = event.requestContext?.connectionId;

  return {
    statusCode: 200,
    body: JSON.stringify({
      ok: true,
      routeKey,
      connectionId
    })
  };
};

module.exports = { handler };
