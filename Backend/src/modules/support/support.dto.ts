import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateSupportTicketDto {
  @IsString() @MinLength(4) @MaxLength(160) subject!: string;
  @IsString() @MinLength(10) @MaxLength(3000) message!: string;
}

export class CreateWebsiteComplaintDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsString() @MinLength(10) @MaxLength(3000) message!: string;
}

export class UpdateSupportTicketDto {
  @IsIn(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']) status!: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  @IsString() @MaxLength(3000) adminReply!: string;
}
