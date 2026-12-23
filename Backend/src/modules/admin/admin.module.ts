import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { NotificationsController } from './notifications.controller';
import { ErpController } from './erp.controller';
import { ErpService } from './erp.service';
import { CloudinaryModule } from '../../common/cloudinary.module';

@Module({ imports: [CloudinaryModule], controllers: [AdminController, NotificationsController, ErpController], providers: [AdminService, ErpService] })
export class AdminModule {}
