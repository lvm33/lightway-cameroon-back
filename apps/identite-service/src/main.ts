import { NestFactory } from '@nestjs/core';
import { IdentiteServiceModule } from './identite-service.module';

async function bootstrap() {
  const app = await NestFactory.create(IdentiteServiceModule);
  await app.listen(Number(process.env.PORT) || 3000);
}
void bootstrap();
