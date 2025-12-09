import { Module } from '@nestjs/common';
import { EventService } from './event.service';
import { RepositoriesModule } from '../database/repositories/repositories.module';

@Module({
  imports: [RepositoriesModule],
  providers: [EventService],
  exports: [EventService],
})
export class EventModule {}
