import { Module } from '@nestjs/common';
import { OllamaService } from './ollama.service';

/**
 * Cliente HTTP Ollama (embeddings no passo 2; chat no passo 3).
 */
@Module({
  providers: [OllamaService],
  exports: [OllamaService],
})
export class OllamaModule {}
