import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { dataSourceOptions } from './config/data-source';
import { AuthModule } from './common/auth/auth.module';
import { HealthModule } from './health/health.module';
import { ApprovalRequestsModule } from './approval-requests/approval-requests.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      ...dataSourceOptions,
      // Auto-run migrations on boot when DB_RUN_MIGRATIONS=true (docker-compose).
      migrationsRun: process.env.DB_RUN_MIGRATIONS === 'true',
    }),
    AuthModule,
    HealthModule,
    ApprovalRequestsModule,
  ],
})
export class AppModule {}
