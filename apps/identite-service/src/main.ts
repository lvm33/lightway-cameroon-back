import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ValidationError } from 'class-validator';
import {
  FieldError,
  ValidationProblemException,
} from './common/errors/problem-exception';
import { TraceIdMiddleware } from './common/trace-id.middleware';
import { IdentiteServiceModule } from './identite-service.module';

async function bootstrap() {
  const app = await NestFactory.create(IdentiteServiceModule);
  const traceIdMiddleware = new TraceIdMiddleware();
  app.use(traceIdMiddleware.use.bind(traceIdMiddleware));
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      validationError: { target: false, value: false },
      exceptionFactory: (errors) =>
        new ValidationProblemException(flattenValidationErrors(errors)),
    }),
  );
  await app.listen(Number(process.env.PORT) || 3000);
}

function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): FieldError[] {
  return errors.flatMap((error) => {
    const champ = parent ? `${parent}.${error.property}` : error.property;
    const ownErrors = Object.values(error.constraints ?? {}).map((message) => ({
      champ,
      message,
    }));
    return [
      ...ownErrors,
      ...flattenValidationErrors(error.children ?? [], champ),
    ];
  });
}

void bootstrap();
