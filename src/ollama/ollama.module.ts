import { Module } from '@nestjs/common';
import { OllamaService } from './ollama.service';

/**
 * Stub do cliente HTTP Ollama (chat + embeddings nos passos 2/3).
 */
@Module({
  providers: [OllamaService],
  exports: [OllamaService],
})
export class OllamaModule {}
