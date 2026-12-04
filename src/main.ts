import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { crearValidationPipe } from './validacion.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(crearValidationPipe());

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`🚀 NestJS Backend corriendo en http://localhost:${port}/api`);
}

void bootstrap();
