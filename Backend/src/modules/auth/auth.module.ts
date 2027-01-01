import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthRateLimitService } from './auth-rate-limit.service';
import { CloudinaryModule } from '../../common/cloudinary.module';

@Module({
  imports: [ConfigModule, CloudinaryModule, JwtModule.registerAsync({
    global: true,
    imports: [ConfigModule],
    inject: [ConfigService],
    useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
  })],
  controllers: [AuthController],
  providers: [AuthService, AuthRateLimitService],
  exports: [JwtModule, AuthRateLimitService],
})
export class AuthModule {}
