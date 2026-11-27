import cors from 'cors';
import express from 'express';
import path from 'path';
import { errorHandler } from './middlewares/error.middleware';
import { apiRouter } from './routes';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use('/api', apiRouter);

  const publicDir = path.resolve(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ error: 'Rota da API não encontrada.' });
      return;
    }
    res.sendFile(path.join(publicDir, 'index.html'), (err) => {
      if (err) next(err);
    });
  });

  app.use(errorHandler);
  return app;
}