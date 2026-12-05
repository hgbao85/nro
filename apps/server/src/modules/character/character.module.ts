import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CharacterPersistenceService } from './character-persistence.service';
import { CharacterRepository } from './character.repository';
import { CharacterService } from './character.service';
import { CharactersController } from './characters.controller';

/**
 * `modules/character` (P1-23): REST `/api/characters`. Phụ thuộc prisma, audit, DomainEventBus (module global) và
 * JwtAuthGuard của AuthModule. M3 thêm `CharacterRepository` (nạp nhân vật vào game) và
 * `CharacterPersistenceService` (lưu trạng thái RAM, công cụ dev ghi nhân vật offline); file map đọc qua `map-sources`.
 */
@Module({
  imports: [AuthModule],
  controllers: [CharactersController],
  providers: [CharacterService, CharacterRepository, CharacterPersistenceService],
  exports: [CharacterService, CharacterRepository, CharacterPersistenceService],
})
export class CharacterModule {}
