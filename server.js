'use strict';

const express = require('express');

const deepwiki = require('./netlify/functions/deepwiki.cjs');
const gitdiagram = require('./netlify/functions/gitdiagram.cjs');
const gitmcp = require('./netlify/functions/gitmcp.cjs');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

const FUNCTIONS = {
  deepwiki: deepwiki.handler,
  gitdiagram: gitdiagram.handler,
  gitmcp: gitmcp.handler,
};

app.disable('x-powered-by');

// Parse raw text bodies for Netlify Function routes so handlers receive event.body as a string.
app.use(
  '/.netlify/functions',
  express.text({ type: '*/*', limit: '64kb' }),
  async (req, res) => {
    const name = req.path.replace(/^\/+|\/+$/g, '');
    const handler = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : null;
    if (!handler) {
      return res.status(404).json({ error: 'Function not found.' });
    }

    const queryStringParameters = {};
    for (const [key, value] of Object.entries(req.query || {})) {
      if (typeof value === 'string') {
        queryStringParameters[key] = value;
      } else if (Array.isArray(value) && value.length > 0) {
        queryStringParameters[key] = String(value[0]);
      }
    }

    const event = {
      httpMethod: req.method,
      path: `/.netlify/functions/${name}`,
      headers: req.headers,
      queryStringParameters,
      body: typeof req.body === 'string' ? req.body : '',
      isBase64Encoded: false,
      requestContext: {
        identity: {
          sourceIp: req.socket?.remoteAddress || undefined,
        },
      },
    };

    try {
      const result = await handler(event, {});
      const statusCode = result?.statusCode || 200;
      if (result?.headers && typeof result.headers === 'object') {
        for (const [key, val] of Object.entries(result.headers)) {
          if (val !== undefined && val !== null) {
            res.setHeader(key, String(val));
          }
        }
      }
      return res.status(statusCode).send(result?.body ?? '');
    } catch (err) {
      console.error(`[server] Error in function "${name}":`, err);
      return res.status(500).json({ error: 'Internal server error.' });
    }
  }
);

// Handle the contact form POST submission cleanly instead of returning Cannot POST.
app.post('/contact/thank-you', (_req, res) => res.redirect(303, '/contact/thank-you/'));
app.post('/contact/thank-you/', (_req, res) => res.redirect(303, '/contact/thank-you/'));

// Block direct HTTP access to server/internal files and directories.
app.use((req, res, next) => {
  const normalized = req.path.toLowerCase();
  if (
    normalized === '/netlify' ||
    normalized.startsWith('/netlify/') ||
    normalized === '/server.js' ||
    normalized === '/package.json' ||
    normalized === '/package-lock.json' ||
    normalized === '/tsconfig.json' ||
    normalized === '/node_modules' ||
    normalized.startsWith('/node_modules/') ||
    /\/\.[^/]+/.test(normalized)
  ) {
    return res.status(404).send('Not found');
  }
  return next();
});

app.use(
  express.static(ROOT_DIR, {
    index: 'index.html',
    extensions: ['html'],
  })
);

app.listen(PORT, HOST, () => {
  console.log(`Repo Router server listening on http://${HOST}:${PORT}`);
});
