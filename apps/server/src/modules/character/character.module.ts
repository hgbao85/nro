import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CharacterService } from './character.service';
import { CharactersController } from './characters.controller';

/**
 * `modules/character` (P1-23): REST `/api/characters`. Phụ thuộc prisma, audit, DomainEventBus (module global) và
 * JwtAuthGuard của AuthModule. M3 thêm `CharacterRepository.loadForPlay` và `character-persistence.service.ts`.
 */
@Module({
  imports: [AuthModule],
  controllers: [CharactersController],
  providers: [CharacterService],
  exports: [CharacterService],
})
export class CharacterModule {}
