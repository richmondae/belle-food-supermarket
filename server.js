// Belle Food & Supermarket: the web server. Start with:  npm start
require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
require('./src/db');
const { AppError } = require('./src/util');
const publicApi = require('./src/routes/public').router;
const aiApi = require('./src/routes/ai');
const admin = require('./src/routes/admin');
const customer = require('./src/routes/customer');

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1); // set this when hosting behind a proxy such as Render

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'"],
      'frame-ancestors': ["'none'"],
      'upgrade-insecure-requests': null, // would break http://localhost
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: '100kb' }));

app.use('/api/admin', admin.router);
app.use('/api/ai', aiApi);
app.use('/api', customer.router);
app.use('/api', publicApi);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

app.use('/uploads', express.static(admin.UPLOAD_DIR, { maxAge: '7d', index: false, setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff') }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = Number(process.env.PORT) || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Belle Food & Supermarket is running at http://localhost:${PORT}`));
}
module.exports = app;
