import { NestFactory } from '@nestjs/core';
import { ConduiteModule } from './conduite.module';

async function bootstrap() {
  const app = await NestFactory.create(ConduiteModule);
  const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : process.env.NODE_ENV !== 'production',
  });
  await app.listen(process.env.PORT ?? 3002);
}
void bootstrap();
