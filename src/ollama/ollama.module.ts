import { Module } from '@nestjs/common';
import { OllamaService } from './ollama.service';

/**
 * Cliente HTTP Ollama (embeddings + chat).
 */
@Module({
  providers: [OllamaService],
  exports: [OllamaService],
})
export class OllamaModule {}
